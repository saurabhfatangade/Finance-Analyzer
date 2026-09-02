import { prisma } from "../config/prisma.js";
import { financialEventQueue } from "../jobs/queues.js";
import { rupeesToPaise, normalizeStatus } from "../financial-engine/normalize.js";
import { logger } from "../utils/logger.js";
import type {
  CreateFinancialEventInput,
  ListFinancialEventsQuery,
} from "../validators/financialEvent.validators.js";

/**
 * Ingests one financial event: normalizes it, persists it, and enqueues it
 * for background processing. Per the product architecture, this function is
 * the front door of the pipeline:
 *
 *   FINANCIAL EVENT -> NORMALIZE DATA -> [queued for] DETECT ANOMALY -> ...
 *
 * The anomaly/risk/decision steps are NOT implemented yet — they arrive in
 * Phases 8-10. The worker below currently just marks the event processed so
 * the pipeline shape exists end-to-end and later phases can slot in without
 * changing this ingestion path.
 */
export async function createFinancialEvent(input: CreateFinancialEventInput) {
  const amount = rupeesToPaise(input.amountRupees);
  const status = normalizeStatus(input.status);

  const event = await prisma.financialEvent.create({
    data: {
      source: input.source,
      type: input.type,
      entityId: input.entityId,
      merchantId: input.merchantId,
      amount,
      currency: input.currency,
      status,
      occurredAt: input.occurredAt,
      metadata: input.metadata,
    },
  });

  try {
    await financialEventQueue.add(
      "process",
      { eventId: event.id },
      { jobId: event.id } // idempotency: never double-enqueue the same event
    );
  } catch (err) {
    // If Redis is unreachable, the event is still safely persisted — it
    // just won't be picked up for background processing until the queue
    // is reachable again. Never let a queueing failure lose the event.
    logger.error("Failed to enqueue financial event for processing", {
      eventId: event.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return event;
}

export async function listFinancialEvents(query: ListFinancialEventsQuery) {
  const where = {
    ...(query.type ? { type: query.type } : {}),
    ...(query.merchantId ? { merchantId: query.merchantId } : {}),
    ...(query.status ? { status: normalizeStatus(query.status) } : {}),
    ...(query.from || query.to
      ? {
          occurredAt: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {}),
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.financialEvent.findMany({
      where,
      orderBy: { occurredAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.financialEvent.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getFinancialEventById(id: string) {
  return prisma.financialEvent.findUnique({ where: { id } });
}

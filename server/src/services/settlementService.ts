import { prisma } from "../config/prisma.js";
import { buildDateRangeFilter } from "../validators/common.js";
import { AppError } from "../middleware/errorHandler.js";
import type { ListSettlementsQuery, SettlementNoteInput } from "../validators/settlement.validators.js";
import type { AuthenticatedUser } from "../types/express.js";

export async function listSettlements(query: ListSettlementsQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.merchantId ? { merchantId: query.merchantId } : {}),
    ...buildDateRangeFilter("expectedDate", query.from, query.to),
    ...(query.search
      ? {
          OR: [
            { id: { contains: query.search, mode: "insensitive" as const } },
            { merchant: { name: { contains: query.search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.settlement.findMany({
      where,
      include: { merchant: { select: { id: true, name: true } } },
      orderBy: { expectedDate: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.settlement.count({ where }),
  ]);

  // Delay duration is a derived field, not stored - computed here so the
  // frontend never has to reimplement "days since expected" logic.
  const enriched = items.map((s: (typeof items)[number]) => ({
    ...s,
    delayDays:
      s.status === "DELAYED"
        ? Math.floor((Date.now() - s.expectedDate.getTime()) / (1000 * 60 * 60 * 24))
        : null,
  }));

  return {
    items: enriched,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getSettlementById(id: string) {
  const settlement = await prisma.settlement.findUnique({
    where: { id },
    include: {
      merchant: { select: { id: true, name: true, category: true } },
      items: { include: { payment: true } },
      anomalies: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!settlement) return null;

  const unmatchedItems = settlement.items.filter((item: (typeof settlement.items)[number]) => !item.matched);
  const delayDays =
    settlement.status === "DELAYED"
      ? Math.floor((Date.now() - settlement.expectedDate.getTime()) / (1000 * 60 * 60 * 24))
      : null;

  return { ...settlement, unmatchedItems, delayDays };
}

async function assertSettlementExists(id: string) {
  const settlement = await prisma.settlement.findUnique({ where: { id }, select: { id: true } });
  if (!settlement) {
    throw new AppError("Settlement not found", 404);
  }
}

/**
 * These two actions are intentionally lightweight: they record an audited
 * event against the settlement without introducing new schema state. Full
 * workflow (assigning an investigator, tracking resolution) belongs to the
 * Decision Center / Approval workflow built in Phases 10-11 — this just
 * makes sure every click here is traceable in the meantime.
 */
export async function investigateSettlement(
  id: string,
  actor: AuthenticatedUser,
  input: SettlementNoteInput
) {
  await assertSettlementExists(id);
  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      role: actor.role,
      action: "SETTLEMENT_INVESTIGATE",
      entity: "Settlement",
      entityId: id,
      newState: input.comment ? { comment: input.comment } : undefined,
      result: "SUCCESS",
    },
  });
  return { id, action: "INVESTIGATE" as const };
}

export async function markSettlementReviewed(
  id: string,
  actor: AuthenticatedUser,
  input: SettlementNoteInput
) {
  await assertSettlementExists(id);
  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      role: actor.role,
      action: "SETTLEMENT_MARK_REVIEWED",
      entity: "Settlement",
      entityId: id,
      newState: input.comment ? { comment: input.comment } : undefined,
      result: "SUCCESS",
    },
  });
  return { id, action: "MARK_REVIEWED" as const };
}

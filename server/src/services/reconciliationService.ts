import { prisma } from "../config/prisma.js";
import { evaluateReconciliation } from "../financial-engine/reconciliation.js";
import { logger } from "../utils/logger.js";
import { AppError } from "../middleware/errorHandler.js";
import { buildDateRangeFilter } from "../validators/common.js";
import type { AuthenticatedUser } from "../types/express.js";
import type { ListExceptionsQuery } from "../validators/reconciliation.validators.js";

const BATCH_SIZE = 2_000;

// Explicit row shapes for the sweep. Needed because this codebase couldn't
// run `prisma generate` in the sandbox it was authored in, so Prisma's
// query-return types collapse to an unhelpful `{}` here. Once you've run
// `prisma generate` locally, these casts are redundant with (and should
// match) the real generated types — remove them if you'd rather rely on
// inference at that point.
interface PaymentRow {
  id: string;
  merchantId: string;
  amount: bigint;
  settledAt: Date | null;
  createdAt: Date;
}
interface SettlementItemRow {
  paymentId: string;
  amount: bigint;
  settlementId: string;
  settlement: { merchantId: string; actualDate: Date | null; status: string } | null;
}
interface ExceptionRow {
  id: string;
  paymentId: string | null;
  status: string;
}

/**
 * Scans captured payments that claim to be settled (settledAt is set) and
 * evaluates each against the matching rules in financial-engine/reconciliation.ts.
 *
 * Design note: only payments with settledAt set are evaluated. A captured
 * payment with no settledAt yet is still inside its normal settlement
 * cycle (e.g. T+2) and flagging it as "missing" would just be noise — the
 * spec's MISSING_SETTLEMENT rule is about payments that claim to be
 * settled but have no matching settlement record, not payments that
 * simply haven't settled yet.
 *
 * Runs as a background job (see jobs/runReconciliation.worker.ts) rather
 * than inside an HTTP request, per product spec §44.
 */
export async function runReconciliationSweep(): Promise<{ processed: number; exceptions: number }> {
  let processed = 0;
  let exceptionCount = 0;
  let cursor: string | undefined;

  for (;;) {
    const payments = (await prisma.payment.findMany({
      where: { status: "CAPTURED", settledAt: { not: null } },
      select: { id: true, merchantId: true, amount: true, settledAt: true, createdAt: true },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    })) as PaymentRow[];

    if (payments.length === 0) break;

    const paymentIds = payments.map((p) => p.id);

    const items = (await prisma.settlementItem.findMany({
      where: { paymentId: { in: paymentIds } },
      include: { settlement: { select: { merchantId: true, actualDate: true, status: true } } },
    })) as SettlementItemRow[];

    const itemsByPayment = new Map<string, SettlementItemRow[]>();
    for (const item of items) {
      const list = itemsByPayment.get(item.paymentId) ?? [];
      list.push(item);
      itemsByPayment.set(item.paymentId, list);
    }

    const existingExceptions = (await prisma.reconciliationException.findMany({
      where: { paymentId: { in: paymentIds } },
    })) as ExceptionRow[];
    const existingByPayment = new Map(existingExceptions.map((e: ExceptionRow) => [e.paymentId!, e]));

    for (const payment of payments) {
      const matchingItems = itemsByPayment.get(payment.id) ?? [];
      const primarySettlement = matchingItems[0]?.settlement ?? null;

      const verdict = evaluateReconciliation({
        payment,
        matchingItems: matchingItems.map((i: SettlementItemRow) => ({
          amount: i.amount,
          settlementId: i.settlementId,
        })),
        settlement: primarySettlement,
      });

      const existing = existingByPayment.get(payment.id);

      if (verdict.type === "MATCHED") {
        // If this payment previously had an open exception and now
        // resolves cleanly, close it out rather than deleting it, so the
        // audit trail of "this was flagged, then resolved" survives.
        if (existing && existing.status === "OPEN") {
          await prisma.reconciliationException.update({
            where: { id: existing.id },
            data: { status: "RESOLVED", resolvedAt: new Date() },
          });
        }
        continue;
      }

      exceptionCount++;
      const data = {
        type: verdict.type,
        paymentId: payment.id,
        settlementId: matchingItems[0]?.settlementId ?? null,
        amount: payment.amount,
        merchantId: payment.merchantId,
        severity: verdict.severity,
        ageInDays: Math.floor((Date.now() - payment.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
        recommendedAction: verdict.recommendedAction,
        status: "OPEN" as const,
      };

      if (existing) {
        await prisma.reconciliationException.update({ where: { id: existing.id }, data });
      } else {
        await prisma.reconciliationException.create({ data });
      }
    }

    processed += payments.length;
    cursor = payments[payments.length - 1].id;
    logger.info("Reconciliation sweep batch complete", { processed, exceptionCount });

    if (payments.length < BATCH_SIZE) break;
  }

  return { processed, exceptions: exceptionCount };
}

export async function getReconciliationDashboard() {
  const [
    totalCapturedSettled,
    openExceptions,
    criticalOpenCount,
    unmatchedValueAgg,
    resolvedExceptions,
    typeBreakdown,
  ] = await Promise.all([
    prisma.payment.count({ where: { status: "CAPTURED", settledAt: { not: null } } }),
    prisma.reconciliationException.count({ where: { status: "OPEN" } }),
    prisma.reconciliationException.count({ where: { status: "OPEN", severity: "CRITICAL" } }),
    prisma.reconciliationException.aggregate({
      _sum: { amount: true },
      where: { status: "OPEN" },
    }),
    prisma.reconciliationException.findMany({
      where: { status: "RESOLVED", resolvedAt: { not: null } },
      select: { createdAt: true, resolvedAt: true },
      take: 500, // sample is enough for an average; avoids scanning the whole table
    }),
    prisma.reconciliationException.groupBy({
      by: ["type"],
      where: { status: "OPEN" },
      _count: { _all: true },
    }),
  ]);

  const matchedCount = totalCapturedSettled - openExceptions;
  const matchedPct = totalCapturedSettled > 0 ? (matchedCount / totalCapturedSettled) * 100 : 100;

  const avgResolutionHours =
    resolvedExceptions.length > 0
      ? resolvedExceptions.reduce(
          (sum: number, e: { createdAt: Date; resolvedAt: Date | null }) =>
            sum + (e.resolvedAt!.getTime() - e.createdAt.getTime()) / (1000 * 60 * 60),
          0
        ) / resolvedExceptions.length
      : null;

  return {
    totalRecords: totalCapturedSettled,
    matchedCount,
    matchedPct: Math.round(matchedPct * 10) / 10,
    unmatchedValue: (unmatchedValueAgg._sum.amount ?? 0n).toString(),
    openExceptions,
    criticalExceptions: criticalOpenCount,
    avgResolutionHours: avgResolutionHours !== null ? Math.round(avgResolutionHours * 10) / 10 : null,
    breakdown: typeBreakdown.map((b: { type: string; _count: { _all: number } }) => ({
      type: b.type,
      count: b._count._all,
    })),
  };
}

export async function listExceptions(query: ListExceptionsQuery) {
  const where = {
    ...(query.type ? { type: query.type } : {}),
    ...(query.severity ? { severity: query.severity } : {}),
    ...(query.status ? { status: query.status } : { status: "OPEN" }),
    ...(query.merchantId ? { merchantId: query.merchantId } : {}),
    ...buildDateRangeFilter("createdAt", query.from, query.to),
  };

  const [items, total] = await Promise.all([
    prisma.reconciliationException.findMany({
      where,
      orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.reconciliationException.count({ where }),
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

export async function resolveException(id: string, actor: AuthenticatedUser, comment?: string) {
  const exception = await prisma.reconciliationException.findUnique({ where: { id } });
  if (!exception) throw new AppError("Reconciliation exception not found", 404);

  const updated = await prisma.reconciliationException.update({
    where: { id },
    data: { status: "RESOLVED", resolvedAt: new Date() },
  });

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      role: actor.role,
      action: "RECONCILIATION_EXCEPTION_RESOLVED",
      entity: "ReconciliationException",
      entityId: id,
      previousState: { status: exception.status },
      newState: { status: "RESOLVED", comment },
      result: "SUCCESS",
    },
  });

  return updated;
}

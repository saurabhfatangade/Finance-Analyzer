import { prisma } from "../config/prisma.js";
import { buildDateRangeFilter } from "../validators/common.js";
import type { ListRefundsQuery } from "../validators/refund.validators.js";

export async function listRefunds(query: ListRefundsQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.merchantId ? { merchantId: query.merchantId } : {}),
    ...buildDateRangeFilter("createdAt", query.from, query.to),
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
    prisma.refund.findMany({
      where,
      include: {
        merchant: { select: { id: true, name: true } },
        payment: { select: { id: true, amount: true, method: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.refund.count({ where }),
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

export async function getRefundById(id: string) {
  return prisma.refund.findUnique({
    where: { id },
    include: {
      merchant: { select: { id: true, name: true, category: true } },
      payment: true,
    },
  });
}

/**
 * Deterministic refund-health summary for the Refunds page KPI row.
 *
 * This is intentionally simple, on-demand arithmetic — NOT the anomaly
 * engine. Phase 8 (Anomaly Engine) formalizes rule 1 from the product spec
 * ("refund volume > 130% rolling 30-day average -> REFUND_SPIKE") into a
 * persisted, recurring check. This just answers "what does the picture
 * look like right now" for the dashboard/page without inventing numbers.
 */
export async function getRefundSummary() {
  const now = new Date();
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalCount,
    totalAmountAgg,
    pendingCount,
    last24hCount,
    last7dCount,
    last30dCount,
    largeRefunds,
  ] = await Promise.all([
    prisma.refund.count(),
    prisma.refund.aggregate({ _sum: { amount: true } }),
    prisma.refund.count({ where: { status: "PENDING" } }),
    prisma.refund.count({ where: { createdAt: { gte: last24h } } }),
    prisma.refund.count({ where: { createdAt: { gte: last7d } } }),
    prisma.refund.count({ where: { createdAt: { gte: last30d } } }),
    prisma.refund.count({ where: { amount: { gte: 50_000n * 100n } } }), // >= 50,000 rupees
  ]);

  const baselineDailyAvg = last30dCount / 30;
  const currentDailyRate = last24hCount;
  const pctOfBaseline = baselineDailyAvg > 0 ? (currentDailyRate / baselineDailyAvg) * 100 : 0;
  const isSpike = baselineDailyAvg > 0 && pctOfBaseline > 130;

  return {
    totalCount,
    totalAmount: (totalAmountAgg._sum.amount ?? 0n).toString(),
    pendingCount,
    largeRefundsCount: largeRefunds,
    last7dCount,
    baselineDailyAvg: Math.round(baselineDailyAvg * 10) / 10,
    currentDailyRate,
    pctOfBaseline: Math.round(pctOfBaseline),
    isSpike,
  };
}

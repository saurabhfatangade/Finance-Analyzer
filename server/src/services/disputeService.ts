import { prisma } from "../config/prisma.js";
import { buildDateRangeFilter } from "../validators/common.js";
import type { ListDisputesQuery } from "../validators/dispute.validators.js";

export async function listDisputes(query: ListDisputesQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.reason ? { reason: query.reason } : {}),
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
    prisma.dispute.findMany({
      where,
      include: {
        merchant: { select: { id: true, name: true, riskScore: true } },
        payment: { select: { id: true, amount: true, method: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.dispute.count({ where }),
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

export async function getDisputeById(id: string) {
  return prisma.dispute.findUnique({
    where: { id },
    include: {
      merchant: { select: { id: true, name: true, category: true, riskScore: true } },
      payment: true,
    },
  });
}

/**
 * Same philosophy as refundService.getRefundSummary(): deterministic,
 * on-demand descriptive stats. Rule 6 from the product spec ("dispute rate
 * > 2x historical baseline -> DISPUTE_RISK") is formalized as a persisted,
 * recurring check in Phase 8 — this only answers "what's true right now."
 */
export async function getDisputeSummary() {
  const now = new Date();
  const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const prior30d = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const [
    totalDisputes,
    totalAmountAgg,
    openCount,
    exposureAgg,
    recentPaymentsCount,
    recentDisputesCount,
    priorPaymentsCount,
    priorDisputesCount,
    highRiskMerchantCount,
  ] = await Promise.all([
    prisma.dispute.count(),
    prisma.dispute.aggregate({ _sum: { amount: true } }),
    prisma.dispute.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
    prisma.dispute.aggregate({
      _sum: { amount: true },
      where: { status: { in: ["OPEN", "UNDER_REVIEW"] } },
    }),
    prisma.payment.count({ where: { createdAt: { gte: last30d } } }),
    prisma.dispute.count({ where: { createdAt: { gte: last30d } } }),
    prisma.payment.count({ where: { createdAt: { gte: prior30d, lt: last30d } } }),
    prisma.dispute.count({ where: { createdAt: { gte: prior30d, lt: last30d } } }),
    prisma.merchant.count({ where: { riskScore: { gte: 70 } } }),
  ]);

  const currentRate = recentPaymentsCount > 0 ? (recentDisputesCount / recentPaymentsCount) * 100 : 0;
  const baselineRate = priorPaymentsCount > 0 ? (priorDisputesCount / priorPaymentsCount) * 100 : 0;
  const growthMultiple = baselineRate > 0 ? currentRate / baselineRate : null;
  const isElevatedRisk = growthMultiple !== null && growthMultiple > 2;

  return {
    totalDisputes,
    totalAmount: (totalAmountAgg._sum.amount ?? 0n).toString(),
    openCount,
    exposureAmount: (exposureAgg._sum.amount ?? 0n).toString(),
    highRiskMerchantCount,
    currentRatePct: Math.round(currentRate * 100) / 100,
    baselineRatePct: Math.round(baselineRate * 100) / 100,
    growthMultiple: growthMultiple !== null ? Math.round(growthMultiple * 100) / 100 : null,
    isElevatedRisk,
  };
}

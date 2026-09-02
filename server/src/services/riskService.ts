import { prisma } from "../config/prisma.js";
import { getCashFlowForecast } from "./cashFlowService.js";
import { getRefundSummary } from "./refundService.js";
import { getDisputeSummary } from "./disputeService.js";
import { getMinLiquidityThresholdPaise } from "./settingsService.js";

export type RiskCategory =
  | "LIQUIDITY"
  | "SETTLEMENT"
  | "REFUND"
  | "DISPUTE"
  | "PAYOUT"
  | "VENDOR"
  | "OPERATIONAL";

function clamp(n: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function bandFor(score: number): "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" {
  if (score <= 30) return "LOW";
  if (score <= 60) return "MEDIUM";
  if (score <= 80) return "HIGH";
  return "CRITICAL";
}

async function scoreLiquidity(): Promise<{ score: number; factors: Record<string, unknown> }> {
  const forecast = await getCashFlowForecast();
  const current = BigInt(forecast.currentLiquidity);
  const threshold = await getMinLiquidityThresholdPaise();
  const ratio = threshold > 0n ? Number(current) / Number(threshold) : 10;

  let score: number;
  if (ratio >= 2) score = 5;
  else if (ratio >= 1.5) score = 20;
  else if (ratio >= 1) score = 35;
  else {
    const shortfallPct = ((Number(threshold) - Number(current)) / Number(threshold)) * 100;
    score = clamp(50 + shortfallPct / 2);
  }

  return {
    score: clamp(score),
    factors: {
      currentLiquidity: current.toString(),
      threshold: threshold.toString(),
      ratio: Math.round(ratio * 100) / 100,
    },
  };
}

async function scoreSettlement(): Promise<{ score: number; factors: Record<string, unknown> }> {
  const last30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [total, problematic] = await Promise.all([
    prisma.settlement.count({ where: { createdAt: { gte: last30d } } }),
    prisma.settlement.count({
      where: { createdAt: { gte: last30d }, status: { in: ["MISMATCHED", "DELAYED"] } },
    }),
  ]);
  const pct = total > 0 ? (problematic / total) * 100 : 0;
  return { score: clamp(pct * 2), factors: { total, problematic, pct: Math.round(pct * 10) / 10 } };
}

async function scoreRefund(): Promise<{ score: number; factors: Record<string, unknown> }> {
  const summary = await getRefundSummary();
  return {
    score: clamp(summary.pctOfBaseline / 2),
    factors: { pctOfBaseline: summary.pctOfBaseline, isSpike: summary.isSpike },
  };
}

async function scoreDispute(): Promise<{ score: number; factors: Record<string, unknown> }> {
  const summary = await getDisputeSummary();
  return {
    score: clamp(summary.currentRatePct * 10),
    factors: { currentRatePct: summary.currentRatePct, growthMultiple: summary.growthMultiple },
  };
}

async function scorePayout(): Promise<{ score: number; factors: Record<string, unknown> }> {
  const pendingApprovalAgg = (await prisma.payout.aggregate({
    _sum: { amount: true },
    where: { status: "SCHEDULED", requiresApproval: true },
  })) as { _sum: { amount: bigint | null } };

  const creditAgg = (await prisma.bankTransaction.aggregate({
    _sum: { amount: true },
    where: { direction: "CREDIT" },
  })) as { _sum: { amount: bigint | null } };
  const debitAgg = (await prisma.bankTransaction.aggregate({
    _sum: { amount: true },
    where: { direction: "DEBIT" },
  })) as { _sum: { amount: bigint | null } };
  const currentLiquidityRaw = (creditAgg._sum.amount ?? 0n) - (debitAgg._sum.amount ?? 0n);

  const pendingAmount = pendingApprovalAgg._sum.amount ?? 0n;
  const currentLiquidity = currentLiquidityRaw > 0n ? currentLiquidityRaw : 1n;
  const concentrationPct = (Number(pendingAmount) / Number(currentLiquidity)) * 100;

  return {
    score: clamp(concentrationPct * 3),
    factors: {
      pendingApprovalAmount: pendingAmount.toString(),
      concentrationPct: Math.round(concentrationPct * 10) / 10,
    },
  };
}

async function scoreVendor(): Promise<{ score: number; factors: Record<string, unknown> }> {
  const [total, overdue] = await Promise.all([
    prisma.invoice.count({ where: { status: { in: ["PENDING", "APPROVED", "OVERDUE"] } } }),
    prisma.invoice.count({ where: { status: "OVERDUE" } }),
  ]);
  const pct = total > 0 ? (overdue / total) * 100 : 0;
  return { score: clamp(pct * 2), factors: { total, overdue, pct: Math.round(pct * 10) / 10 } };
}

/**
 * No dedicated operational-anomaly data source exists yet, so this is a
 * composite of the other six category scores — a reasonable "everything
 * else" signal until a more specific operational metric is added.
 */
function scoreOperational(scores: number[]): { score: number; factors: Record<string, unknown> } {
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return { score: clamp(avg), factors: { note: "composite average of other six categories" } };
}

export async function computeAndPersistRiskAssessments() {
  const [liquidity, settlement, refund, dispute, payout, vendor] = await Promise.all([
    scoreLiquidity(),
    scoreSettlement(),
    scoreRefund(),
    scoreDispute(),
    scorePayout(),
    scoreVendor(),
  ]);
  const operational = scoreOperational([
    liquidity.score,
    settlement.score,
    refund.score,
    dispute.score,
    payout.score,
    vendor.score,
  ]);

  const results: { category: RiskCategory; score: number; factors: Record<string, unknown> }[] = [
    { category: "LIQUIDITY", ...liquidity },
    { category: "SETTLEMENT", ...settlement },
    { category: "REFUND", ...refund },
    { category: "DISPUTE", ...dispute },
    { category: "PAYOUT", ...payout },
    { category: "VENDOR", ...vendor },
    { category: "OPERATIONAL", ...operational },
  ];

  for (const r of results) {
    const previous = await prisma.riskAssessment.findFirst({
      where: { category: r.category },
      orderBy: { createdAt: "desc" },
    });
    const trend =
      previous && Math.abs(previous.score - r.score) <= 5
        ? "STABLE"
        : previous && r.score > previous.score
        ? "UP"
        : previous
        ? "DOWN"
        : "STABLE";

    await prisma.riskAssessment.create({
      data: { category: r.category, score: r.score, trend, factors: r.factors },
    });
  }

  return getRiskSummary();
}

export async function getRiskSummary() {
  const categories: RiskCategory[] = [
    "LIQUIDITY",
    "SETTLEMENT",
    "REFUND",
    "DISPUTE",
    "PAYOUT",
    "VENDOR",
    "OPERATIONAL",
  ];

  const latestByCategory = await Promise.all(
    categories.map((category) =>
      prisma.riskAssessment.findFirst({ where: { category }, orderBy: { createdAt: "desc" } })
    )
  );

  const withData = latestByCategory.filter((r): r is NonNullable<typeof r> => r !== null);
  const overallScore =
    withData.length > 0 ? Math.round(withData.reduce((sum, r) => sum + r.score, 0) / withData.length) : 0;

  return {
    overallScore,
    overallBand: bandFor(overallScore),
    categories: categories.map((category, i) => {
      const r = latestByCategory[i];
      return r
        ? {
            category,
            score: r.score,
            band: bandFor(r.score),
            trend: r.trend,
            factors: r.factors,
            asOf: r.createdAt,
          }
        : { category, score: 0, band: "LOW" as const, trend: "STABLE", factors: {}, asOf: null };
    }),
  };
}

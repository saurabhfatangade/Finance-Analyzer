import { prisma } from "../config/prisma.js";
import * as rules from "../financial-engine/anomalyRules.js";
import { getCashFlowForecast } from "./cashFlowService.js";
import { getRefundSummary } from "./refundService.js";
import { getDisputeSummary } from "./disputeService.js";
import { paiseToRupees } from "../financial-engine/normalize.js";
import { isClaudeConfigured } from "../config/env.js";
import { generateDecisionRecommendation } from "../ai/decisionGenerator.js";
import { createDecision } from "./decisionService.js";
import { logger } from "../utils/logger.js";
import type { AnomalyFinding, AnomalyType } from "../financial-engine/anomalyRules.js";

const PAYOUT_APPROVAL_THRESHOLD_PAISE = 50_00_000n * 100n; // ₹50 lakh, mirrors payoutService's threshold
const LARGE_TXN_MULTIPLIER = 10;

/**
 * Anomalies are deduplicated by (type, evidence.sourceId) so re-running the
 * sweep updates existing open findings instead of spamming duplicates.
 * "GLOBAL" is used for portfolio-wide rules (refund spike, liquidity risk,
 * dispute risk) that aren't tied to one entity.
 */
async function upsertAnomaly(finding: AnomalyFinding, sourceId: string, settlementId?: string) {
  const evidence = { ...finding.evidence, sourceId };

  const existing = await prisma.anomaly.findFirst({
    where: {
      type: finding.type,
      status: "OPEN",
      evidence: { path: ["sourceId"], equals: sourceId },
    },
  });

  if (existing) {
    await prisma.anomaly.update({
      where: { id: existing.id },
      data: {
        score: finding.score,
        severity: finding.severity,
        evidence,
        financialImpact: finding.financialImpact,
      },
    });
  } else {
    await prisma.anomaly.create({
      data: {
        type: finding.type,
        score: finding.score,
        severity: finding.severity,
        evidence,
        financialImpact: finding.financialImpact,
        settlementId,
        status: "OPEN",
      },
    });
  }
}

async function resolveStaleAnomaliesOfType(type: AnomalyType, stillOpenSourceIds: Set<string>) {
  const openOfType = (await prisma.anomaly.findMany({
    where: { type, status: "OPEN" },
    select: { id: true, evidence: true },
  })) as { id: string; evidence: any }[];

  for (const a of openOfType) {
    const sourceId = a.evidence?.sourceId;
    if (sourceId && !stillOpenSourceIds.has(sourceId)) {
      await prisma.anomaly.update({ where: { id: a.id }, data: { status: "RESOLVED" } });
    }
  }
}

export async function runAnomalyDetectionSweep(): Promise<{ findingsCount: number }> {
  let findingsCount = 0;
  const now = new Date();

  // RULE 1: Refund spike (portfolio-wide)
  const refundSummary = await getRefundSummary();
  const refundFinding = rules.checkRefundSpike(
    refundSummary.currentDailyRate,
    refundSummary.baselineDailyAvg,
    BigInt(refundSummary.totalAmount)
  );
  if (refundFinding) {
    await upsertAnomaly(refundFinding, "GLOBAL");
    findingsCount++;
  } else {
    await resolveStaleAnomaliesOfType("REFUND_SPIKE", new Set());
  }

  // RULE 2: Settlement anomaly (per mismatched settlement)
  const mismatchedSettlements = (await prisma.settlement.findMany({
    where: { status: "MISMATCHED" },
    select: { id: true, expectedAmount: true, actualAmount: true },
  })) as { id: string; expectedAmount: bigint; actualAmount: bigint }[];
  const openSettlementIds = new Set<string>();
  for (const s of mismatchedSettlements) {
    const finding = rules.checkSettlementAnomaly(s.expectedAmount, s.actualAmount);
    if (finding) {
      await upsertAnomaly(finding, s.id, s.id);
      openSettlementIds.add(s.id);
      findingsCount++;
    }
  }
  await resolveStaleAnomaliesOfType("SETTLEMENT_ANOMALY", openSettlementIds);

  // RULE 3: Aged reconciliation exceptions
  const agedExceptions = (await prisma.reconciliationException.findMany({
    where: { status: "OPEN" },
    select: { id: true, ageInDays: true, amount: true, settlementId: true },
  })) as { id: string; ageInDays: number; amount: bigint; settlementId: string | null }[];
  const openExceptionIds = new Set<string>();
  for (const e of agedExceptions) {
    const finding = rules.checkAgedException(e.ageInDays, e.amount);
    if (finding) {
      await upsertAnomaly(finding, e.id, e.settlementId ?? undefined);
      openExceptionIds.add(e.id);
      findingsCount++;
    }
  }
  await resolveStaleAnomaliesOfType("AGED_EXCEPTION", openExceptionIds);

  // RULE 4: Liquidity risk (portfolio-wide)
  const forecast = await getCashFlowForecast();
  const liquidityFinding = rules.checkLiquidityRisk(
    BigInt(forecast.minimumProjected),
    BigInt(forecast.threshold)
  );
  if (liquidityFinding) {
    await upsertAnomaly(liquidityFinding, "GLOBAL");
    findingsCount++;
  } else {
    await resolveStaleAnomaliesOfType("LIQUIDITY_RISK", new Set());
  }

  // RULE 5: Possible duplicate invoices
  const duplicateInvoices = (await prisma.invoice.findMany({
    where: { duplicateOfId: { not: null }, similarityScore: { not: null } },
    select: { id: true, similarityScore: true, amount: true },
  })) as { id: string; similarityScore: number | null; amount: bigint }[];
  const openInvoiceIds = new Set<string>();
  for (const inv of duplicateInvoices) {
    const finding = rules.checkPossibleDuplicateInvoice(inv.similarityScore ?? 0, inv.amount);
    if (finding) {
      await upsertAnomaly(finding, inv.id);
      openInvoiceIds.add(inv.id);
      findingsCount++;
    }
  }
  await resolveStaleAnomaliesOfType("POSSIBLE_DUPLICATE", openInvoiceIds);

  // RULE 6: Dispute risk (portfolio-wide)
  const disputeSummary = await getDisputeSummary();
  const disputeFinding = rules.checkDisputeRisk(
    disputeSummary.currentRatePct,
    disputeSummary.baselineRatePct,
    BigInt(disputeSummary.exposureAmount)
  );
  if (disputeFinding) {
    await upsertAnomaly(disputeFinding, "GLOBAL");
    findingsCount++;
  } else {
    await resolveStaleAnomaliesOfType("DISPUTE_RISK", new Set());
  }

  // RULE 7: Manual approval required (scheduled payouts over threshold)
  const payoutsNeedingApproval = (await prisma.payout.findMany({
    where: { status: "SCHEDULED", requiresApproval: true },
    select: { id: true, amount: true },
  })) as { id: string; amount: bigint }[];
  const openPayoutIds = new Set<string>();
  for (const p of payoutsNeedingApproval) {
    const finding = rules.checkManualApprovalRequired(p.amount, PAYOUT_APPROVAL_THRESHOLD_PAISE);
    if (finding) {
      await upsertAnomaly(finding, p.id);
      openPayoutIds.add(p.id);
      findingsCount++;
    }
  }
  await resolveStaleAnomaliesOfType("MANUAL_APPROVAL_REQUIRED", openPayoutIds);

  // RULE 8: Large transaction anomaly (last 24h vs. merchant's historical average)
  const merchantAverages = (await prisma.payment.groupBy({
    by: ["merchantId"],
    where: { status: "CAPTURED" },
    _avg: { amount: true },
  })) as { merchantId: string; _avg: { amount: number | null } }[];
  const avgByMerchant = new Map(
    merchantAverages.map((m) => [m.merchantId, BigInt(Math.round(m._avg.amount ?? 0))])
  );

  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const recentPayments = (await prisma.payment.findMany({
    where: { status: "CAPTURED", createdAt: { gte: last24h } },
    select: { id: true, merchantId: true, amount: true },
  })) as { id: string; merchantId: string; amount: bigint }[];

  const openTxnIds = new Set<string>();
  for (const p of recentPayments) {
    const avg = avgByMerchant.get(p.merchantId) ?? 0n;
    const finding = rules.checkLargeTransactionAnomaly(p.amount, avg, LARGE_TXN_MULTIPLIER);
    if (finding) {
      await upsertAnomaly(finding, p.id);
      openTxnIds.add(p.id);
      findingsCount++;
    }
  }
  await resolveStaleAnomaliesOfType("LARGE_TRANSACTION_ANOMALY", openTxnIds);

  logger.info("Anomaly detection sweep complete", { findingsCount });
  return { findingsCount };
}

export async function listAnomalies(params: {
  status?: string;
  type?: string;
  severity?: string;
  page: number;
  pageSize: number;
}) {
  const where = {
    status: params.status ?? "OPEN",
    ...(params.type ? { type: params.type as AnomalyType } : {}),
    ...(params.severity ? { severity: params.severity as any } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.anomaly.findMany({
      where,
      orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.anomaly.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: params.page,
      pageSize: params.pageSize,
      total,
      totalPages: Math.ceil(total / params.pageSize),
    },
  };
}

const ESCALATION_SEVERITIES = ["HIGH", "CRITICAL"];
const MAX_ESCALATIONS_PER_RUN = 10; // caps API cost/time per sweep, not a correctness limit

/**
 * Closes the architecture loop from product spec §32:
 *
 *   ...DETECT ANOMALY -> CALCULATE FINANCIAL IMPACT -> ASSESS RISK
 *   -> ASK CLAUDE FOR EXPLANATION/RECOMMENDATION -> CREATE FINANCIAL DECISION
 *   -> HUMAN APPROVAL...
 *
 * Finds open HIGH/CRITICAL anomalies with no Decision yet, asks Claude for
 * a structured recommendation for each, and creates the Decision (which in
 * turn creates its Approval per Phase 11). If Claude isn't configured, this
 * is a no-op — anomalies stay visible in the Risk Center regardless; this
 * only controls whether they also get escalated into the Decision Center
 * automatically.
 */
export async function escalateAnomaliesToDecisions(): Promise<{ escalated: number; skipped: string }> {
  if (!isClaudeConfigured) {
    return { escalated: 0, skipped: "Claude is not configured" };
  }

  const candidates = (await prisma.anomaly.findMany({
    where: {
      status: "OPEN",
      severity: { in: ESCALATION_SEVERITIES as any },
      decisions: { none: {} },
    },
    orderBy: { createdAt: "asc" },
    take: MAX_ESCALATIONS_PER_RUN,
  })) as {
    id: string;
    type: string;
    severity: string;
    score: number;
    evidence: unknown;
    financialImpact: bigint;
  }[];

  if (candidates.length === 0) {
    return { escalated: 0, skipped: "no eligible anomalies" };
  }

  let escalated = 0;
  for (const anomaly of candidates) {
    const rec = await generateDecisionRecommendation({
      type: anomaly.type,
      severity: anomaly.severity,
      score: anomaly.score,
      evidence: anomaly.evidence,
      financialImpact: anomaly.financialImpact,
    });

    if (!rec) continue; // Claude call failed - anomaly stays open, un-escalated, for next sweep to retry

    await createDecision({
      title: rec.title,
      problem: rec.problem,
      amountRupees: paiseToRupees(anomaly.financialImpact),
      risk: rec.riskLevel,
      confidence: rec.confidence,
      evidence: rec.evidence,
      recommendation: rec.recommendation,
      assumptions: rec.assumptions,
      requiresApproval: rec.requiresApproval,
      anomalyId: anomaly.id,
    });
    escalated++;
  }

  logger.info("Anomaly-to-decision escalation complete", { escalated, candidates: candidates.length });
  return { escalated, skipped: "" };
}

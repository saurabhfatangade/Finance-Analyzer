/**
 * financial-engine/anomalyRules.ts
 * -----------------------------------
 * Pure implementations of the 8 deterministic anomaly rules from product
 * spec §30. No I/O — anomalyService.ts fetches data and persists results.
 * Claude (Phase 9) explains these anomalies; it never invents or overrides
 * the score.
 */

export type AnomalyType =
  | "REFUND_SPIKE"
  | "SETTLEMENT_ANOMALY"
  | "AGED_EXCEPTION"
  | "LIQUIDITY_RISK"
  | "POSSIBLE_DUPLICATE"
  | "DISPUTE_RISK"
  | "MANUAL_APPROVAL_REQUIRED"
  | "LARGE_TRANSACTION_ANOMALY";

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface AnomalyFinding {
  type: AnomalyType;
  severity: Severity;
  score: number; // 0-100
  evidence: Record<string, unknown>;
  financialImpact: bigint;
}

// RULE 1: Refund volume > 130% rolling 30-day average -> REFUND_SPIKE
export function checkRefundSpike(
  currentDailyRate: number,
  baselineDailyAvg: number,
  exposureAmount: bigint
): AnomalyFinding | null {
  if (baselineDailyAvg <= 0) return null;
  const pctOfBaseline = (currentDailyRate / baselineDailyAvg) * 100;
  if (pctOfBaseline <= 130) return null;
  return {
    type: "REFUND_SPIKE",
    severity: pctOfBaseline > 200 ? "CRITICAL" : "HIGH",
    score: Math.min(100, Math.round(pctOfBaseline / 2)),
    evidence: { currentDailyRate, baselineDailyAvg, pctOfBaseline: Math.round(pctOfBaseline) },
    financialImpact: exposureAmount,
  };
}

// RULE 2: Settlement mismatch > 2% -> SETTLEMENT_ANOMALY
export function checkSettlementAnomaly(expectedAmount: bigint, actualAmount: bigint): AnomalyFinding | null {
  if (expectedAmount === 0n) return null;
  const diff = actualAmount - expectedAmount;
  const absDiffPct = Math.abs(Number(diff) / Number(expectedAmount)) * 100;
  if (absDiffPct <= 2) return null;
  return {
    type: "SETTLEMENT_ANOMALY",
    severity: absDiffPct > 10 ? "CRITICAL" : absDiffPct > 5 ? "HIGH" : "MEDIUM",
    score: Math.min(100, Math.round(absDiffPct * 5)),
    evidence: {
      expectedAmount: expectedAmount.toString(),
      actualAmount: actualAmount.toString(),
      diffPct: Math.round(absDiffPct * 10) / 10,
    },
    financialImpact: diff < 0n ? -diff : diff,
  };
}

// RULE 3: Unmatched settlement/exception older than threshold -> AGED_EXCEPTION
export function checkAgedException(ageInDays: number, amount: bigint, thresholdDays = 7): AnomalyFinding | null {
  if (ageInDays <= thresholdDays) return null;
  return {
    type: "AGED_EXCEPTION",
    severity: ageInDays > 30 ? "CRITICAL" : ageInDays > 14 ? "HIGH" : "MEDIUM",
    score: Math.min(100, ageInDays * 2),
    evidence: { ageInDays, thresholdDays },
    financialImpact: amount,
  };
}

// RULE 4: Projected cash < minimum liquidity threshold -> LIQUIDITY_RISK
export function checkLiquidityRisk(minimumProjected: bigint, threshold: bigint): AnomalyFinding | null {
  if (minimumProjected >= threshold) return null;
  const shortfall = threshold - minimumProjected;
  const shortfallPct = threshold > 0n ? (Number(shortfall) / Number(threshold)) * 100 : 100;
  return {
    type: "LIQUIDITY_RISK",
    severity: shortfallPct > 50 ? "CRITICAL" : shortfallPct > 20 ? "HIGH" : "MEDIUM",
    score: Math.min(100, Math.round(shortfallPct)),
    evidence: {
      minimumProjected: minimumProjected.toString(),
      threshold: threshold.toString(),
      shortfall: shortfall.toString(),
    },
    financialImpact: shortfall,
  };
}

// RULE 5: Invoice similarity > 90% -> POSSIBLE_DUPLICATE
export function checkPossibleDuplicateInvoice(similarityScore: number, amount: bigint): AnomalyFinding | null {
  if (similarityScore <= 90) return null;
  return {
    type: "POSSIBLE_DUPLICATE",
    severity: similarityScore > 97 ? "HIGH" : "MEDIUM",
    score: similarityScore,
    evidence: { similarityScore },
    financialImpact: amount,
  };
}

// RULE 6: Dispute rate > 2x historical baseline -> DISPUTE_RISK
export function checkDisputeRisk(
  currentRatePct: number,
  baselineRatePct: number,
  exposureAmount: bigint
): AnomalyFinding | null {
  if (baselineRatePct <= 0) return null;
  const multiple = currentRatePct / baselineRatePct;
  if (multiple <= 2) return null;
  return {
    type: "DISPUTE_RISK",
    severity: multiple > 4 ? "CRITICAL" : "HIGH",
    score: Math.min(100, Math.round(multiple * 20)),
    evidence: { currentRatePct, baselineRatePct, multiple: Math.round(multiple * 100) / 100 },
    financialImpact: exposureAmount,
  };
}

// RULE 7: Payout > approval threshold -> MANUAL_APPROVAL_REQUIRED
export function checkManualApprovalRequired(amount: bigint, threshold: bigint): AnomalyFinding | null {
  if (amount <= threshold) return null;
  return {
    type: "MANUAL_APPROVAL_REQUIRED",
    severity: "MEDIUM",
    score: 60,
    evidence: { amount: amount.toString(), threshold: threshold.toString() },
    financialImpact: amount,
  };
}

// RULE 8: Transaction amount > configured multiplier of historical average -> LARGE_TRANSACTION_ANOMALY
export function checkLargeTransactionAnomaly(
  amount: bigint,
  merchantAvgAmount: bigint,
  multiplier = 10
): AnomalyFinding | null {
  if (merchantAvgAmount <= 0n) return null;
  const ratio = Number(amount) / Number(merchantAvgAmount);
  if (ratio <= multiplier) return null;
  return {
    type: "LARGE_TRANSACTION_ANOMALY",
    severity: ratio > multiplier * 3 ? "CRITICAL" : ratio > multiplier * 1.5 ? "HIGH" : "MEDIUM",
    score: Math.min(100, Math.round(ratio * 3)),
    evidence: {
      amount: amount.toString(),
      merchantAvgAmount: merchantAvgAmount.toString(),
      ratio: Math.round(ratio * 10) / 10,
    },
    financialImpact: amount,
  };
}

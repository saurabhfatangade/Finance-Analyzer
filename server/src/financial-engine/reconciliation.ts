/**
 * financial-engine/reconciliation.ts
 * ------------------------------------
 * Pure matching logic for the reconciliation engine. No I/O here — takes
 * plain data, returns a verdict. reconciliationService.ts is responsible
 * for fetching data and persisting the result.
 *
 * Matching rules per product spec §11:
 *   1. payment ID
 *   2. settlement reference
 *   3. amount
 *   4. merchant
 *   5. date/time tolerance
 */

export const SETTLEMENT_DATE_TOLERANCE_DAYS = 2;

export type ReconciliationVerdictType =
  | "MATCHED"
  | "TIMING_MISMATCH"
  | "AMOUNT_MISMATCH"
  | "MISSING_SETTLEMENT"
  | "DUPLICATE"
  | "REQUIRES_REVIEW";

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ReconciliationVerdict {
  type: ReconciliationVerdictType;
  severity: Severity;
  recommendedAction: string;
}

export interface ReconciliationPaymentInput {
  id: string;
  merchantId: string;
  amount: bigint;
  settledAt: Date | null;
  createdAt: Date;
}

export interface ReconciliationSettlementItemInput {
  amount: bigint;
  settlementId: string;
}

export interface ReconciliationSettlementInput {
  merchantId: string;
  actualDate: Date | null;
  status: string;
}

export function evaluateReconciliation(input: {
  payment: ReconciliationPaymentInput;
  matchingItems: ReconciliationSettlementItemInput[];
  settlement: ReconciliationSettlementInput | null;
}): ReconciliationVerdict {
  const { payment, matchingItems, settlement } = input;

  // Rule: more than one settlement item referencing the same payment.
  if (matchingItems.length > 1) {
    return {
      type: "DUPLICATE",
      severity: "HIGH",
      recommendedAction: `Review ${matchingItems.length} settlement items referencing this single payment.`,
    };
  }

  const item = matchingItems[0];

  // Rule: payment claims to be settled but has no linked settlement item.
  if (!item) {
    const ageInDays = Math.floor((Date.now() - payment.createdAt.getTime()) / (1000 * 60 * 60 * 24));
    return {
      type: "MISSING_SETTLEMENT",
      severity: ageInDays > 14 ? "CRITICAL" : ageInDays > 5 ? "HIGH" : "MEDIUM",
      recommendedAction: "Confirm whether a settlement was ever generated for this payment.",
    };
  }

  // Rule: amount must match exactly.
  if (item.amount !== payment.amount) {
    return {
      type: "AMOUNT_MISMATCH",
      severity: "HIGH",
      recommendedAction: "Compare the settlement item amount against the original payment amount.",
    };
  }

  // Rule: merchant must match (should be structurally guaranteed by the FK
  // chain, but a data-integrity check costs nothing and catches bad imports).
  if (settlement && settlement.merchantId !== payment.merchantId) {
    return {
      type: "REQUIRES_REVIEW",
      severity: "CRITICAL",
      recommendedAction: "Merchant mismatch between payment and settlement — escalate immediately.",
    };
  }

  // Rule: settlement date must fall within tolerance of the payment's
  // settled-at date.
  if (settlement?.actualDate && payment.settledAt) {
    const diffDays = Math.abs(
      (settlement.actualDate.getTime() - payment.settledAt.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays > SETTLEMENT_DATE_TOLERANCE_DAYS) {
      return {
        type: "TIMING_MISMATCH",
        severity: diffDays > 7 ? "HIGH" : "MEDIUM",
        recommendedAction: `Settlement date is ${Math.round(diffDays)} day(s) outside the ${SETTLEMENT_DATE_TOLERANCE_DAYS}-day tolerance window.`,
      };
    }
  }

  return { type: "MATCHED", severity: "LOW", recommendedAction: "No action needed." };
}

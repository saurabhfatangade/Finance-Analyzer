import { describe, it, expect } from "vitest";
import {
  checkRefundSpike,
  checkSettlementAnomaly,
  checkAgedException,
  checkLiquidityRisk,
  checkPossibleDuplicateInvoice,
  checkDisputeRisk,
  checkManualApprovalRequired,
  checkLargeTransactionAnomaly,
} from "../src/financial-engine/anomalyRules";

describe("checkRefundSpike (Rule 1)", () => {
  it("triggers above 130% of baseline", () => {
    expect(checkRefundSpike(20, 10, 100000n)?.type).toBe("REFUND_SPIKE");
  });
  it("stays silent at or below baseline", () => {
    expect(checkRefundSpike(10, 10, 100000n)).toBeNull();
  });
});

describe("checkSettlementAnomaly (Rule 2)", () => {
  it("triggers above 2% mismatch", () => {
    expect(checkSettlementAnomaly(100000n, 105000n)?.type).toBe("SETTLEMENT_ANOMALY");
  });
  it("stays silent within 2%", () => {
    expect(checkSettlementAnomaly(100000n, 100500n)).toBeNull();
  });
});

describe("checkAgedException (Rule 3)", () => {
  it("triggers past the age threshold", () => {
    expect(checkAgedException(10, 5000n)?.type).toBe("AGED_EXCEPTION");
  });
  it("stays silent within the threshold", () => {
    expect(checkAgedException(5, 5000n)).toBeNull();
  });
});

describe("checkLiquidityRisk (Rule 4)", () => {
  it("triggers below the minimum threshold", () => {
    expect(checkLiquidityRisk(50n, 100n)?.type).toBe("LIQUIDITY_RISK");
  });
  it("stays silent above the threshold", () => {
    expect(checkLiquidityRisk(150n, 100n)).toBeNull();
  });
});

describe("checkPossibleDuplicateInvoice (Rule 5)", () => {
  it("triggers above 90% similarity", () => {
    expect(checkPossibleDuplicateInvoice(95, 1000n)?.type).toBe("POSSIBLE_DUPLICATE");
  });
  it("stays silent at or below 90%", () => {
    expect(checkPossibleDuplicateInvoice(85, 1000n)).toBeNull();
  });
});

describe("checkDisputeRisk (Rule 6)", () => {
  it("triggers above 2x historical baseline", () => {
    expect(checkDisputeRisk(10, 4, 1000n)?.type).toBe("DISPUTE_RISK");
  });
  it("stays silent at or below 2x", () => {
    expect(checkDisputeRisk(8, 4, 1000n)).toBeNull();
  });
});

describe("checkManualApprovalRequired (Rule 7)", () => {
  it("triggers above the approval threshold", () => {
    expect(checkManualApprovalRequired(6000000n, 5000000n)?.type).toBe("MANUAL_APPROVAL_REQUIRED");
  });
  it("stays silent under the threshold", () => {
    expect(checkManualApprovalRequired(4000000n, 5000000n)).toBeNull();
  });
});

describe("checkLargeTransactionAnomaly (Rule 8)", () => {
  it("triggers on a large multiple of the historical average", () => {
    expect(checkLargeTransactionAnomaly(50000n, 1000n)?.type).toBe("LARGE_TRANSACTION_ANOMALY");
  });
  it("stays silent near the historical average", () => {
    expect(checkLargeTransactionAnomaly(5000n, 1000n)).toBeNull();
  });
});

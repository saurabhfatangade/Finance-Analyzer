import { describe, it, expect } from "vitest";
import { evaluateReconciliation } from "../src/financial-engine/reconciliation";

const basePayment = {
  id: "pay_1",
  merchantId: "m1",
  amount: 10000n,
  settledAt: new Date("2026-08-01"),
  createdAt: new Date("2026-07-30"),
};

describe("evaluateReconciliation", () => {
  it("matches when amount, merchant, and date all agree", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [{ amount: 10000n, settlementId: "s1" }],
      settlement: { merchantId: "m1", actualDate: new Date("2026-08-01"), status: "COMPLETED" },
    });
    expect(result.type).toBe("MATCHED");
  });

  it("flags MISSING_SETTLEMENT when no settlement item exists", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [],
      settlement: null,
    });
    expect(result.type).toBe("MISSING_SETTLEMENT");
  });

  it("flags AMOUNT_MISMATCH when the settlement item amount differs", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [{ amount: 9000n, settlementId: "s1" }],
      settlement: { merchantId: "m1", actualDate: new Date("2026-08-01"), status: "COMPLETED" },
    });
    expect(result.type).toBe("AMOUNT_MISMATCH");
  });

  it("flags DUPLICATE when more than one settlement item references the payment", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [
        { amount: 10000n, settlementId: "s1" },
        { amount: 10000n, settlementId: "s2" },
      ],
      settlement: { merchantId: "m1", actualDate: new Date("2026-08-01"), status: "COMPLETED" },
    });
    expect(result.type).toBe("DUPLICATE");
  });

  it("flags REQUIRES_REVIEW on a merchant mismatch", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [{ amount: 10000n, settlementId: "s1" }],
      settlement: { merchantId: "OTHER", actualDate: new Date("2026-08-01"), status: "COMPLETED" },
    });
    expect(result.type).toBe("REQUIRES_REVIEW");
  });

  it("flags TIMING_MISMATCH outside the tolerance window", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [{ amount: 10000n, settlementId: "s1" }],
      settlement: { merchantId: "m1", actualDate: new Date("2026-08-11"), status: "COMPLETED" },
    });
    expect(result.type).toBe("TIMING_MISMATCH");
  });

  it("stays MATCHED within the tolerance window", () => {
    const result = evaluateReconciliation({
      payment: basePayment,
      matchingItems: [{ amount: 10000n, settlementId: "s1" }],
      settlement: { merchantId: "m1", actualDate: new Date("2026-08-02"), status: "COMPLETED" },
    });
    expect(result.type).toBe("MATCHED");
  });
});

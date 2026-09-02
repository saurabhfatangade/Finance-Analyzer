import { describe, it, expect } from "vitest";
import {
  mapPaymentStatus,
  mapPaymentMethod,
  mapRefundStatus,
  mapPayoutStatus,
} from "../src/financial-engine/razorpayMapping";

describe("mapPaymentStatus", () => {
  it("maps every known Razorpay payment status", () => {
    expect(mapPaymentStatus("created")).toBe("CREATED");
    expect(mapPaymentStatus("authorized")).toBe("AUTHORIZED");
    expect(mapPaymentStatus("captured")).toBe("CAPTURED");
    expect(mapPaymentStatus("failed")).toBe("FAILED");
    expect(mapPaymentStatus("refunded")).toBe("REFUNDED");
  });

  it("falls back to CREATED for an unrecognized status rather than throwing", () => {
    expect(mapPaymentStatus("something_new_razorpay_added")).toBe("CREATED");
  });
});

describe("mapPaymentMethod", () => {
  it("maps every known Razorpay payment method", () => {
    expect(mapPaymentMethod("card")).toBe("CARD");
    expect(mapPaymentMethod("upi")).toBe("UPI");
    expect(mapPaymentMethod("netbanking")).toBe("NETBANKING");
    expect(mapPaymentMethod("wallet")).toBe("WALLET");
    expect(mapPaymentMethod("emi")).toBe("EMI");
  });

  it("falls back to CARD for undefined or unrecognized methods", () => {
    expect(mapPaymentMethod(undefined)).toBe("CARD");
    expect(mapPaymentMethod("some_future_method")).toBe("CARD");
  });
});

describe("mapRefundStatus", () => {
  it("maps processed and failed explicitly", () => {
    expect(mapRefundStatus("processed")).toBe("PROCESSED");
    expect(mapRefundStatus("failed")).toBe("FAILED");
  });
  it("defaults everything else to PENDING", () => {
    expect(mapRefundStatus("created")).toBe("PENDING");
    expect(mapRefundStatus("anything_else")).toBe("PENDING");
  });
});

describe("mapPayoutStatus", () => {
  it("maps all four known Razorpay payout statuses", () => {
    expect(mapPayoutStatus("processed")).toBe("COMPLETED");
    expect(mapPayoutStatus("failed")).toBe("FAILED");
    expect(mapPayoutStatus("processing")).toBe("PROCESSING");
    expect(mapPayoutStatus("queued")).toBe("SCHEDULED");
  });
});

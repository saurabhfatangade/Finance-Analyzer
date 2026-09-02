/**
 * financial-engine/razorpayMapping.ts
 * -------------------------------------
 * Pure translation between Razorpay's webhook vocabulary and this schema's
 * enums. No I/O — razorpayMappingService.ts handles fetching/persisting;
 * this is just the lookup tables, kept here so they're testable without
 * needing a database connection.
 */

export function mapPaymentStatus(razorpayStatus: string): string {
  const map: Record<string, string> = {
    created: "CREATED",
    authorized: "AUTHORIZED",
    captured: "CAPTURED",
    failed: "FAILED",
    refunded: "REFUNDED",
  };
  return map[razorpayStatus] ?? "CREATED";
}

export function mapPaymentMethod(razorpayMethod: string | undefined): string {
  const map: Record<string, string> = {
    card: "CARD",
    upi: "UPI",
    netbanking: "NETBANKING",
    wallet: "WALLET",
    emi: "EMI",
  };
  return map[razorpayMethod ?? ""] ?? "CARD";
}

export function mapRefundStatus(razorpayStatus: string): string {
  if (razorpayStatus === "processed") return "PROCESSED";
  if (razorpayStatus === "failed") return "FAILED";
  return "PENDING";
}

export function mapPayoutStatus(razorpayStatus: string): string {
  if (razorpayStatus === "processed") return "COMPLETED";
  if (razorpayStatus === "failed") return "FAILED";
  if (razorpayStatus === "processing") return "PROCESSING";
  return "SCHEDULED";
}

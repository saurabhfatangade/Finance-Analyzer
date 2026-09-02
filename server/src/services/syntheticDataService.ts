/**
 * syntheticDataService
 * ---------------------
 * Generates a realistic synthetic financial environment so the app is fully
 * functional without Razorpay credentials (per product spec §36-37).
 *
 * All money values are BigInt minor units (paise). 1 rupee = 100 paise.
 * 1 crore (Cr) = 1,00,00,000 rupees = 1,000,000,000 paise (1e9).
 *
 * This module is pure/deterministic-friendly: it returns plain arrays of
 * records shaped to match the Prisma schema. prisma/seed.ts is responsible
 * for inserting them in FK-safe order via batched createMany calls.
 */

import { faker } from "@faker-js/faker";
import { randomUUID } from "crypto";

export const RUPEE = 100n; // paise per rupee
export const LAKH = 100_000n * RUPEE; // paise per lakh
export const CRORE = 10_000_000n * RUPEE; // paise per crore

export function rupees(n: number): bigint {
  return BigInt(Math.round(n * 100));
}

function id() {
  return randomUUID();
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function daysAgo(days: number, jitterHours = 12) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(d.getHours() - randomInt(0, jitterHours));
  return d;
}

function daysFromNow(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

// ------------------------------------------------------------------
// MERCHANTS
// ------------------------------------------------------------------

export interface MerchantSeed {
  id: string;
  name: string;
  email: string;
  category: string;
  riskScore: number;
  createdAt: Date;
}

const MERCHANT_CATEGORIES = [
  "E-commerce",
  "SaaS",
  "Food Delivery",
  "Travel",
  "Edtech",
  "Healthcare",
  "Gaming",
  "Logistics",
  "Fintech",
  "D2C Retail",
];

export function generateMerchants(count: number): MerchantSeed[] {
  return Array.from({ length: count }, () => ({
    id: id(),
    name: faker.company.name(),
    email: faker.internet.email().toLowerCase(),
    category: pick(MERCHANT_CATEGORIES),
    riskScore: randomInt(0, 100),
    createdAt: daysAgo(randomInt(30, 730)),
  }));
}

// ------------------------------------------------------------------
// VENDORS
// ------------------------------------------------------------------

export interface VendorSeed {
  id: string;
  name: string;
  email: string;
  category: string;
  riskScore: number;
  createdAt: Date;
}

const VENDOR_CATEGORIES = [
  "Cloud Infrastructure",
  "Office Supplies",
  "Marketing Agency",
  "Legal Services",
  "Logistics Partner",
  "Software Licensing",
  "Facilities",
  "Consulting",
];

export function generateVendors(count: number): VendorSeed[] {
  return Array.from({ length: count }, () => ({
    id: id(),
    name: `${faker.company.name()} ${pick(["Pvt Ltd", "LLP", "Inc", "Solutions"])}`,
    email: faker.internet.email().toLowerCase(),
    category: pick(VENDOR_CATEGORIES),
    riskScore: randomInt(0, 100),
    createdAt: daysAgo(randomInt(60, 1000)),
  }));
}

// ------------------------------------------------------------------
// PAYMENTS
// ------------------------------------------------------------------

export type PaymentMethod = "CARD" | "UPI" | "NETBANKING" | "WALLET" | "EMI";
export type PaymentStatus =
  | "CREATED"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

export interface PaymentSeed {
  id: string;
  razorpayPaymentId: string;
  merchantId: string;
  amount: bigint;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  riskScore: number;
  createdAt: Date;
  settledAt: Date | null;
}

const PAYMENT_METHODS: PaymentMethod[] = ["CARD", "UPI", "NETBANKING", "WALLET", "EMI"];
const PAYMENT_STATUS_WEIGHTS: [PaymentStatus, number][] = [
  ["CAPTURED", 78],
  ["REFUNDED", 6],
  ["PARTIALLY_REFUNDED", 3],
  ["FAILED", 9],
  ["AUTHORIZED", 3],
  ["CREATED", 1],
];

function weightedPick<T>(weighted: [T, number][]): T {
  const total = weighted.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [value, w] of weighted) {
    if (r < w) return value;
    r -= w;
  }
  return weighted[0][0];
}

export function generatePayments(merchants: MerchantSeed[], count: number): PaymentSeed[] {
  return Array.from({ length: count }, (_, i) => {
    const merchant = pick(merchants);
    const createdAt = daysAgo(randomInt(0, 90));
    const status = weightedPick(PAYMENT_STATUS_WEIGHTS);
    // occasional large-value outliers to exercise LARGE_TRANSACTION_ANOMALY
    const isLarge = Math.random() < 0.004;
    const amount = isLarge
      ? rupees(randomInt(500_000, 4_000_000))
      : rupees(randomInt(150, 45_000));

    return {
      id: id(),
      razorpayPaymentId: `pay_synthetic_${i}_${id().slice(0, 8)}`,
      merchantId: merchant.id,
      amount,
      currency: "INR",
      method: pick(PAYMENT_METHODS),
      status,
      riskScore: isLarge ? randomInt(60, 95) : randomInt(0, 40),
      createdAt,
      settledAt: status === "CAPTURED" ? daysAgo(randomInt(0, 3)) : null,
    };
  });
}

// ------------------------------------------------------------------
// SETTLEMENTS + SETTLEMENT ITEMS
// ------------------------------------------------------------------

export type SettlementStatus = "PENDING" | "COMPLETED" | "DELAYED" | "MISMATCHED";

export interface SettlementSeed {
  id: string;
  merchantId: string;
  expectedAmount: bigint;
  actualAmount: bigint;
  difference: bigint;
  expectedDate: Date;
  actualDate: Date | null;
  status: SettlementStatus;
  createdAt: Date;
}

export interface SettlementItemSeed {
  id: string;
  settlementId: string;
  paymentId: string;
  amount: bigint;
  matched: boolean;
}

export function generateSettlements(
  merchants: MerchantSeed[],
  payments: PaymentSeed[],
  count: number
): { settlements: SettlementSeed[]; items: SettlementItemSeed[] } {
  const capturedByMerchant = new Map<string, PaymentSeed[]>();
  for (const p of payments) {
    if (p.status !== "CAPTURED") continue;
    const list = capturedByMerchant.get(p.merchantId) ?? [];
    list.push(p);
    capturedByMerchant.set(p.merchantId, list);
  }

  const settlements: SettlementSeed[] = [];
  const items: SettlementItemSeed[] = [];

  for (let i = 0; i < count; i++) {
    const merchant = pick(merchants);
    const pool = capturedByMerchant.get(merchant.id) ?? [];
    const batchSize = Math.min(pool.length, randomInt(1, 12));
    const batch = pool.sort(() => Math.random() - 0.5).slice(0, batchSize);

    const expectedAmount = batch.reduce((sum, p) => sum + p.amount, 0n) || rupees(randomInt(5_000, 200_000));
    const expectedDate = daysAgo(randomInt(0, 60));

    const roll = Math.random();
    let status: SettlementStatus;
    let actualAmount: bigint;
    let actualDate: Date | null;

    if (roll < 0.82) {
      status = "COMPLETED";
      actualAmount = expectedAmount;
      actualDate = expectedDate;
    } else if (roll < 0.93) {
      status = "DELAYED";
      actualAmount = expectedAmount;
      actualDate = null;
    } else if (roll < 0.98) {
      status = "MISMATCHED";
      const driftPct = (randomInt(3, 12) / 100) * (Math.random() < 0.5 ? -1 : 1);
      actualAmount = expectedAmount + BigInt(Math.round(Number(expectedAmount) * driftPct));
      actualDate = expectedDate;
    } else {
      status = "PENDING";
      actualAmount = 0n;
      actualDate = null;
    }

    const settlementId = id();
    settlements.push({
      id: settlementId,
      merchantId: merchant.id,
      expectedAmount,
      actualAmount,
      difference: actualAmount - expectedAmount,
      expectedDate,
      actualDate,
      status,
      createdAt: expectedDate,
    });

    for (const p of batch) {
      items.push({
        id: id(),
        settlementId,
        paymentId: p.id,
        amount: p.amount,
        matched: status === "COMPLETED",
      });
    }
  }

  return { settlements, items };
}

// ------------------------------------------------------------------
// REFUNDS
// ------------------------------------------------------------------

export type RefundStatus = "PENDING" | "PROCESSED" | "FAILED";

export interface RefundSeed {
  id: string;
  paymentId: string;
  merchantId: string;
  amount: bigint;
  reason: string;
  status: RefundStatus;
  createdAt: Date;
}

const REFUND_REASONS = [
  "Customer requested cancellation",
  "Product not delivered",
  "Duplicate charge",
  "Service not rendered",
  "Quality issue",
];

export function generateRefunds(payments: PaymentSeed[], count: number): RefundSeed[] {
  const eligible = payments.filter((p) => p.status === "CAPTURED" || p.status === "REFUNDED" || p.status === "PARTIALLY_REFUNDED");
  return Array.from({ length: count }, () => {
    const payment = pick(eligible.length ? eligible : payments);
    const full = Math.random() < 0.7;
    return {
      id: id(),
      paymentId: payment.id,
      merchantId: payment.merchantId,
      amount: full ? payment.amount : payment.amount / 2n,
      reason: pick(REFUND_REASONS),
      status: weightedPick<RefundStatus>([
        ["PROCESSED", 85],
        ["PENDING", 12],
        ["FAILED", 3],
      ]),
      createdAt: daysAgo(randomInt(0, 45)),
    };
  });
}

// ------------------------------------------------------------------
// DISPUTES
// ------------------------------------------------------------------

export type DisputeReason =
  | "FRAUDULENT"
  | "DUPLICATE"
  | "PRODUCT_NOT_RECEIVED"
  | "SUBSCRIPTION_CANCELLED"
  | "OTHER";
export type DisputeStatus = "OPEN" | "UNDER_REVIEW" | "WON" | "LOST" | "CLOSED";

export interface DisputeSeed {
  id: string;
  paymentId: string;
  merchantId: string;
  amount: bigint;
  reason: DisputeReason;
  status: DisputeStatus;
  createdAt: Date;
  resolvedAt: Date | null;
}

const DISPUTE_REASONS: DisputeReason[] = [
  "FRAUDULENT",
  "DUPLICATE",
  "PRODUCT_NOT_RECEIVED",
  "SUBSCRIPTION_CANCELLED",
  "OTHER",
];

export function generateDisputes(payments: PaymentSeed[], count: number): DisputeSeed[] {
  const eligible = payments.filter((p) => p.status === "CAPTURED");
  return Array.from({ length: count }, () => {
    const payment = pick(eligible.length ? eligible : payments);
    const status = weightedPick<DisputeStatus>([
      ["OPEN", 35],
      ["UNDER_REVIEW", 25],
      ["WON", 15],
      ["LOST", 15],
      ["CLOSED", 10],
    ]);
    const createdAt = daysAgo(randomInt(0, 60));
    const resolved = status === "WON" || status === "LOST" || status === "CLOSED";
    return {
      id: id(),
      paymentId: payment.id,
      merchantId: payment.merchantId,
      amount: payment.amount,
      reason: pick(DISPUTE_REASONS),
      status,
      createdAt,
      resolvedAt: resolved ? daysAgo(randomInt(0, 10)) : null,
    };
  });
}

// ------------------------------------------------------------------
// INVOICES + VENDOR PAYMENTS
// ------------------------------------------------------------------

export type InvoiceStatus = "PENDING" | "APPROVED" | "PAID" | "OVERDUE" | "DISPUTED";

export interface InvoiceSeed {
  id: string;
  invoiceNumber: string;
  vendorId: string;
  amount: bigint;
  issueDate: Date;
  dueDate: Date;
  status: InvoiceStatus;
  description: string;
  similarityScore: number | null;
  duplicateOfId: string | null;
  createdAt: Date;
}

const INVOICE_DESCRIPTIONS = [
  "Monthly cloud infrastructure charges",
  "Marketing campaign - Q performance",
  "Office lease and facilities",
  "Software license renewal",
  "Consulting services rendered",
  "Logistics and freight charges",
];

export function generateInvoices(vendors: VendorSeed[], count: number): InvoiceSeed[] {
  const invoices: InvoiceSeed[] = [];

  // Reserve ~2% of the batch to be near-duplicates of an earlier invoice,
  // so the duplicate-detection UI (Phase 5) has real matches to show.
  const duplicateRate = 0.02;

  for (let i = 0; i < count; i++) {
    const makeDuplicate = invoices.length > 0 && Math.random() < duplicateRate;

    if (makeDuplicate) {
      const original = pick(invoices);
      const driftedAmount =
        original.amount + BigInt(randomInt(-500, 500)); // trivially different amount
      invoices.push({
        id: id(),
        invoiceNumber: `${original.invoiceNumber}-R`,
        vendorId: original.vendorId,
        amount: driftedAmount,
        issueDate: new Date(original.issueDate.getTime() + 1000 * 60 * 60 * randomInt(1, 48)),
        dueDate: original.dueDate,
        status: "PENDING",
        description: original.description,
        similarityScore: randomInt(90, 99),
        duplicateOfId: original.id,
        createdAt: new Date(),
      });
      continue;
    }

    const vendor = pick(vendors);
    const issueDate = daysAgo(randomInt(0, 75));
    const dueDate = new Date(issueDate);
    dueDate.setDate(dueDate.getDate() + pick([15, 30, 45, 60]));
    const isOverdue = dueDate < new Date() && Math.random() < 0.4;

    invoices.push({
      id: id(),
      invoiceNumber: `INV-${faker.string.alphanumeric(8).toUpperCase()}`,
      vendorId: vendor.id,
      amount: rupees(randomInt(5_000, 1_200_000)),
      issueDate,
      dueDate,
      status: isOverdue ? "OVERDUE" : weightedPick<InvoiceStatus>([
        ["PENDING", 30],
        ["APPROVED", 25],
        ["PAID", 40],
        ["DISPUTED", 5],
      ]),
      description: pick(INVOICE_DESCRIPTIONS),
      similarityScore: null,
      duplicateOfId: null,
      createdAt: issueDate,
    });
  }

  return invoices;
}

export interface VendorPaymentSeed {
  id: string;
  vendorId: string;
  invoiceId: string | null;
  amount: bigint;
  method: string;
  paidAt: Date;
}

export function generateVendorPayments(invoices: InvoiceSeed[]): VendorPaymentSeed[] {
  return invoices
    .filter((inv) => inv.status === "PAID")
    .map((inv) => ({
      id: id(),
      vendorId: inv.vendorId,
      invoiceId: inv.id,
      amount: inv.amount,
      method: pick(["NEFT", "RTGS", "UPI", "Cheque"]),
      paidAt: new Date(inv.dueDate.getTime() - 1000 * 60 * 60 * 24 * randomInt(0, 5)),
    }));
}

// ------------------------------------------------------------------
// PAYOUTS
// ------------------------------------------------------------------

export type PayoutStatus = "SCHEDULED" | "PROCESSING" | "COMPLETED" | "FAILED" | "ON_HOLD";

export interface PayoutSeed {
  id: string;
  recipient: string;
  amount: bigint;
  purpose: string;
  scheduledAt: Date;
  status: PayoutStatus;
  requiresApproval: boolean;
  createdAt: Date;
}

const PAYOUT_PURPOSES = ["Vendor settlement", "Refund batch", "Payroll", "Merchant payout", "Tax remittance"];

export function generatePayouts(count: number): PayoutSeed[] {
  return Array.from({ length: count }, () => {
    const amount = rupees(randomInt(2_000, 800_000));
    const status = weightedPick<PayoutStatus>([
      ["COMPLETED", 55],
      ["SCHEDULED", 25],
      ["PROCESSING", 10],
      ["ON_HOLD", 5],
      ["FAILED", 5],
    ]);
    return {
      id: id(),
      recipient: faker.company.name(),
      amount,
      purpose: pick(PAYOUT_PURPOSES),
      scheduledAt: status === "SCHEDULED" ? daysFromNow(randomInt(0, 5)) : daysAgo(randomInt(0, 30)),
      status,
      requiresApproval: amount > CRORE / 2n, // > 50 lakh requires approval
      createdAt: daysAgo(randomInt(0, 30)),
    };
  });
}

// ------------------------------------------------------------------
// BANK TRANSACTIONS
// ------------------------------------------------------------------

export interface BankTransactionSeed {
  id: string;
  amount: bigint;
  direction: "CREDIT" | "DEBIT";
  description: string;
  occurredAt: Date;
  matched: boolean;
}

export function generateBankTransactions(count: number): BankTransactionSeed[] {
  return Array.from({ length: count }, () => {
    const direction = Math.random() < 0.55 ? "CREDIT" : "DEBIT";
    return {
      id: id(),
      amount: rupees(randomInt(500, 600_000)),
      direction,
      description:
        direction === "CREDIT"
          ? pick(["Settlement credit", "Customer payment", "Interest credit"])
          : pick(["Vendor payment", "Payout debit", "Bank charges", "Tax payment"]),
      occurredAt: daysAgo(randomInt(0, 90)),
      matched: Math.random() < 0.88,
    };
  });
}

// ------------------------------------------------------------------
// DETERMINISTIC DEMO SCENARIO (product spec §37)
// ------------------------------------------------------------------
// These records are inserted in addition to the bulk random data above, so
// the Dashboard / Decision Center always have the exact scenario described
// in the spec: a ₹3.2 Cr delayed settlement, a 35% refund spike, and a
// ₹5.8 Cr same-day payout concentration.

export function buildDemoScenario(merchants: MerchantSeed[], vendors: VendorSeed[]) {
  const demoMerchant = merchants[0];
  const demoVendor = vendors[0];

  // Step 3: ₹3.2 Cr settlement delay
  // ₹3.2 Cr = 3,20,00,000 rupees = 3,20,00,000 * 100 paise.
  const delayedSettlementAmount = 3_20_00_000n * RUPEE;
  const delayedSettlement: SettlementSeed = {
    id: id(),
    merchantId: demoMerchant.id,
    expectedAmount: delayedSettlementAmount,
    actualAmount: delayedSettlementAmount,
    difference: 0n,
    expectedDate: daysAgo(2),
    actualDate: null,
    status: "DELAYED",
    createdAt: daysAgo(2),
  };

  // Step 2: refund spike batch (35% above baseline) - tagged via metadata,
  // volume handled by anomaly engine (Phase 8) comparing counts/amounts.
  const spikeRefunds: RefundSeed[] = Array.from({ length: 40 }, () => ({
    id: id(),
    paymentId: "", // linked in seed.ts to a real captured payment for this merchant
    merchantId: demoMerchant.id,
    amount: rupees(randomInt(2_000, 60_000)),
    reason: "Customer requested cancellation",
    status: "PROCESSED",
    createdAt: daysAgo(randomInt(0, 2)),
  }));

  // Step 4: ₹5.8 Cr payout concentration within 24 hours
  const concentratedPayouts: PayoutSeed[] = Array.from({ length: 6 }, (_, i) => ({
    id: id(),
    recipient: `${demoVendor.name} Settlement Pool ${i + 1}`,
    amount: BigInt(Math.round((580_00_000 / 6) * 100)), // ~₹5.8 Cr split across 6 payouts
    purpose: "Merchant payout",
    scheduledAt: daysFromNow(0),
    status: "SCHEDULED" as PayoutStatus,
    requiresApproval: true,
    createdAt: new Date(),
  }));

  // Duplicate invoice example (~93% similarity)
  const originalInvoice: InvoiceSeed = {
    id: id(),
    invoiceNumber: "INV-DEMO0001",
    vendorId: demoVendor.id,
    amount: rupees(840_000),
    issueDate: daysAgo(10),
    dueDate: daysAgo(-20),
    status: "APPROVED",
    description: "Monthly cloud infrastructure charges",
    similarityScore: null,
    duplicateOfId: null,
    createdAt: daysAgo(10),
  };
  const duplicateInvoice: InvoiceSeed = {
    id: id(),
    invoiceNumber: "INV-DEMO0001-DUP",
    vendorId: demoVendor.id,
    amount: rupees(840_500),
    issueDate: daysAgo(9),
    dueDate: daysAgo(-20),
    status: "PENDING",
    description: "Monthly cloud infrastructure charges",
    similarityScore: 93,
    duplicateOfId: originalInvoice.id,
    createdAt: daysAgo(9),
  };

  return {
    delayedSettlement,
    spikeRefunds,
    concentratedPayouts,
    duplicateInvoices: [originalInvoice, duplicateInvoice],
  };
}

/**
 * Phase 2 seed script.
 *
 * Populates the database with a full synthetic financial environment so the
 * app works end-to-end without any Razorpay credentials, per product spec
 * §36 (bulk volume) and §37 (deterministic demo scenario).
 *
 * NOTE ON VERIFICATION: this script could not be executed inside the
 * sandboxed environment this schema was authored in, because Prisma's
 * query-engine binary is fetched from binaries.prisma.sh at `prisma
 * generate` / `prisma migrate` time, and that domain is not reachable from
 * this container's network egress allowlist. The script has been reviewed
 * carefully against the schema field-by-field, but you should run:
 *
 *   npm run prisma:generate
 *   npm run prisma:migrate
 *   npm run prisma:seed
 *
 * ...in your own environment and treat the first run as the real
 * verification pass. Please report back anything that fails.
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  generateMerchants,
  generateVendors,
  generatePayments,
  generateSettlements,
  generateRefunds,
  generateDisputes,
  generateInvoices,
  generateVendorPayments,
  generatePayouts,
  generateBankTransactions,
  buildDemoScenario,
  type PaymentSeed,
} from "../src/services/syntheticDataService";

const prisma = new PrismaClient();

// Volumes per product spec §36. Demo-scenario records (§37) are added on
// top of these, so actual row counts run slightly over these targets.
const COUNTS = {
  merchants: 500,
  vendors: 400,
  payments: 50_000,
  settlements: 3_000,
  refunds: 760, // + 40 demo spike refunds = 800 total, matching spec
  disputes: 150,
  invoices: 2_000,
  payouts: 494, // + 6 demo concentrated payouts = 500 total, matching spec
  bankTransactions: 20_000,
};

const CHUNK_SIZE = 2_000;

async function chunkedCreateMany<T>(
  label: string,
  rows: T[],
  insert: (batch: T[]) => Promise<unknown>
) {
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const batch = rows.slice(i, i + CHUNK_SIZE);
    await insert(batch);
    process.stdout.write(
      `\r  ${label}: ${Math.min(i + CHUNK_SIZE, rows.length)}/${rows.length}`
    );
  }
  process.stdout.write("\n");
}

async function seedDemoUsers() {
  console.log("Seeding demo users...");
  const password = await bcrypt.hash("demo-password", 10);

  const users = [
    { email: "admin@demo.local", name: "Admin User", role: "ADMIN" as const },
    { email: "finance@demo.local", name: "Priya Sharma", role: "FINANCE_MANAGER" as const },
    { email: "analyst@demo.local", name: "Rahul Mehta", role: "FINANCE_ANALYST" as const },
    { email: "ops@demo.local", name: "Ananya Rao", role: "OPERATIONS" as const },
    { email: "auditor@demo.local", name: "Vikram Nair", role: "AUDITOR" as const },
    { email: "viewer@demo.local", name: "Demo Viewer", role: "VIEWER" as const },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: password },
    });
  }
}

async function seedRolesAndPermissions() {
  console.log("Seeding roles & permissions...");
  const roleNames = [
    "ADMIN",
    "FINANCE_MANAGER",
    "FINANCE_ANALYST",
    "OPERATIONS",
    "AUDITOR",
    "VIEWER",
  ] as const;

  for (const name of roleNames) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  const permissions = [
    "decision.approve",
    "decision.reject",
    "decision.escalate",
    "payout.approve",
    "invoice.approve",
    "report.generate",
    "audit.view",
  ];

  for (const key of permissions) {
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key },
    });
  }
}

async function main() {
  console.log("=== AI Finance Controller — synthetic data seed ===\n");

  await seedRolesAndPermissions();
  await seedDemoUsers();

  console.log("\nGenerating in-memory synthetic dataset...");
  const merchants = generateMerchants(COUNTS.merchants);
  const vendors = generateVendors(COUNTS.vendors);
  const payments = generatePayments(merchants, COUNTS.payments);
  const { settlements, items: settlementItems } = generateSettlements(
    merchants,
    payments,
    COUNTS.settlements
  );
  const refunds = generateRefunds(payments, COUNTS.refunds);
  const disputes = generateDisputes(payments, COUNTS.disputes);
  const invoices = generateInvoices(vendors, COUNTS.invoices);
  const vendorPayments = generateVendorPayments(invoices);
  const payouts = generatePayouts(COUNTS.payouts);
  const bankTransactions = generateBankTransactions(COUNTS.bankTransactions);

  // Deterministic demo scenario (spec §37): a ₹3.2 Cr delayed settlement,
  // a refund spike, a ₹5.8 Cr same-day payout concentration, and a
  // near-duplicate invoice pair.
  const demo = buildDemoScenario(merchants, vendors);
  const demoMerchantCapturedPayments = payments.filter(
    (p: PaymentSeed) => p.merchantId === merchants[0].id && p.status === "CAPTURED"
  );
  const linkedSpikeRefunds = demo.spikeRefunds.map((r, i) => ({
    ...r,
    paymentId:
      demoMerchantCapturedPayments[i % Math.max(demoMerchantCapturedPayments.length, 1)]?.id ??
      payments[0].id,
  }));

  console.log("Inserting into database...\n");

  await prisma.merchant.createMany({ data: merchants });
  console.log(`  merchants: ${merchants.length}`);

  await prisma.vendor.createMany({ data: vendors });
  console.log(`  vendors: ${vendors.length}`);

  await chunkedCreateMany("payments", payments, (batch) =>
    prisma.payment.createMany({ data: batch })
  );

  await chunkedCreateMany("settlements", settlements, (batch) =>
    prisma.settlement.createMany({ data: batch })
  );
  await prisma.settlement.create({ data: demo.delayedSettlement });

  await chunkedCreateMany("settlementItems", settlementItems, (batch) =>
    prisma.settlementItem.createMany({ data: batch })
  );

  await chunkedCreateMany("refunds", refunds, (batch) =>
    prisma.refund.createMany({ data: batch })
  );
  await prisma.refund.createMany({ data: linkedSpikeRefunds });

  await chunkedCreateMany("disputes", disputes, (batch) =>
    prisma.dispute.createMany({ data: batch })
  );

  // Invoices reference each other via duplicateOfId, so the "original" must
  // be inserted before rows that point back at it. generateInvoices()
  // already emits originals before their duplicates in array order.
  await chunkedCreateMany("invoices", invoices, (batch) =>
    prisma.invoice.createMany({ data: batch })
  );
  await prisma.invoice.create({ data: demo.duplicateInvoices[0] });
  await prisma.invoice.create({ data: demo.duplicateInvoices[1] });

  await chunkedCreateMany("vendorPayments", vendorPayments, (batch) =>
    prisma.vendorPayment.createMany({ data: batch })
  );

  await prisma.payout.createMany({ data: payouts });
  console.log(`  payouts: ${payouts.length}`);
  await prisma.payout.createMany({ data: demo.concentratedPayouts });

  await chunkedCreateMany("bankTransactions", bankTransactions, (batch) =>
    prisma.bankTransaction.createMany({ data: batch })
  );

  console.log("\nBuilding financial event stream...");
  const financialEvents = [
    ...payments.map((p) => ({
      source: "synthetic",
      type: "PAYMENT" as const,
      entityId: p.id,
      merchantId: p.merchantId,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      occurredAt: p.createdAt,
    })),
    ...settlements.map((s) => ({
      source: "synthetic",
      type: "SETTLEMENT" as const,
      entityId: s.id,
      merchantId: s.merchantId,
      amount: s.actualAmount,
      currency: "INR",
      status: s.status,
      occurredAt: s.expectedDate,
    })),
    ...refunds.map((r) => ({
      source: "synthetic",
      type: "REFUND" as const,
      entityId: r.id,
      merchantId: r.merchantId,
      amount: r.amount,
      currency: "INR",
      status: r.status,
      occurredAt: r.createdAt,
    })),
    ...disputes.map((d) => ({
      source: "synthetic",
      type: "DISPUTE" as const,
      entityId: d.id,
      merchantId: d.merchantId,
      amount: d.amount,
      currency: "INR",
      status: d.status,
      occurredAt: d.createdAt,
    })),
    ...payouts.map((p) => ({
      source: "synthetic",
      type: "PAYOUT" as const,
      entityId: p.id,
      merchantId: null,
      amount: p.amount,
      currency: "INR",
      status: p.status,
      occurredAt: p.createdAt,
    })),
    ...invoices.map((i) => ({
      source: "synthetic",
      type: "INVOICE" as const,
      entityId: i.id,
      merchantId: null,
      amount: i.amount,
      currency: "INR",
      status: i.status,
      occurredAt: i.issueDate,
    })),
    ...vendorPayments.map((v) => ({
      source: "synthetic",
      type: "VENDOR_PAYMENT" as const,
      entityId: v.id,
      merchantId: null,
      amount: v.amount,
      currency: "INR",
      status: "PAID",
      occurredAt: v.paidAt,
    })),
    ...bankTransactions.map((b) => ({
      source: "synthetic",
      type: "BANK_TRANSACTION" as const,
      entityId: b.id,
      merchantId: null,
      amount: b.amount,
      currency: "INR",
      status: b.matched ? "MATCHED" : "UNMATCHED",
      occurredAt: b.occurredAt,
    })),
  ];

  await chunkedCreateMany("financialEvents", financialEvents, (batch) =>
    prisma.financialEvent.createMany({ data: batch })
  );

  console.log("\n=== Seed complete ===");
  console.log(`Merchants:        ${merchants.length}`);
  console.log(`Vendors:          ${vendors.length}`);
  console.log(`Payments:         ${payments.length}`);
  console.log(`Settlements:      ${settlements.length + 1} (incl. 1 demo delayed settlement)`);
  console.log(`Refunds:          ${refunds.length + linkedSpikeRefunds.length}`);
  console.log(`Disputes:         ${disputes.length}`);
  console.log(`Invoices:         ${invoices.length + 2} (incl. 1 demo duplicate pair)`);
  console.log(`Vendor Payments:  ${vendorPayments.length}`);
  console.log(`Payouts:          ${payouts.length + demo.concentratedPayouts.length}`);
  console.log(`Bank Transactions:${bankTransactions.length}`);
  console.log(`Financial Events: ${financialEvents.length}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

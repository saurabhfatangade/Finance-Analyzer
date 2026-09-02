import { prisma } from "../config/prisma.js";
import { logger } from "../utils/logger.js";
import { getPayoutApprovalThresholdPaise } from "./settingsService.js";
import { mapPaymentStatus, mapPaymentMethod, mapRefundStatus, mapPayoutStatus } from "../financial-engine/razorpayMapping.js";

/**
 * Real Razorpay webhooks are scoped to a single merchant account, while
 * this schema models a marketplace with many merchants. Rather than
 * silently guessing, live-received events are attributed to one
 * designated merchant record so they're clearly identifiable and don't
 * get mixed into the synthetic multi-merchant dataset by accident.
 */
const LIVE_MERCHANT_NAME = "Razorpay Live Account";

async function getOrCreateLiveMerchant(): Promise<string> {
  const existing = await prisma.merchant.findFirst({ where: { name: LIVE_MERCHANT_NAME } });
  if (existing) return existing.id;
  const created = await prisma.merchant.create({
    data: { name: LIVE_MERCHANT_NAME, category: "Razorpay Live", riskScore: 0 },
  });
  return created.id;
}

async function recordFinancialEvent(params: {
  type: "PAYMENT" | "REFUND" | "PAYOUT";
  entityId: string;
  merchantId?: string;
  amount: bigint;
  status: string;
  occurredAt: Date;
}) {
  await prisma.financialEvent.create({
    data: {
      source: "razorpay",
      type: params.type,
      entityId: params.entityId,
      merchantId: params.merchantId,
      amount: params.amount,
      currency: "INR",
      status: params.status,
      occurredAt: params.occurredAt,
    },
  });
}

export async function mapPaymentEvent(entity: any, eventType: string) {
  const merchantId = await getOrCreateLiveMerchant();
  const status = mapPaymentStatus(entity.status);
  const amount = BigInt(entity.amount);
  const occurredAt = entity.created_at ? new Date(entity.created_at * 1000) : new Date();

  const payment = await prisma.payment.upsert({
    where: { razorpayPaymentId: entity.id },
    create: {
      razorpayPaymentId: entity.id,
      merchantId,
      amount,
      currency: entity.currency ?? "INR",
      method: mapPaymentMethod(entity.method),
      status,
      riskScore: 0,
      createdAt: occurredAt,
      settledAt: status === "CAPTURED" ? new Date() : null,
    },
    update: {
      status,
      settledAt: status === "CAPTURED" ? new Date() : undefined,
    },
  });

  await recordFinancialEvent({
    type: "PAYMENT",
    entityId: payment.id,
    merchantId,
    amount,
    status,
    occurredAt,
  });

  logger.info("Mapped Razorpay payment webhook to Payment record", {
    razorpayPaymentId: entity.id,
    status,
    eventType,
  });
}

export async function mapRefundEvent(entity: any) {
  const payment = await prisma.payment.findUnique({ where: { razorpayPaymentId: entity.payment_id } });
  if (!payment) {
    // The refund references a payment we've never seen (e.g. one that
    // predates this app's webhook subscription). Nothing to link it to -
    // log and skip rather than fabricate a payment record.
    logger.warn("Refund webhook received for unknown payment - skipping domain mapping", {
      razorpayPaymentId: entity.payment_id,
      razorpayRefundId: entity.id,
    });
    return;
  }

  const status = mapRefundStatus(entity.status);
  const amount = BigInt(entity.amount);
  const occurredAt = entity.created_at ? new Date(entity.created_at * 1000) : new Date();

  const refund = await prisma.refund.upsert({
    where: { razorpayRefundId: entity.id },
    create: {
      razorpayRefundId: entity.id,
      paymentId: payment.id,
      merchantId: payment.merchantId,
      amount,
      reason: entity.notes?.reason ?? null,
      status,
      createdAt: occurredAt,
    },
    update: { status },
  });

  await recordFinancialEvent({
    type: "REFUND",
    entityId: refund.id,
    merchantId: payment.merchantId,
    amount,
    status,
    occurredAt,
  });

  logger.info("Mapped Razorpay refund webhook to Refund record", { razorpayRefundId: entity.id, status });
}

export async function mapPayoutEvent(entity: any) {
  const status = mapPayoutStatus(entity.status);

  const amount = BigInt(entity.amount);
  const occurredAt = entity.created_at ? new Date(entity.created_at * 1000) : new Date();
  const approvalThreshold = await getPayoutApprovalThresholdPaise();

  const payout = await prisma.payout.upsert({
    where: { razorpayPayoutId: entity.id },
    create: {
      razorpayPayoutId: entity.id,
      recipient: entity.fund_account?.id ?? entity.fund_account_id ?? "Unknown recipient",
      amount,
      purpose: entity.purpose ?? null,
      scheduledAt: occurredAt,
      status,
      requiresApproval: amount > approvalThreshold,
    },
    update: { status },
  });

  await recordFinancialEvent({
    type: "PAYOUT",
    entityId: payout.id,
    amount,
    status,
    occurredAt,
  });

  logger.info("Mapped Razorpay payout webhook to Payout record", { razorpayPayoutId: entity.id, status });
}

const SUPPORTED_EVENT_PREFIXES = ["payment.", "refund.", "payout."];

/**
 * Entry point called by the webhook worker. Payload shape follows
 * Razorpay's documented webhook format:
 *   { event: "payment.captured", payload: { payment: { entity: {...} } } }
 */
export async function mapWebhookEventToDomainRecords(eventType: string, payload: any): Promise<void> {
  const entityWrapper = payload?.payload;
  if (!entityWrapper) return;

  if (eventType.startsWith("payment.") && entityWrapper.payment?.entity) {
    await mapPaymentEvent(entityWrapper.payment.entity, eventType);
    return;
  }
  if (eventType.startsWith("refund.") && entityWrapper.refund?.entity) {
    await mapRefundEvent(entityWrapper.refund.entity);
    return;
  }
  if (eventType.startsWith("payout.") && entityWrapper.payout?.entity) {
    await mapPayoutEvent(entityWrapper.payout.entity);
    return;
  }

  if (SUPPORTED_EVENT_PREFIXES.some((p) => eventType.startsWith(p))) {
    logger.warn("Recognized event prefix but expected entity payload shape was missing", { eventType });
  } else {
    logger.info("No domain mapping implemented for this Razorpay event type", { eventType });
  }
}

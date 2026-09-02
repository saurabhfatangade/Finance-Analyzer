import type { Request, Response } from "express";
import crypto from "crypto";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { webhookQueue } from "../jobs/queues.js";
import { logger } from "../utils/logger.js";

/**
 * Verifies the Razorpay webhook signature using the raw request body.
 * IMPORTANT: this requires the route to receive the raw Buffer body, not
 * JSON-parsed — see the express.raw() middleware on the webhook route.
 */
function verifySignature(rawBody: Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false; // length mismatch etc. - treat as invalid, not a crash
  }
}

export async function razorpayWebhookHandler(req: Request, res: Response) {
  const signature = req.headers["x-razorpay-signature"] as string | undefined;
  const rawBody = req.body as Buffer; // set by express.raw() on this route only

  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    logger.warn("Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET is not configured");
    return res.status(503).json({ error: "Webhook receiving is not configured on this server" });
  }

  const signatureValid = verifySignature(rawBody, signature, env.RAZORPAY_WEBHOOK_SECRET);

  let payload: any;
  try {
    payload = JSON.parse(rawBody.toString("utf-8"));
  } catch {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }

  if (!signatureValid) {
    // Still store it (for audit purposes) but reject it and never process it.
    await prisma.webhookEvent.create({
      data: {
        source: "razorpay",
        eventType: payload?.event ?? "unknown",
        payload,
        signatureValid: false,
        processed: false,
      },
    });
    return res.status(400).json({ error: "Invalid signature" });
  }

  // Idempotency: Razorpay may redeliver the same event. Use their event ID
  // if present to avoid double-processing.
  const eventId: string | undefined = payload?.id ?? payload?.payload?.payment?.entity?.id;
  if (eventId) {
    const existing = await prisma.webhookEvent.findFirst({
      where: { eventType: payload.event, payload: { path: ["id"], equals: eventId } },
    });
    if (existing) {
      return res.status(200).json({ message: "Already processed" });
    }
  }

  const webhookEvent = await prisma.webhookEvent.create({
    data: {
      source: "razorpay",
      eventType: payload?.event ?? "unknown",
      payload,
      signatureValid: true,
      processed: false,
    },
  });

  try {
    await webhookQueue.add("razorpay-webhook", { webhookEventId: webhookEvent.id });
  } catch (err) {
    logger.error("Failed to enqueue webhook for processing", {
      webhookEventId: webhookEvent.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  res.status(200).json({ message: "Received" });
}

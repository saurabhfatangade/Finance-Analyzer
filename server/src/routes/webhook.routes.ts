import { Router, raw } from "express";
import { razorpayWebhookHandler } from "../webhooks/razorpay.webhook.js";

export const webhookRouter = Router();

// No authenticate() here - Razorpay calls this directly with its own
// signature scheme, not a user JWT. raw() is required so the signature can
// be verified against the exact bytes Razorpay sent, before JSON parsing.
webhookRouter.post("/razorpay", raw({ type: "application/json" }), razorpayWebhookHandler);

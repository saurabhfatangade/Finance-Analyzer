import { Router } from "express";
import { isClaudeConfigured, isRazorpayConfigured } from "../config/env.js";
import { redisConnection } from "../config/redis.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    services: {
      claude: isClaudeConfigured ? "configured" : "not_configured (using AI-off mode)",
      razorpay: isRazorpayConfigured ? "configured" : "not_configured (using synthetic data)",
      redis: redisConnection.status, // "connecting" | "ready" | "close" | ...
    },
  });
});

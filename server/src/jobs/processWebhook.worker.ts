import { Worker, type Job } from "bullmq";
import { redisConnection } from "../config/redis.js";
import { prisma } from "../config/prisma.js";
import { logger } from "../utils/logger.js";
import { mapWebhookEventToDomainRecords } from "../services/razorpayMappingService.js";

/**
 * Confirms receipt, then maps recognized event types (payment.*, refund.*,
 * payout.*) into this schema's domain records via razorpayMappingService.
 * Event types outside that set are acknowledged and logged, not silently
 * dropped - see mapWebhookEventToDomainRecords for the exact list.
 */
export const webhookWorker = new Worker(
  "webhook-processing",
  async (job: Job<{ webhookEventId: string }>) => {
    const event = await prisma.webhookEvent.findUnique({ where: { id: job.data.webhookEventId } });
    if (!event) {
      logger.warn("Webhook event not found during processing", { id: job.data.webhookEventId });
      return;
    }

    try {
      await mapWebhookEventToDomainRecords(event.eventType, event.payload);
    } catch (err) {
      // A mapping failure shouldn't leave the event stuck un-processed
      // forever, but it should be loud in the logs - this is exactly the
      // kind of thing that needs a human to look at the payload shape.
      logger.error("Failed to map webhook event to domain records", {
        id: event.id,
        eventType: event.eventType,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    await prisma.webhookEvent.update({ where: { id: event.id }, data: { processed: true } });
  },
  { connection: redisConnection, concurrency: 5 }
);

webhookWorker.on("failed", (job, err) => {
  logger.error("Webhook processing failed", { jobId: job?.id, error: err.message });
});

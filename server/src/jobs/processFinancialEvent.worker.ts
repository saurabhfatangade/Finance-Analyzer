import { Worker, type Job } from "bullmq";
import { redisConnection } from "../config/redis.js";
import { prisma } from "../config/prisma.js";
import { logger } from "../utils/logger.js";

interface FinancialEventJobData {
  eventId: string;
}

/**
 * Consumes events enqueued by financialEventService.createFinancialEvent().
 *
 * This is intentionally the whole pipeline for now — it just confirms the
 * event exists and marks the pass complete. Later phases attach real work
 * here without touching the ingestion path in financialEventService.ts:
 *
 *   Phase 6:  match against reconciliation rules
 *   Phase 8:  run anomaly detection rules, update RiskAssessment
 *   Phase 10: create a Decision when anomaly severity warrants one
 */
export const financialEventWorker = new Worker<FinancialEventJobData>(
  "financial-event-processing",
  async (job: Job<FinancialEventJobData>) => {
    const { eventId } = job.data;

    const event = await prisma.financialEvent.findUnique({ where: { id: eventId } });
    if (!event) {
      logger.warn("Financial event not found during processing", { eventId });
      return;
    }

    logger.info("Processed financial event", {
      eventId: event.id,
      type: event.type,
      status: event.status,
    });

    // Future phases will branch on event.type here to trigger
    // reconciliation matching, anomaly detection, and risk recalculation.
  },
  { connection: redisConnection, concurrency: 10 }
);

financialEventWorker.on("failed", (job, err) => {
  logger.error("Financial event job failed", {
    jobId: job?.id,
    error: err.message,
  });
});

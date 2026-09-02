import { Worker, type Job } from "bullmq";
import { redisConnection } from "../config/redis.js";
import { runAnomalyDetectionSweep, escalateAnomaliesToDecisions } from "../services/anomalyService.js";
import { riskCalculationQueue } from "./queues.js";
import { logger } from "../utils/logger.js";

export const anomalyDetectionWorker = new Worker(
  "anomaly-detection",
  async (_job: Job) => {
    logger.info("Anomaly detection sweep starting");
    const result = await runAnomalyDetectionSweep();
    logger.info("Anomaly detection sweep finished", result);

    // Risk scores depend on anomaly findings, so recalculate right after.
    await riskCalculationQueue.add("calculate", {});

    // Ask Claude to turn any new HIGH/CRITICAL anomaly into a reviewable
    // Decision. No-ops cleanly if ANTHROPIC_API_KEY isn't set.
    const escalation = await escalateAnomaliesToDecisions();
    if (escalation.escalated > 0) {
      logger.info("Escalated anomalies to decisions", escalation);
    }

    return { ...result, ...escalation };
  },
  { connection: redisConnection, concurrency: 1 }
);

anomalyDetectionWorker.on("failed", (job, err) => {
  logger.error("Anomaly detection sweep failed", { jobId: job?.id, error: err.message });
});

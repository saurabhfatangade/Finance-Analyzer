import { Worker, type Job } from "bullmq";
import { redisConnection } from "../config/redis.js";
import { computeAndPersistRiskAssessments } from "../services/riskService.js";
import { logger } from "../utils/logger.js";

export const riskCalculationWorker = new Worker(
  "risk-calculation",
  async (_job: Job) => {
    logger.info("Risk calculation starting");
    const summary = await computeAndPersistRiskAssessments();
    logger.info("Risk calculation finished", { overallScore: summary.overallScore });
    return summary;
  },
  { connection: redisConnection, concurrency: 1 }
);

riskCalculationWorker.on("failed", (job, err) => {
  logger.error("Risk calculation failed", { jobId: job?.id, error: err.message });
});

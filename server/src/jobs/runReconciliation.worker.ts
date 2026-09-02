import { Worker, type Job } from "bullmq";
import { redisConnection } from "../config/redis.js";
import { runReconciliationSweep } from "../services/reconciliationService.js";
import { logger } from "../utils/logger.js";

export const reconciliationWorker = new Worker(
  "reconciliation-sweep",
  async (_job: Job) => {
    logger.info("Reconciliation sweep starting");
    const result = await runReconciliationSweep();
    logger.info("Reconciliation sweep finished", result);
    return result;
  },
  { connection: redisConnection, concurrency: 1 } // never run two sweeps at once
);

reconciliationWorker.on("failed", (job, err) => {
  logger.error("Reconciliation sweep failed", { jobId: job?.id, error: err.message });
});

/**
 * Standalone background-worker process. Per product spec §44 ("Do not run
 * heavy financial processing inside synchronous HTTP requests"), this runs
 * as its own process, separate from the API server:
 *
 *   npm run worker
 *
 * Every *.worker.ts file is imported here so starting this one process
 * starts all registered workers.
 */
import "./processFinancialEvent.worker.js";
import "./runReconciliation.worker.js";
import "./detectAnomalies.worker.js";
import "./calculateRisk.worker.js";
import "./processWebhook.worker.js";
import { logger } from "../utils/logger.js";

logger.info("Background worker process started", {
  workers: [
    "financial-event-processing",
    "reconciliation-sweep",
    "anomaly-detection",
    "risk-calculation",
    "webhook-processing",
  ],
});

import { Queue } from "bullmq";
import { redisConnection } from "../config/redis.js";

// Per product spec §44. Queues are created here as each phase needs them,
// rather than all at once, so it's always clear which background
// processing is actually implemented vs. planned.

export const financialEventQueue = new Queue("financial-event-processing", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 1000 },
  },
});

export const reconciliationQueue = new Queue("reconciliation-sweep", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 1, // a sweep is idempotent and safe to just re-trigger manually on failure
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 50 },
  },
});

export const webhookQueue = new Queue("webhook-processing", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 1000 },
  },
});

export const anomalyDetectionQueue = new Queue("anomaly-detection", {
  connection: redisConnection,
  defaultJobOptions: { attempts: 1, removeOnComplete: { count: 50 }, removeOnFail: { count: 50 } },
});

export const riskCalculationQueue = new Queue("risk-calculation", {
  connection: redisConnection,
  defaultJobOptions: { attempts: 1, removeOnComplete: { count: 50 }, removeOnFail: { count: 50 } },
});

// Not queued by design:
// - Cash flow forecast is computed on-demand (Phase 7) - cheap enough to run inline.
// - AI chat (Phase 9) is synchronous/interactive by nature - the person is waiting for a reply.
// - Daily report generation (Phase 14) currently runs inline on POST /reports/generate.
//   It's bounded (30-day horizon queries, not full-table scans) so this is a reasonable
//   simplification for now, but a dedicated queue would be more correct at higher volume.

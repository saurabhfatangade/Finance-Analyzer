import { Redis } from "ioredis";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

// BullMQ requires maxRetriesPerRequest: null on the connection it's given.
// ioredis retries connections in the background and does NOT throw
// synchronously on startup the way an eagerly-connecting client would, so
// this is safe to construct even before Redis is confirmed reachable.
export const redisConnection = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

redisConnection.on("error", (err) => {
  logger.error("Redis connection error", { error: err.message });
});

redisConnection.on("connect", () => {
  logger.info("Connected to Redis");
});

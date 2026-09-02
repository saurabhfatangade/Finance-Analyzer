import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { apiRouter } from "./routes/index.js";
import { webhookRouter } from "./routes/webhook.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { logger } from "./utils/logger.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use(morgan(env.NODE_ENV === "development" ? "dev" : "combined"));

// IMPORTANT: mounted before express.json() so Razorpay's raw request body
// is available for HMAC signature verification. If this were nested under
// apiRouter (which sits behind the global JSON parser below), the body
// would already be parsed/consumed by the time it got here and signature
// verification would fail.
app.use("/api/webhooks", webhookRouter);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use("/api", apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(env.PORT, () => {
  logger.info(`AI Finance Controller API listening on port ${env.PORT}`, {
    env: env.NODE_ENV,
  });
});

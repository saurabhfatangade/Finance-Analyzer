import { Router } from "express";
import {
  listAnomaliesHandler,
  runAnomalyDetectionHandler,
  riskSummaryHandler,
} from "../controllers/risk.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const riskRouter = Router();
riskRouter.use(authenticate);
riskRouter.get("/summary", riskSummaryHandler);

export const anomalyRouter = Router();
anomalyRouter.use(authenticate);
anomalyRouter.get("/", listAnomaliesHandler);
anomalyRouter.post(
  "/run",
  authorize("ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST", "OPERATIONS"),
  runAnomalyDetectionHandler
);

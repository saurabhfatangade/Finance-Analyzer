import { Router } from "express";
import {
  dashboardHandler,
  listExceptionsHandler,
  resolveHandler,
  runSweepHandler,
} from "../controllers/reconciliation.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const reconciliationRouter = Router();

reconciliationRouter.use(authenticate);
reconciliationRouter.get("/dashboard", dashboardHandler);
reconciliationRouter.get("/exceptions", listExceptionsHandler);

const operational = authorize("ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST", "OPERATIONS");
reconciliationRouter.post("/exceptions/:id/resolve", operational, resolveHandler);
reconciliationRouter.post("/run", operational, runSweepHandler);

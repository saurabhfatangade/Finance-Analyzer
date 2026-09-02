import { Router } from "express";
import { listHandler, getHandler, updateStatusHandler } from "../controllers/payout.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const payoutRouter = Router();

payoutRouter.use(authenticate);
payoutRouter.get("/", listHandler);
payoutRouter.get("/:id", getHandler);
payoutRouter.patch(
  "/:id/status",
  authorize("ADMIN", "FINANCE_MANAGER", "OPERATIONS"),
  updateStatusHandler
);

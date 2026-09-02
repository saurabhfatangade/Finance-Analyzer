import { Router } from "express";
import { listHandler, getHandler, createHandler, actionHandler } from "../controllers/decision.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const decisionRouter = Router();
decisionRouter.use(authenticate);

decisionRouter.get("/", listHandler);
decisionRouter.get("/:id", getHandler);

// FINANCE_ANALYST can create/investigate decisions but not execute sensitive
// actions (approve/reject) — that RBAC split is enforced inside the service.
decisionRouter.post("/", authorize("ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST"), createHandler);
decisionRouter.post(
  "/:id/actions",
  authorize("ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST", "OPERATIONS"),
  actionHandler
);

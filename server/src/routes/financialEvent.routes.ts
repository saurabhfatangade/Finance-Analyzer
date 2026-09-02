import { Router } from "express";
import { createHandler, listHandler, getHandler } from "../controllers/financialEvent.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const financialEventRouter = Router();

financialEventRouter.use(authenticate);

// All authenticated roles can view the event stream (read-only for most;
// AUDITOR/VIEWER never get write access anywhere in this app).
financialEventRouter.get("/", listHandler);
financialEventRouter.get("/:id", getHandler);

// Manual/test event ingestion is an operational action, not something
// every role should be able to do.
financialEventRouter.post("/", authorize("ADMIN", "OPERATIONS", "FINANCE_ANALYST"), createHandler);

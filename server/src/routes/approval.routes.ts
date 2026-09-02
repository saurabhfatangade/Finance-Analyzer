import { Router } from "express";
import { listHandler, getHandler, decideHandler } from "../controllers/approval.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const approvalRouter = Router();
approvalRouter.use(authenticate);

approvalRouter.get("/", listHandler);
approvalRouter.get("/:id", getHandler);
approvalRouter.post("/:id/decide", authorize("ADMIN", "FINANCE_MANAGER"), decideHandler);

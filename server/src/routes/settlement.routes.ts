import { Router } from "express";
import {
  listHandler,
  getHandler,
  investigateHandler,
  markReviewedHandler,
} from "../controllers/settlement.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const settlementRouter = Router();

settlementRouter.use(authenticate);
settlementRouter.get("/", listHandler);
settlementRouter.get("/:id", getHandler);

const operational = authorize("ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST", "OPERATIONS");
settlementRouter.post("/:id/investigate", operational, investigateHandler);
settlementRouter.post("/:id/mark-reviewed", operational, markReviewedHandler);

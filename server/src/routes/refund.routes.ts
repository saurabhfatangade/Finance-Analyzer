import { Router } from "express";
import { listHandler, getHandler, summaryHandler } from "../controllers/refund.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const refundRouter = Router();

refundRouter.use(authenticate);
refundRouter.get("/summary", summaryHandler);
refundRouter.get("/", listHandler);
refundRouter.get("/:id", getHandler);

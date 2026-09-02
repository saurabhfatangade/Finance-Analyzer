import { Router } from "express";
import { listHandler, getHandler, summaryHandler } from "../controllers/dispute.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const disputeRouter = Router();

disputeRouter.use(authenticate);
disputeRouter.get("/summary", summaryHandler);
disputeRouter.get("/", listHandler);
disputeRouter.get("/:id", getHandler);

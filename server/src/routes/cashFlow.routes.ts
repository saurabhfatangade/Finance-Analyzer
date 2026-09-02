import { Router } from "express";
import { forecastHandler } from "../controllers/cashFlow.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const cashFlowRouter = Router();

cashFlowRouter.use(authenticate);
cashFlowRouter.get("/", forecastHandler);

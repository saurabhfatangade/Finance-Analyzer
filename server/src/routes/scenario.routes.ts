import { Router } from "express";
import { simulateHandler } from "../controllers/scenario.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const scenarioRouter = Router();
scenarioRouter.use(authenticate);
scenarioRouter.post("/simulate", simulateHandler);

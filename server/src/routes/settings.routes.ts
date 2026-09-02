import { Router } from "express";
import { getThresholdsHandler, updateThresholdsHandler } from "../controllers/settings.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const settingsRouter = Router();
settingsRouter.use(authenticate);

settingsRouter.get("/thresholds", getThresholdsHandler);
settingsRouter.put("/thresholds", authorize("ADMIN"), updateThresholdsHandler);

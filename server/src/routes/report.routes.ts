import { Router } from "express";
import { generateHandler, listHandler, getHandler, getPdfHandler } from "../controllers/report.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const reportRouter = Router();
reportRouter.use(authenticate);

reportRouter.get("/", listHandler);
reportRouter.get("/:id", getHandler);
reportRouter.get("/:id/pdf", getPdfHandler);
reportRouter.post("/generate", authorize("ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST"), generateHandler);

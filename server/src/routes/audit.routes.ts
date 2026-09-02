import { Router } from "express";
import { listHandler } from "../controllers/audit.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

export const auditRouter = Router();
auditRouter.use(authenticate);

// Every role can be audited, but only these roles can browse the log itself.
auditRouter.get("/", authorize("ADMIN", "FINANCE_MANAGER", "AUDITOR"), listHandler);

import { Router } from "express";
import { listHandler, getHandler } from "../controllers/invoice.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const invoiceRouter = Router();
invoiceRouter.use(authenticate);
invoiceRouter.get("/", listHandler);
invoiceRouter.get("/:id", getHandler);

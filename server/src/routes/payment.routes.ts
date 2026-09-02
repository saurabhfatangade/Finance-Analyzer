import { Router } from "express";
import { listHandler, getHandler } from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const paymentRouter = Router();

paymentRouter.use(authenticate);
paymentRouter.get("/", listHandler);
paymentRouter.get("/:id", getHandler);

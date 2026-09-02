import { Router } from "express";
import { chatHandler, listConversationsHandler, getConversationHandler } from "../controllers/ai.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const aiRouter = Router();
aiRouter.use(authenticate);

aiRouter.post("/chat", chatHandler);
aiRouter.get("/conversations", listConversationsHandler);
aiRouter.get("/conversations/:id", getConversationHandler);

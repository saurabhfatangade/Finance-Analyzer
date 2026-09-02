import type { Request, Response, NextFunction } from "express";
import { chatMessageSchema } from "../validators/ai.validators.js";
import * as aiChatService from "../services/aiChatService.js";
import { serializeBigInts } from "../utils/serialization.js";

export async function chatHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = chatMessageSchema.parse(req.body);
    const result = await aiChatService.sendChatMessage(req.user!, input.message, input.conversationId);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function listConversationsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const conversations = await aiChatService.listConversations(req.user!);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
}

export async function getConversationHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const conversation = await aiChatService.getConversation(req.user!, req.params.id);
    res.json(serializeBigInts({ conversation }));
  } catch (err) {
    next(err);
  }
}

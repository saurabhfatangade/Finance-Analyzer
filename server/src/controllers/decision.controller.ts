import type { Request, Response, NextFunction } from "express";
import {
  listDecisionsQuerySchema,
  createDecisionSchema,
  decisionActionSchema,
} from "../validators/decision.validators.js";
import * as decisionService from "../services/decisionService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listDecisionsQuerySchema.parse(req.query);
    const result = await decisionService.listDecisions(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const decision = await decisionService.getDecisionById(req.params.id);
    if (!decision) throw new AppError("Decision not found", 404);
    res.json(serializeBigInts({ decision }));
  } catch (err) {
    next(err);
  }
}

export async function createHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createDecisionSchema.parse(req.body);
    const decision = await decisionService.createDecision(input);
    res.status(201).json(serializeBigInts({ decision }));
  } catch (err) {
    next(err);
  }
}

export async function actionHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = decisionActionSchema.parse(req.body);
    const decision = await decisionService.performDecisionAction(req.params.id, req.user!, input);
    res.json(serializeBigInts({ decision }));
  } catch (err) {
    next(err);
  }
}

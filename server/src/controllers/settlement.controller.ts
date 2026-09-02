import type { Request, Response, NextFunction } from "express";
import {
  listSettlementsQuerySchema,
  settlementNoteSchema,
} from "../validators/settlement.validators.js";
import * as settlementService from "../services/settlementService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listSettlementsQuerySchema.parse(req.query);
    const result = await settlementService.listSettlements(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const settlement = await settlementService.getSettlementById(req.params.id);
    if (!settlement) throw new AppError("Settlement not found", 404);
    res.json(serializeBigInts({ settlement }));
  } catch (err) {
    next(err);
  }
}

export async function investigateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = settlementNoteSchema.parse(req.body);
    const result = await settlementService.investigateSettlement(req.params.id, req.user!, input);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function markReviewedHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = settlementNoteSchema.parse(req.body);
    const result = await settlementService.markSettlementReviewed(req.params.id, req.user!, input);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

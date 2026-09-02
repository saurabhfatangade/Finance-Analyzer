import type { Request, Response, NextFunction } from "express";
import {
  createFinancialEventSchema,
  listFinancialEventsQuerySchema,
} from "../validators/financialEvent.validators.js";
import * as financialEventService from "../services/financialEventService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function createHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createFinancialEventSchema.parse(req.body);
    const event = await financialEventService.createFinancialEvent(input);
    res.status(201).json(serializeBigInts({ event }));
  } catch (err) {
    next(err);
  }
}

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listFinancialEventsQuerySchema.parse(req.query);
    const result = await financialEventService.listFinancialEvents(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const event = await financialEventService.getFinancialEventById(req.params.id);
    if (!event) {
      throw new AppError("Financial event not found", 404);
    }
    res.json(serializeBigInts({ event }));
  } catch (err) {
    next(err);
  }
}

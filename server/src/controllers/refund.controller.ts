import type { Request, Response, NextFunction } from "express";
import { listRefundsQuerySchema } from "../validators/refund.validators.js";
import * as refundService from "../services/refundService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listRefundsQuerySchema.parse(req.query);
    const result = await refundService.listRefunds(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const refund = await refundService.getRefundById(req.params.id);
    if (!refund) throw new AppError("Refund not found", 404);
    res.json(serializeBigInts({ refund }));
  } catch (err) {
    next(err);
  }
}

export async function summaryHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const summary = await refundService.getRefundSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

import type { Request, Response, NextFunction } from "express";
import { listPayoutsQuerySchema, updatePayoutStatusSchema } from "../validators/payout.validators.js";
import * as payoutService from "../services/payoutService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listPayoutsQuerySchema.parse(req.query);
    const result = await payoutService.listPayouts(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const payout = await payoutService.getPayoutById(req.params.id);
    if (!payout) throw new AppError("Payout not found", 404);
    res.json(serializeBigInts({ payout }));
  } catch (err) {
    next(err);
  }
}

export async function updateStatusHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updatePayoutStatusSchema.parse(req.body);
    const payout = await payoutService.updatePayoutStatus(req.params.id, req.user!, input);
    res.json(serializeBigInts({ payout }));
  } catch (err) {
    next(err);
  }
}

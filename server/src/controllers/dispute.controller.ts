import type { Request, Response, NextFunction } from "express";
import { listDisputesQuerySchema } from "../validators/dispute.validators.js";
import * as disputeService from "../services/disputeService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listDisputesQuerySchema.parse(req.query);
    const result = await disputeService.listDisputes(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const dispute = await disputeService.getDisputeById(req.params.id);
    if (!dispute) throw new AppError("Dispute not found", 404);
    res.json(serializeBigInts({ dispute }));
  } catch (err) {
    next(err);
  }
}

export async function summaryHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const summary = await disputeService.getDisputeSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

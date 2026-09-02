import type { Request, Response, NextFunction } from "express";
import { listPaymentsQuerySchema } from "../validators/payment.validators.js";
import * as paymentService from "../services/paymentService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listPaymentsQuerySchema.parse(req.query);
    const result = await paymentService.listPayments(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const payment = await paymentService.getPaymentById(req.params.id);
    if (!payment) throw new AppError("Payment not found", 404);
    res.json(serializeBigInts({ payment }));
  } catch (err) {
    next(err);
  }
}

import type { Request, Response, NextFunction } from "express";
import { listInvoicesQuerySchema } from "../validators/invoice.validators.js";
import * as invoiceService from "../services/invoiceService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listInvoicesQuerySchema.parse(req.query);
    const result = await invoiceService.listInvoices(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await invoiceService.getInvoiceById(req.params.id);
    if (!invoice) throw new AppError("Invoice not found", 404);
    res.json(serializeBigInts({ invoice }));
  } catch (err) {
    next(err);
  }
}

import type { Request, Response, NextFunction } from "express";
import { listVendorsQuerySchema } from "../validators/vendor.validators.js";
import * as vendorService from "../services/vendorService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listVendorsQuerySchema.parse(req.query);
    const result = await vendorService.listVendors(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const vendor = await vendorService.getVendorById(req.params.id);
    if (!vendor) throw new AppError("Vendor not found", 404);
    res.json(serializeBigInts({ vendor }));
  } catch (err) {
    next(err);
  }
}

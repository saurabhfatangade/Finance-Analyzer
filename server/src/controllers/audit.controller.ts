import type { Request, Response, NextFunction } from "express";
import { listAuditLogsQuerySchema } from "../validators/audit.validators.js";
import * as auditService from "../services/auditService.js";
import { serializeBigInts } from "../utils/serialization.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listAuditLogsQuerySchema.parse(req.query);
    const result = await auditService.listAuditLogs(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

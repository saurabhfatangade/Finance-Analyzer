import type { Request, Response, NextFunction } from "express";
import { listApprovalsQuerySchema, approvalDecisionSchema } from "../validators/approval.validators.js";
import * as approvalService from "../services/approvalService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listApprovalsQuerySchema.parse(req.query);
    const result = await approvalService.listApprovals(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const approval = await approvalService.getApprovalById(req.params.id);
    if (!approval) throw new AppError("Approval not found", 404);
    res.json(serializeBigInts({ approval }));
  } catch (err) {
    next(err);
  }
}

export async function decideHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = approvalDecisionSchema.parse(req.body);
    const approval = await approvalService.decideApproval(req.params.id, req.user!, input);
    res.json(serializeBigInts({ approval }));
  } catch (err) {
    next(err);
  }
}

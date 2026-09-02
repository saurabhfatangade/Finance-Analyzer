import type { Request, Response, NextFunction } from "express";
import { listExceptionsQuerySchema, resolveExceptionSchema } from "../validators/reconciliation.validators.js";
import * as reconciliationService from "../services/reconciliationService.js";
import { reconciliationQueue } from "../jobs/queues.js";
import { serializeBigInts } from "../utils/serialization.js";

export async function dashboardHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const dashboard = await reconciliationService.getReconciliationDashboard();
    res.json(serializeBigInts(dashboard));
  } catch (err) {
    next(err);
  }
}

export async function listExceptionsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listExceptionsQuerySchema.parse(req.query);
    const result = await reconciliationService.listExceptions(query);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function resolveHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = resolveExceptionSchema.parse(req.body);
    const updated = await reconciliationService.resolveException(req.params.id, req.user!, input.comment);
    res.json(serializeBigInts({ exception: updated }));
  } catch (err) {
    next(err);
  }
}

/**
 * Enqueues a sweep and returns immediately (202) - the sweep itself runs in
 * the background worker process per product spec §44, not inline here.
 */
export async function runSweepHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const job = await reconciliationQueue.add("sweep", {});
    res.status(202).json({ message: "Reconciliation sweep queued", jobId: job.id });
  } catch (err) {
    next(err);
  }
}

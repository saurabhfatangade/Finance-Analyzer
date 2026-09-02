import type { Request, Response, NextFunction } from "express";
import * as anomalyService from "../services/anomalyService.js";
import * as riskService from "../services/riskService.js";
import { anomalyDetectionQueue } from "../jobs/queues.js";
import { serializeBigInts } from "../utils/serialization.js";

export async function listAnomaliesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Number(req.query.page ?? 1);
    const pageSize = Math.min(Number(req.query.pageSize ?? 25), 100);
    const result = await anomalyService.listAnomalies({
      status: req.query.status as string | undefined,
      type: req.query.type as string | undefined,
      severity: req.query.severity as string | undefined,
      page,
      pageSize,
    });
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function runAnomalyDetectionHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const job = await anomalyDetectionQueue.add("detect", {});
    res.status(202).json({ message: "Anomaly detection queued", jobId: job.id });
  } catch (err) {
    next(err);
  }
}

export async function riskSummaryHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const summary = await riskService.getRiskSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

import type { Request, Response, NextFunction } from "express";
import * as cashFlowService from "../services/cashFlowService.js";

export async function forecastHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const forecast = await cashFlowService.getCashFlowForecast();
    res.json(forecast);
  } catch (err) {
    next(err);
  }
}

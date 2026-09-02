import type { Request, Response, NextFunction } from "express";
import { simulateScenarioSchema } from "../validators/scenario.validators.js";
import { simulateScenario } from "../services/scenarioService.js";

export async function simulateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = simulateScenarioSchema.parse(req.body);
    const result = await simulateScenario(input);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

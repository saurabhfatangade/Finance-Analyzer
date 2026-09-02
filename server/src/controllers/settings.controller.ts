import type { Request, Response, NextFunction } from "express";
import { updateThresholdSchema } from "../validators/settings.validators.js";
import * as settingsService from "../services/settingsService.js";
import { rupeesToPaise } from "../financial-engine/normalize.js";

export async function getThresholdsHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const summary = await settingsService.getThresholdSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

export async function updateThresholdsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateThresholdSchema.parse(req.body);
    const actorId = req.user!.id;

    if (input.minLiquidityThresholdRupees !== undefined) {
      await settingsService.setMinLiquidityThresholdPaise(
        rupeesToPaise(input.minLiquidityThresholdRupees),
        actorId
      );
    }
    if (input.payoutApprovalThresholdRupees !== undefined) {
      await settingsService.setPayoutApprovalThresholdPaise(
        rupeesToPaise(input.payoutApprovalThresholdRupees),
        actorId
      );
    }

    const summary = await settingsService.getThresholdSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

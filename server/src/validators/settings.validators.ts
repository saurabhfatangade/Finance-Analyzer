import { z } from "zod";

export const updateThresholdSchema = z.object({
  minLiquidityThresholdRupees: z.number().nonnegative().optional(),
  payoutApprovalThresholdRupees: z.number().nonnegative().optional(),
});

export type UpdateThresholdInput = z.infer<typeof updateThresholdSchema>;

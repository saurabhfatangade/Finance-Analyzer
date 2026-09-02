import { z } from "zod";

export const simulateScenarioSchema = z.object({
  additionalPayoutRupees: z.number().default(0),
  refundIncreasePct: z.number().default(0), // e.g. 20 means +20% of current pending refunds
  settlementDelayDays: z.number().int().default(0),
  additionalVendorPaymentsRupees: z.number().default(0),
  inflowChangePct: z.number().default(0), // positive or negative, applied to expected receivables+settlements
});

export type SimulateScenarioInput = z.infer<typeof simulateScenarioSchema>;

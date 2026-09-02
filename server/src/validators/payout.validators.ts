import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const PAYOUT_STATUSES = [
  "SCHEDULED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "ON_HOLD",
] as const;

export const listPayoutsQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  status: z.enum(PAYOUT_STATUSES).optional(),
  search: z.string().optional(),
});

export type ListPayoutsQuery = z.infer<typeof listPayoutsQuerySchema>;

export const updatePayoutStatusSchema = z.object({
  status: z.enum(PAYOUT_STATUSES),
  comment: z.string().max(2000).optional(),
});

export type UpdatePayoutStatusInput = z.infer<typeof updatePayoutStatusSchema>;

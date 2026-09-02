import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const DISPUTE_STATUSES = ["OPEN", "UNDER_REVIEW", "WON", "LOST", "CLOSED"] as const;
export const DISPUTE_REASONS = [
  "FRAUDULENT",
  "DUPLICATE",
  "PRODUCT_NOT_RECEIVED",
  "SUBSCRIPTION_CANCELLED",
  "OTHER",
] as const;

export const listDisputesQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  status: z.enum(DISPUTE_STATUSES).optional(),
  reason: z.enum(DISPUTE_REASONS).optional(),
  merchantId: z.string().optional(),
  search: z.string().optional(),
});

export type ListDisputesQuery = z.infer<typeof listDisputesQuerySchema>;

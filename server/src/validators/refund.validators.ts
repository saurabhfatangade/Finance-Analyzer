import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const REFUND_STATUSES = ["PENDING", "PROCESSED", "FAILED"] as const;

export const listRefundsQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  status: z.enum(REFUND_STATUSES).optional(),
  merchantId: z.string().optional(),
  search: z.string().optional(),
});

export type ListRefundsQuery = z.infer<typeof listRefundsQuerySchema>;

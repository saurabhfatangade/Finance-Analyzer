import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const RECONCILIATION_TYPES = [
  "MATCHED",
  "TIMING_MISMATCH",
  "AMOUNT_MISMATCH",
  "MISSING_SETTLEMENT",
  "DUPLICATE",
  "REQUIRES_REVIEW",
] as const;

export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export const listExceptionsQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  type: z.enum(RECONCILIATION_TYPES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  status: z.enum(["OPEN", "RESOLVED"]).optional(),
  merchantId: z.string().optional(),
});

export type ListExceptionsQuery = z.infer<typeof listExceptionsQuerySchema>;

export const resolveExceptionSchema = z.object({
  comment: z.string().max(2000).optional(),
});

export type ResolveExceptionInput = z.infer<typeof resolveExceptionSchema>;

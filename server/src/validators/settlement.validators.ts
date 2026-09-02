import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const SETTLEMENT_STATUSES = ["PENDING", "COMPLETED", "DELAYED", "MISMATCHED"] as const;

export const listSettlementsQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  status: z.enum(SETTLEMENT_STATUSES).optional(),
  merchantId: z.string().optional(),
  search: z.string().optional(),
});

export type ListSettlementsQuery = z.infer<typeof listSettlementsQuerySchema>;

export const settlementNoteSchema = z.object({
  comment: z.string().max(2000).optional(),
});

export type SettlementNoteInput = z.infer<typeof settlementNoteSchema>;

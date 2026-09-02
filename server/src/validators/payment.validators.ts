import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const PAYMENT_STATUSES = [
  "CREATED",
  "AUTHORIZED",
  "CAPTURED",
  "FAILED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
] as const;
export const PAYMENT_METHODS = ["CARD", "UPI", "NETBANKING", "WALLET", "EMI"] as const;

export const listPaymentsQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  status: z.enum(PAYMENT_STATUSES).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  merchantId: z.string().optional(),
  search: z.string().optional(),
  minAmountRupees: z.coerce.number().nonnegative().optional(),
  maxAmountRupees: z.coerce.number().nonnegative().optional(),
});

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

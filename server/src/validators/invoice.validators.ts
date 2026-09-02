import { z } from "zod";
import { paginationSchema } from "./common.js";

export const INVOICE_STATUSES = ["PENDING", "APPROVED", "PAID", "OVERDUE", "DISPUTED"] as const;

export const listInvoicesQuerySchema = paginationSchema.extend({
  status: z.enum(INVOICE_STATUSES).optional(),
  vendorId: z.string().optional(),
  search: z.string().optional(),
  duplicatesOnly: z.coerce.boolean().optional(),
});

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;

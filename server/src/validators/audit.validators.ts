import { z } from "zod";
import { paginationSchema, dateRangeSchema } from "./common.js";

export const listAuditLogsQuerySchema = paginationSchema.merge(dateRangeSchema).extend({
  userId: z.string().optional(),
  entity: z.string().optional(),
  action: z.string().optional(),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

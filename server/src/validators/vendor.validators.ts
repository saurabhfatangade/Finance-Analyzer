import { z } from "zod";
import { paginationSchema } from "./common.js";

export const listVendorsQuerySchema = paginationSchema.extend({
  search: z.string().optional(),
});

export type ListVendorsQuery = z.infer<typeof listVendorsQuerySchema>;

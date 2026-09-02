import { z } from "zod";

export const FINANCIAL_EVENT_TYPES = [
  "PAYMENT",
  "SETTLEMENT",
  "REFUND",
  "DISPUTE",
  "PAYOUT",
  "INVOICE",
  "VENDOR_PAYMENT",
  "BANK_TRANSACTION",
] as const;

export const createFinancialEventSchema = z.object({
  source: z.string().min(1).default("manual"),
  type: z.enum(FINANCIAL_EVENT_TYPES),
  entityId: z.string().min(1, "entityId is required"),
  merchantId: z.string().optional(),
  amountRupees: z.number().positive("amountRupees must be greater than 0"),
  currency: z.string().length(3).default("INR"),
  status: z.string().min(1),
  occurredAt: z.coerce.date(),
  metadata: z.record(z.any()).optional(),
});

export type CreateFinancialEventInput = z.infer<typeof createFinancialEventSchema>;

export const listFinancialEventsQuerySchema = z.object({
  type: z.enum(FINANCIAL_EVENT_TYPES).optional(),
  merchantId: z.string().optional(),
  status: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type ListFinancialEventsQuery = z.infer<typeof listFinancialEventsQuerySchema>;

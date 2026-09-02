import { z } from "zod";
import { paginationSchema } from "./common.js";

export const DECISION_STATUSES = ["NEW", "UNDER_REVIEW", "APPROVED", "REJECTED", "EXECUTED", "CLOSED"] as const;
export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const DECISION_ACTIONS = [
  "APPROVE",
  "REJECT",
  "ESCALATE",
  "REQUEST_INFO",
  "MARK_REVIEWED",
  "INVESTIGATE",
] as const;

export const listDecisionsQuerySchema = paginationSchema.extend({
  status: z.enum(DECISION_STATUSES).optional(),
  risk: z.enum(SEVERITIES).optional(),
});

export type ListDecisionsQuery = z.infer<typeof listDecisionsQuerySchema>;

/**
 * Matches the Claude structured response schema from product spec §34.
 * Used both when the AI proposes a decision and for manual creation.
 */
export const createDecisionSchema = z.object({
  title: z.string().min(1),
  problem: z.string().min(1),
  amountRupees: z.number().nonnegative(),
  risk: z.enum(SEVERITIES),
  confidence: z.number().int().min(0).max(100),
  evidence: z.array(z.string()).min(1),
  recommendation: z.string().min(1),
  assumptions: z.array(z.string()).optional(),
  requiresApproval: z.boolean().default(true),
  anomalyId: z.string().optional(),
});

export type CreateDecisionInput = z.infer<typeof createDecisionSchema>;

export const decisionActionSchema = z.object({
  action: z.enum(DECISION_ACTIONS),
  comment: z.string().max(2000).optional(),
});

export type DecisionActionInput = z.infer<typeof decisionActionSchema>;

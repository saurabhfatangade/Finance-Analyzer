import { z } from "zod";
import { paginationSchema } from "./common.js";

export const APPROVAL_STATUSES = ["PENDING", "APPROVED", "REJECTED", "INFO_REQUESTED"] as const;

export const listApprovalsQuerySchema = paginationSchema.extend({
  status: z.enum(APPROVAL_STATUSES).optional(),
});

export type ListApprovalsQuery = z.infer<typeof listApprovalsQuerySchema>;

export const approvalDecisionSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT", "REQUEST_INFO"]),
    comment: z.string().max(2000).optional(),
  })
  .refine((data) => data.action !== "REJECT" || Boolean(data.comment?.trim()), {
    message: "A comment is required when rejecting.",
    path: ["comment"],
  });

export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

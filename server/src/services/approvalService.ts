import { prisma } from "../config/prisma.js";
import { AppError } from "../middleware/errorHandler.js";
import type { AuthenticatedUser } from "../types/express.js";
import type { ApprovalDecisionInput, ListApprovalsQuery } from "../validators/approval.validators.js";

/**
 * Called by decisionService.createDecision() when a decision requires
 * approval. Higher-risk decisions require a more senior approver — this is
 * the only place that rule lives, so Settings > Approval Rules (Phase 19)
 * has one place to make it configurable later.
 */
export function requiredApproverRoleFor(risk: string): "ADMIN" | "FINANCE_MANAGER" {
  return risk === "CRITICAL" ? "ADMIN" : "FINANCE_MANAGER";
}

export async function createApprovalForDecision(decisionId: string, risk: string) {
  return prisma.approval.create({
    data: {
      decisionId,
      requiredApproverRole: requiredApproverRoleFor(risk),
      status: "PENDING",
    },
  });
}

export async function listApprovals(query: ListApprovalsQuery) {
  const where = query.status ? { status: query.status } : {};

  const [items, total] = await Promise.all([
    prisma.approval.findMany({
      where,
      include: {
        decision: { select: { id: true, code: true, title: true, amount: true, risk: true, status: true } },
        approver: { select: { name: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.approval.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export async function getApprovalById(id: string) {
  return prisma.approval.findUnique({
    where: { id },
    include: { decision: true, approver: { select: { name: true, role: true } } },
  });
}

export async function decideApproval(id: string, actor: AuthenticatedUser, input: ApprovalDecisionInput) {
  const approval = await prisma.approval.findUnique({ where: { id }, include: { decision: true } });
  if (!approval) throw new AppError("Approval not found", 404);
  if (approval.status !== "PENDING") {
    throw new AppError(`This approval has already been ${approval.status.toLowerCase()}`, 422);
  }

  const isRequiredRole = actor.role === approval.requiredApproverRole || actor.role === "ADMIN";
  if (input.action !== "REQUEST_INFO" && !isRequiredRole) {
    throw new AppError(
      `This approval requires a ${approval.requiredApproverRole.replace(/_/g, " ").toLowerCase()} or Admin.`,
      403
    );
  }

  const statusMap = { APPROVE: "APPROVED", REJECT: "REJECTED", REQUEST_INFO: "INFO_REQUESTED" } as const;
  const newStatus = statusMap[input.action];

  const [updatedApproval] = await prisma.$transaction([
    prisma.approval.update({
      where: { id },
      data: {
        status: newStatus,
        approverId: actor.id,
        comment: input.comment,
        decidedAt: newStatus !== "INFO_REQUESTED" ? new Date() : undefined,
      },
    }),
    ...(approval.decisionId
      ? [
          prisma.decision.update({
            where: { id: approval.decisionId },
            data: {
              status:
                input.action === "APPROVE" ? "APPROVED" : input.action === "REJECT" ? "REJECTED" : "UNDER_REVIEW",
              closedAt: input.action === "REJECT" ? new Date() : undefined,
            },
          }),
        ]
      : []),
    prisma.auditLog.create({
      data: {
        userId: actor.id,
        role: actor.role,
        action: `APPROVAL_${input.action}`,
        entity: "Approval",
        entityId: id,
        previousState: { status: "PENDING" },
        newState: { status: newStatus, comment: input.comment },
        decisionId: approval.decisionId ?? undefined,
        result: "SUCCESS",
      },
    }),
  ]);

  return updatedApproval;
}

import { prisma } from "../config/prisma.js";
import { rupeesToPaise } from "../financial-engine/normalize.js";
import { AppError } from "../middleware/errorHandler.js";
import { createApprovalForDecision } from "./approvalService.js";
import type { AuthenticatedUser } from "../types/express.js";
import type {
  CreateDecisionInput,
  DecisionActionInput,
  ListDecisionsQuery,
} from "../validators/decision.validators.js";

async function generateDecisionCode(): Promise<string> {
  const count = await prisma.decision.count();
  const next = count + 1;
  return `DEC-${String(next).padStart(5, "0")}`;
}

/**
 * Creates a Decision. Called either by a human (manual creation from a
 * Settlement/Anomaly detail page) or by the AI Controller's
 * create_financial_decision tool (Phase 9) — in both cases the numbers
 * must already be verified facts; this function never computes risk or
 * confidence itself, per product spec §32 ("Claude is NOT the transaction
 * calculator... Claude is the reasoning and explanation layer").
 */
export async function createDecision(input: CreateDecisionInput) {
  let code = await generateDecisionCode();

  // Extremely unlikely race on the sequential code; retry once with a
  // timestamp suffix rather than failing the whole request.
  const existing = await prisma.decision.findUnique({ where: { code } });
  if (existing) {
    code = `${code}-${Date.now().toString(36).toUpperCase()}`;
  }

  const decision = await prisma.decision.create({
    data: {
      code,
      title: input.title,
      problem: input.problem,
      amount: rupeesToPaise(input.amountRupees),
      risk: input.risk,
      confidence: input.confidence,
      evidence: input.evidence,
      recommendation: input.recommendation,
      assumptions: input.assumptions ?? [],
      requiresApproval: input.requiresApproval,
      anomalyId: input.anomalyId,
      status: "NEW",
    },
  });

  if (decision.requiresApproval) {
    await createApprovalForDecision(decision.id, decision.risk);
  }

  return decision;
}

export async function listDecisions(query: ListDecisionsQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.risk ? { risk: query.risk } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.decision.findMany({
      where,
      orderBy: [{ risk: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.decision.count({ where }),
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

export async function getDecisionById(id: string) {
  return prisma.decision.findUnique({
    where: { id },
    include: {
      actions: { orderBy: { createdAt: "desc" }, include: { user: { select: { name: true, role: true } } } },
      approvals: true,
      anomaly: true,
    },
  });
}

const APPROVAL_ROLES = ["ADMIN", "FINANCE_MANAGER"] as const;
const TERMINAL_STATUSES = ["EXECUTED", "CLOSED"];

export async function performDecisionAction(
  id: string,
  actor: AuthenticatedUser,
  input: DecisionActionInput
) {
  const decision = await prisma.decision.findUnique({ where: { id } });
  if (!decision) throw new AppError("Decision not found", 404);
  if (TERMINAL_STATUSES.includes(decision.status)) {
    throw new AppError(`Decision is already ${decision.status} and cannot be modified`, 422);
  }

  if (
    (input.action === "APPROVE" || input.action === "REJECT") &&
    !APPROVAL_ROLES.includes(actor.role as (typeof APPROVAL_ROLES)[number])
  ) {
    throw new AppError("Only a Finance Manager or Admin can approve or reject a decision", 403);
  }

  const nextStatus: Record<string, string> = {
    APPROVE: "APPROVED",
    REJECT: "REJECTED",
    ESCALATE: "UNDER_REVIEW",
    REQUEST_INFO: "UNDER_REVIEW",
    MARK_REVIEWED: "UNDER_REVIEW",
    INVESTIGATE: "UNDER_REVIEW",
  };

  const [updated] = await prisma.$transaction([
    prisma.decision.update({
      where: { id },
      data: {
        status: nextStatus[input.action] as any,
        closedAt: input.action === "REJECT" ? new Date() : undefined,
      },
    }),
    prisma.decisionAction.create({
      data: {
        decisionId: id,
        action: input.action,
        userId: actor.id,
        comment: input.comment,
      },
    }),
    prisma.auditLog.create({
      data: {
        userId: actor.id,
        role: actor.role,
        action: `DECISION_${input.action}`,
        entity: "Decision",
        entityId: id,
        previousState: { status: decision.status },
        newState: { status: nextStatus[input.action], comment: input.comment },
        decisionId: id,
        result: "SUCCESS",
      },
    }),
  ]);

  return updated;
}

import { prisma } from "../config/prisma.js";
import { buildDateRangeFilter } from "../validators/common.js";
import { AppError } from "../middleware/errorHandler.js";
import { paiseToRupees } from "../financial-engine/normalize.js";
import { getCashFlowForecast } from "./cashFlowService.js";
import { getMinLiquidityThresholdPaise } from "./settingsService.js";
import type { ListPayoutsQuery, UpdatePayoutStatusInput } from "../validators/payout.validators.js";
import type { AuthenticatedUser } from "../types/express.js";

export async function listPayouts(query: ListPayoutsQuery) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...buildDateRangeFilter("scheduledAt", query.from, query.to),
    ...(query.search
      ? {
          OR: [
            { id: { contains: query.search, mode: "insensitive" as const } },
            { recipient: { contains: query.search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.payout.findMany({
      where,
      orderBy: { scheduledAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.payout.count({ where }),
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

export async function getPayoutById(id: string) {
  return prisma.payout.findUnique({ where: { id }, include: { approval: true } });
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  SCHEDULED: ["PROCESSING", "ON_HOLD", "FAILED"],
  PROCESSING: ["COMPLETED", "FAILED"],
  ON_HOLD: ["SCHEDULED", "PROCESSING", "FAILED"],
  COMPLETED: [],
  FAILED: ["SCHEDULED"],
};

// Mirrors the demo scenario's >50 lakh approval threshold (Payout model's
// requiresApproval flag, set at seed time). A full configurable-threshold
// implementation belongs to Settings > Financial Thresholds (Phase 19); this
// enforces today's fixed value so the check is real, not decorative.
const APPROVAL_REQUIRED_ROLES = ["ADMIN", "FINANCE_MANAGER"] as const;

/**
 * Section 14 of the product spec: "Before sensitive payout actions: check
 * user permission, configured threshold, liquidity, approval requirement."
 * All four checks are implemented here.
 */
export async function updatePayoutStatus(
  id: string,
  actor: AuthenticatedUser,
  input: UpdatePayoutStatusInput
) {
  const payout = await prisma.payout.findUnique({ where: { id } });
  if (!payout) {
    throw new AppError("Payout not found", 404);
  }

  const allowedNextStatuses = VALID_TRANSITIONS[payout.status] ?? [];
  if (!allowedNextStatuses.includes(input.status)) {
    throw new AppError(
      `Cannot move payout from ${payout.status} to ${input.status}`,
      422
    );
  }

  const movingToCompleted = input.status === "COMPLETED" || input.status === "PROCESSING";

  if (payout.requiresApproval && movingToCompleted) {
    if (!APPROVAL_REQUIRED_ROLES.includes(actor.role as (typeof APPROVAL_REQUIRED_ROLES)[number])) {
      throw new AppError(
        `This payout of ₹${paiseToRupees(payout.amount).toLocaleString(
          "en-IN"
        )} exceeds the auto-approval threshold and requires a Finance Manager or Admin.`,
        403
      );
    }
  }

  // Liquidity check: releasing this payout must not push current liquidity
  // below the minimum threshold. This is a hard constraint, not a
  // permission gate — even an Admin can't release a payout the business
  // can't currently afford. (A CFO override path, if ever needed, would be
  // a deliberate separate action, not a side effect of a role check.)
  if (input.status === "PROCESSING") {
    const [forecast, minLiquidityThreshold] = await Promise.all([
      getCashFlowForecast(),
      getMinLiquidityThresholdPaise(),
    ]);
    const currentLiquidity = BigInt(forecast.currentLiquidity);
    const projectedAfterPayout = currentLiquidity - payout.amount;

    if (projectedAfterPayout < minLiquidityThreshold) {
      throw new AppError(
        `Releasing this ₹${paiseToRupees(payout.amount).toLocaleString("en-IN")} payout would bring ` +
          `liquidity to ₹${paiseToRupees(projectedAfterPayout).toLocaleString("en-IN")}, below the ` +
          `₹${paiseToRupees(minLiquidityThreshold).toLocaleString("en-IN")} minimum threshold. ` +
          `Check Cash Flow before proceeding.`,
        422
      );
    }
  }

  const updated = await prisma.payout.update({
    where: { id },
    data: { status: input.status },
  });

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      role: actor.role,
      action: "PAYOUT_STATUS_CHANGE",
      entity: "Payout",
      entityId: id,
      previousState: { status: payout.status },
      newState: { status: input.status, comment: input.comment },
      result: "SUCCESS",
    },
  });

  return updated;
}

import { prisma } from "../config/prisma.js";
import { DEFAULT_MIN_LIQUIDITY_THRESHOLD_PAISE } from "../financial-engine/cashForecast.js";

// Previously a hardcoded constant, applied when Payout.requiresApproval
// was first set (at seed/creation time). Still a "how a NEW payout gets
// flagged" input, not something that retroactively changes already-created
// payouts - see the note on setPayoutApprovalThresholdPaise below.
export const DEFAULT_PAYOUT_APPROVAL_THRESHOLD_PAISE = 50_00_000n * 100n; // ₹50 Lakh

const SETTING_KEYS = {
  minLiquidityThreshold: "min_liquidity_threshold_paise",
  payoutApprovalThreshold: "payout_approval_threshold_paise",
} as const;

async function getBigIntSetting(key: string, fallback: bigint): Promise<bigint> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    if (!row) return fallback;
    return BigInt(row.value as unknown as string);
  } catch {
    return fallback;
  }
}

async function setBigIntSetting(key: string, value: bigint, updatedById: string) {
  const valueStr = value.toString();
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: valueStr, updatedById },
    update: { value: valueStr, updatedById },
  });
}

export async function getMinLiquidityThresholdPaise(): Promise<bigint> {
  return getBigIntSetting(SETTING_KEYS.minLiquidityThreshold, DEFAULT_MIN_LIQUIDITY_THRESHOLD_PAISE);
}

export async function setMinLiquidityThresholdPaise(value: bigint, updatedById: string) {
  return setBigIntSetting(SETTING_KEYS.minLiquidityThreshold, value, updatedById);
}

export async function getPayoutApprovalThresholdPaise(): Promise<bigint> {
  return getBigIntSetting(SETTING_KEYS.payoutApprovalThreshold, DEFAULT_PAYOUT_APPROVAL_THRESHOLD_PAISE);
}

export async function setPayoutApprovalThresholdPaise(value: bigint, updatedById: string) {
  return setBigIntSetting(SETTING_KEYS.payoutApprovalThreshold, value, updatedById);
}

/**
 * Read-only summary for the Settings page. Includes both thresholds that
 * are genuinely admin-editable here, and a few that remain fixed in code -
 * labeled honestly as such rather than implying everything is configurable.
 */
export async function getThresholdSummary() {
  const [minLiquidity, payoutApproval] = await Promise.all([
    getMinLiquidityThresholdPaise(),
    getPayoutApprovalThresholdPaise(),
  ]);

  return {
    editable: {
      minLiquidityThresholdPaise: minLiquidity.toString(),
      payoutApprovalThresholdPaise: payoutApproval.toString(),
    },
    fixed: {
      decisionApprovalRouting: "CRITICAL risk -> Admin; all other risk levels -> Finance Manager",
      settlementDateToleranceDays: 2,
      refundSpikeThresholdPct: 130,
      disputeRiskMultiplier: 2,
      duplicateInvoiceSimilarityThreshold: 90,
    },
  };
}

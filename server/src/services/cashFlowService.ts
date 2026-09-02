import { prisma } from "../config/prisma.js";
import { bucketCumulativeByDay, type DatedAmount } from "../financial-engine/cashForecast.js";
import { getMinLiquidityThresholdPaise } from "./settingsService.js";

const FORECAST_DAYS = 30;
const OPERATING_OUTFLOW_LOOKBACK_DAYS = 30;
const OPERATING_CATEGORIES = ["Bank charges", "Tax payment"];
const RECEIVABLE_SETTLEMENT_LAG_DAYS = 2;

async function getCurrentLiquidity(): Promise<bigint> {
  const [creditAgg, debitAgg] = await Promise.all([
    prisma.bankTransaction.aggregate({ _sum: { amount: true }, where: { direction: "CREDIT" } }),
    prisma.bankTransaction.aggregate({ _sum: { amount: true }, where: { direction: "DEBIT" } }),
  ]);
  // BigInt() normalizes safely whether the (possibly un-generated-client)
  // inferred type is number or bigint at compile time.
  return BigInt(creditAgg._sum.amount ?? 0) - BigInt(debitAgg._sum.amount ?? 0);
}

export async function getCashFlowForecast() {
  const now = new Date();
  const horizonEnd = new Date(now.getTime() + FORECAST_DAYS * 24 * 60 * 60 * 1000);

  const currentLiquidity = await getCurrentLiquidity();

  const [settlements, receivablePayments, payouts, vendorInvoices, pendingRefundsAgg, operatingDebits] =
    await Promise.all([
      prisma.settlement.findMany({
        where: { status: { in: ["PENDING", "DELAYED"] }, expectedDate: { lte: horizonEnd } },
        select: { expectedAmount: true, expectedDate: true },
      }),
      prisma.payment.findMany({
        where: { status: "CAPTURED", settledAt: null },
        select: { amount: true, createdAt: true },
      }),
      prisma.payout.findMany({
        where: { status: { in: ["SCHEDULED", "PROCESSING"] }, scheduledAt: { lte: horizonEnd } },
        select: { amount: true, scheduledAt: true },
      }),
      prisma.invoice.findMany({
        where: { status: { in: ["PENDING", "APPROVED", "OVERDUE"] }, dueDate: { lte: horizonEnd } },
        select: { amount: true, dueDate: true },
      }),
      prisma.refund.aggregate({ _sum: { amount: true }, where: { status: "PENDING" } }),
      prisma.bankTransaction.aggregate({
        _sum: { amount: true },
        where: {
          direction: "DEBIT",
          description: { in: OPERATING_CATEGORIES },
          occurredAt: { gte: new Date(now.getTime() - OPERATING_OUTFLOW_LOOKBACK_DAYS * 24 * 60 * 60 * 1000) },
        },
      }),
    ]);

  const settlementRecords: DatedAmount[] = settlements.map((s: { expectedAmount: bigint; expectedDate: Date }) => ({
    date: s.expectedDate,
    amount: s.expectedAmount,
  }));
  const receivableRecords: DatedAmount[] = receivablePayments.map((p: { amount: bigint; createdAt: Date }) => ({
    date: new Date(p.createdAt.getTime() + RECEIVABLE_SETTLEMENT_LAG_DAYS * 24 * 60 * 60 * 1000),
    amount: p.amount,
  }));
  const payoutRecords: DatedAmount[] = payouts.map((p: { amount: bigint; scheduledAt: Date }) => ({
    date: p.scheduledAt,
    amount: p.amount,
  }));
  const vendorRecords: DatedAmount[] = vendorInvoices.map((i: { amount: bigint; dueDate: Date }) => ({
    date: i.dueDate,
    amount: i.amount,
  }));

  const settlementsCum = bucketCumulativeByDay(settlementRecords, now, FORECAST_DAYS);
  const receivablesCum = bucketCumulativeByDay(receivableRecords, now, FORECAST_DAYS);
  const payoutsCum = bucketCumulativeByDay(payoutRecords, now, FORECAST_DAYS);
  const vendorCum = bucketCumulativeByDay(vendorRecords, now, FORECAST_DAYS);

  const pendingRefunds = pendingRefundsAgg._sum.amount ?? 0n; // due immediately, constant across all horizons
  const dailyOperatingOutflow = (operatingDebits._sum.amount ?? 0n) / BigInt(OPERATING_OUTFLOW_LOOKBACK_DAYS);

  const series: { day: number; date: string; projected: string }[] = [];
  let minProjected = currentLiquidity;
  let minProjectedDay = 0;

  for (let d = 1; d <= FORECAST_DAYS; d++) {
    const operatingOutflow = dailyOperatingOutflow * BigInt(d);
    const projected =
      currentLiquidity +
      settlementsCum[d] +
      receivablesCum[d] -
      pendingRefunds -
      payoutsCum[d] -
      vendorCum[d] -
      operatingOutflow;

    series.push({
      day: d,
      date: new Date(now.getTime() + d * 24 * 60 * 60 * 1000).toISOString(),
      projected: projected.toString(),
    });

    if (projected < minProjected) {
      minProjected = projected;
      minProjectedDay = d;
    }
  }

  const at = (day: number) => series[day - 1].projected;

  // "Actual" trailing series: reconstruct the last 30 days of running
  // balance from bank transaction history, ending at currentLiquidity.
  const last30dTxns = await prisma.bankTransaction.findMany({
    where: { occurredAt: { gte: new Date(now.getTime() - FORECAST_DAYS * 24 * 60 * 60 * 1000) } },
    select: { amount: true, direction: true, occurredAt: true },
  });

  const netByDay = new Array(FORECAST_DAYS).fill(0n) as bigint[]; // index 0 = 29 days ago ... index 29 = today
  for (const t of last30dTxns as { amount: bigint; direction: string; occurredAt: Date }[]) {
    const daysAgo = Math.floor((now.getTime() - t.occurredAt.getTime()) / (1000 * 60 * 60 * 24));
    const idx = FORECAST_DAYS - 1 - daysAgo;
    if (idx < 0 || idx >= FORECAST_DAYS) continue;
    netByDay[idx] += t.direction === "CREDIT" ? t.amount : -t.amount;
  }
  const totalNetLast30 = netByDay.reduce((sum, v) => sum + v, 0n);
  const baseline = currentLiquidity - totalNetLast30;

  const actualSeries: { day: number; date: string; actual: string }[] = [];
  let running = baseline;
  for (let i = 0; i < FORECAST_DAYS; i++) {
    running += netByDay[i];
    actualSeries.push({
      day: -(FORECAST_DAYS - 1 - i),
      date: new Date(now.getTime() - (FORECAST_DAYS - 1 - i) * 24 * 60 * 60 * 1000).toISOString(),
      actual: running.toString(),
    });
  }

  const minLiquidityThreshold = await getMinLiquidityThresholdPaise();

  return {
    asOf: now.toISOString(),
    currentLiquidity: currentLiquidity.toString(),
    forecast: { day1: at(1), day3: at(3), day7: at(7), day30: at(30) },
    minimumProjected: minProjected.toString(),
    minimumProjectedDay: minProjectedDay,
    liquidityRisk: minProjected < minLiquidityThreshold,
    threshold: minLiquidityThreshold.toString(),
    breakdown: {
      expectedSettlements: settlementsCum[FORECAST_DAYS].toString(),
      expectedReceivables: receivablesCum[FORECAST_DAYS].toString(),
      approvedRefunds: pendingRefunds.toString(),
      payouts: payoutsCum[FORECAST_DAYS].toString(),
      vendorPayments: vendorCum[FORECAST_DAYS].toString(),
      operatingOutflows: (dailyOperatingOutflow * BigInt(FORECAST_DAYS)).toString(),
    },
    forecastSeries: series,
    actualSeries,
  };
}

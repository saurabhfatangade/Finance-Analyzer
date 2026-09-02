/**
 * financial-engine/cashForecast.ts
 * -----------------------------------
 * Pure arithmetic for the cash-flow forecast. No I/O — cashFlowService.ts
 * fetches the raw records; this just buckets them by day-offset-from-now
 * and produces cumulative sums, so a 30-point forecast series costs one
 * pass over each record set instead of 30 separate date-range queries.
 *
 * Formula per product spec §31:
 *   Projected Cash = Current Liquidity
 *                   + Expected Settlements
 *                   + Expected Receivables
 *                   - Approved Refunds
 *                   - Payouts
 *                   - Vendor Payments
 *                   - Operating Outflows
 */

// Placeholder minimum-liquidity threshold, used as the fallback when no
// admin-configured value exists in SystemSetting (see settingsService.ts).
export const DEFAULT_MIN_LIQUIDITY_THRESHOLD_PAISE = 10_00_00_000n * 100n; // ₹10 Cr

export interface DatedAmount {
  date: Date;
  amount: bigint;
}

/**
 * Buckets records by day-offset from `now` (day 1 = tomorrow's cutoff,
 * day 30 = 30 days out) and returns a cumulative sum array where
 * cumulative[d] = total amount of all records due on or before day d.
 * Records already overdue (date <= now) land in day 1, so overdue
 * obligations still show up in the nearest-term forecast rather than
 * disappearing.
 */
export function bucketCumulativeByDay(records: DatedAmount[], now: Date, days: number): bigint[] {
  const dayBuckets = new Array(days + 1).fill(0n) as bigint[];

  for (const r of records) {
    let dayIndex = Math.ceil((r.date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (dayIndex < 1) dayIndex = 1;
    if (dayIndex > days) continue;
    dayBuckets[dayIndex] += r.amount;
  }

  const cumulative = new Array(days + 1).fill(0n) as bigint[];
  let running = 0n;
  for (let d = 1; d <= days; d++) {
    running += dayBuckets[d];
    cumulative[d] = running;
  }
  return cumulative;
}

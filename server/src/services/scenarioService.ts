import { getCashFlowForecast } from "./cashFlowService.js";
import { rupeesToPaise } from "../financial-engine/normalize.js";
import type { SimulateScenarioInput } from "../validators/scenario.validators.js";

/**
 * Applies scenario inputs as a flat shift across all forecast horizons,
 * computed from the real baseline forecast (never fabricated numbers).
 *
 * Known simplification: a full simulation would re-run the day-by-day
 * bucketing in cashForecast.ts with the scenario's settlement delay shifting
 * which day each inflow lands on. This version instead computes the net
 * financial impact once and applies it uniformly to day1/day3/day7/day30 and
 * the minimum-projected figure. That's sufficient for "what's the headline
 * impact of this scenario" but will not show a delay's effect easing off
 * over the 30-day window the way a full re-simulation would. Flagged here
 * rather than presented as more precise than it is.
 */
export async function simulateScenario(input: SimulateScenarioInput) {
  const baseline = await getCashFlowForecast();

  const additionalPayout = rupeesToPaise(Math.max(input.additionalPayoutRupees, 0));
  const additionalVendor = rupeesToPaise(Math.max(input.additionalVendorPaymentsRupees, 0));

  const baselineApprovedRefunds = BigInt(baseline.breakdown.approvedRefunds);
  const refundIncrease = BigInt(Math.round(Number(baselineApprovedRefunds) * (input.refundIncreasePct / 100)));

  const baselineExpectedInflow =
    BigInt(baseline.breakdown.expectedSettlements) + BigInt(baseline.breakdown.expectedReceivables);
  const inflowDelta = BigInt(Math.round(Number(baselineExpectedInflow) * (input.inflowChangePct / 100)));

  const baselineSettlements = BigInt(baseline.breakdown.expectedSettlements);
  const delayPenalty =
    input.settlementDelayDays > 0
      ? BigInt(Math.round((Number(baselineSettlements) / 30) * input.settlementDelayDays))
      : 0n;

  const totalOutflowDelta = additionalPayout + additionalVendor + refundIncrease + delayPenalty;
  const netDelta = inflowDelta - totalOutflowDelta;

  const shift = (value: string) => (BigInt(value) + netDelta).toString();

  const scenario = {
    day1: shift(baseline.forecast.day1),
    day3: shift(baseline.forecast.day3),
    day7: shift(baseline.forecast.day7),
    day30: shift(baseline.forecast.day30),
    minimumProjected: shift(baseline.minimumProjected),
  };

  const scenarioMinimum = BigInt(scenario.minimumProjected);
  const threshold = BigInt(baseline.threshold);
  const risk = scenarioMinimum < threshold;

  return {
    baseline: {
      day1: baseline.forecast.day1,
      day3: baseline.forecast.day3,
      day7: baseline.forecast.day7,
      day30: baseline.forecast.day30,
      minimumProjected: baseline.minimumProjected,
    },
    scenario,
    difference: {
      day1: netDelta.toString(),
      day3: netDelta.toString(),
      day7: netDelta.toString(),
      day30: netDelta.toString(),
      minimumProjected: netDelta.toString(),
    },
    risk,
    threshold: threshold.toString(),
    recommendation: risk
      ? "This scenario would push projected liquidity below the minimum threshold. Consider delaying discretionary payouts or negotiating vendor payment terms before proceeding."
      : "This scenario stays above the minimum liquidity threshold based on current data.",
  };
}

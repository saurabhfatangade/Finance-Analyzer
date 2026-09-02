import { describe, it, expect } from "vitest";
import { bucketCumulativeByDay } from "../src/financial-engine/cashForecast";

describe("bucketCumulativeByDay", () => {
  const now = new Date("2026-08-23T00:00:00Z");

  it("places a record on its correct day and carries it forward cumulatively", () => {
    const records = [{ date: new Date("2026-08-25T00:00:00Z"), amount: 1000n }]; // day 2
    const cumulative = bucketCumulativeByDay(records, now, 5);
    expect(cumulative[1]).toBe(0n); // day 1: not yet due
    expect(cumulative[2]).toBe(1000n); // day 2: now due
    expect(cumulative[5]).toBe(1000n); // day 5: still carried forward
  });

  it("clamps overdue (past) dates into day 1 rather than dropping them", () => {
    const records = [{ date: new Date("2026-08-01T00:00:00Z"), amount: 500n }]; // 22 days ago
    const cumulative = bucketCumulativeByDay(records, now, 5);
    expect(cumulative[1]).toBe(500n);
  });

  it("excludes records beyond the requested horizon", () => {
    const records = [{ date: new Date("2026-10-01T00:00:00Z"), amount: 999n }]; // well beyond 5 days
    const cumulative = bucketCumulativeByDay(records, now, 5);
    expect(cumulative[5]).toBe(0n);
  });

  it("sums multiple records landing on the same day", () => {
    const records = [
      { date: new Date("2026-08-24T02:00:00Z"), amount: 100n }, // 1.08 days out -> day 2
      { date: new Date("2026-08-24T20:00:00Z"), amount: 250n }, // 1.83 days out -> also day 2
    ];
    const cumulative = bucketCumulativeByDay(records, now, 3);
    expect(cumulative[1]).toBe(0n); // nothing due yet on day 1
    expect(cumulative[2]).toBe(350n); // both records land on day 2
  });
});

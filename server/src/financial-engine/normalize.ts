/**
 * financial-engine/normalize.ts
 * ------------------------------
 * The "NORMALIZE DATA" step of the product's core architecture:
 *
 *   FINANCIAL EVENT -> NORMALIZE DATA -> DETECT ANOMALY -> ...
 *
 * All money in this system is stored as BigInt minor units (paise). Human
 * input/output (forms, API request/response bodies, reports) uses rupees
 * as a JS number. These two helpers are the single point of conversion —
 * every other module should go through them rather than multiplying by
 * 100 inline, so rounding behavior stays consistent everywhere.
 */

export function rupeesToPaise(rupees: number): bigint {
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new Error(`Invalid rupee amount: ${rupees}`);
  }
  return BigInt(Math.round(rupees * 100));
}

export function paiseToRupees(paise: bigint): number {
  return Number(paise) / 100;
}

/**
 * Normalizes a status string coming from any upstream source (synthetic
 * data, CSV import, Razorpay webhook, manual entry) into a consistent
 * uppercase form, so downstream anomaly/risk logic (Phase 8) can compare
 * statuses without worrying about casing drift between sources.
 */
export function normalizeStatus(status: string): string {
  return status.trim().toUpperCase().replace(/\s+/g, "_");
}

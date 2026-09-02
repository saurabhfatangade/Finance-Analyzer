const GREEN = new Set(["CAPTURED", "COMPLETED", "PROCESSED", "PAID", "APPROVED", "WON", "MATCHED"]);
const AMBER = new Set([
  "PENDING",
  "SCHEDULED",
  "UNDER_REVIEW",
  "PROCESSING",
  "CREATED",
  "AUTHORIZED",
  "OPEN",
]);
const RED = new Set([
  "FAILED",
  "REJECTED",
  "LOST",
  "MISMATCHED",
  "DISPUTED",
  "ON_HOLD",
  "CLOSED",
]);
const ORANGE = new Set(["DELAYED", "PARTIALLY_REFUNDED", "OVERDUE"]);

function toneFor(status: string): string {
  const s = status.toUpperCase();
  if (GREEN.has(s)) return "bg-green-50 text-green-700 border-green-200";
  if (AMBER.has(s)) return "bg-amber-50 text-amber-700 border-amber-200";
  if (RED.has(s)) return "bg-red-50 text-red-700 border-red-200";
  if (ORANGE.has(s)) return "bg-orange-50 text-orange-700 border-orange-200";
  return "bg-muted text-muted-foreground border-border";
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${toneFor(
        status
      )}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

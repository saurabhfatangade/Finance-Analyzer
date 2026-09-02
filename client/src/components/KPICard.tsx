import { ArrowUpRight, ArrowDownRight } from "lucide-react";

interface KPICardProps {
  label: string;
  value: string;
  change?: number; // positive or negative percentage
  changeLabel?: string;
  tone?: "default" | "risk";
}

export function KPICard({ label, value, change, changeLabel, tone = "default" }: KPICardProps) {
  const isPositive = (change ?? 0) >= 0;
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-semibold mt-1.5 ${tone === "risk" ? "text-risk-high" : ""}`}>
        {value}
      </p>
      {change !== undefined && (
        <div
          className={`flex items-center gap-1 text-xs mt-1.5 ${
            isPositive ? "text-risk-low" : "text-risk-critical"
          }`}
        >
          {isPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
          <span>
            {Math.abs(change)}% {changeLabel ?? "vs previous period"}
          </span>
        </div>
      )}
    </div>
  );
}

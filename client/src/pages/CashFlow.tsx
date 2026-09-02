import { useQuery } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { KPICard } from "@/components/KPICard";
import { formatPaise, formatDate } from "@/utils/format";
import type { CashFlowForecast } from "@/types/api";

export default function CashFlow() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["cash-flow-forecast"],
    queryFn: async () => (await apiClient.get<CashFlowForecast>("/cash-flow")).data,
  });

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Cash Flow" description="Forward-looking liquidity forecast." />
        <div className="text-sm text-muted-foreground">Loading forecast…</div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div>
        <PageHeader title="Cash Flow" description="Forward-looking liquidity forecast." />
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {(error as any)?.response?.data?.error?.message ?? "Failed to load the cash flow forecast."}
        </div>
      </div>
    );
  }

  const chartData = [
    ...data.actualSeries.map((p) => ({
      date: formatDate(p.date),
      actual: Number(p.actual) / 100,
      projected: null as number | null,
    })),
    ...data.forecastSeries.map((p) => ({
      date: formatDate(p.date),
      actual: null as number | null,
      projected: Number(p.projected) / 100,
    })),
  ];

  return (
    <div>
      <PageHeader
        title="Cash Flow"
        description={`Forecast as of ${new Date(data.asOf).toLocaleString("en-IN")}`}
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <KPICard label="Current Cash" value={formatPaise(data.currentLiquidity)} />
        <KPICard label="24-Hour Forecast" value={formatPaise(data.forecast.day1)} />
        <KPICard label="3-Day Forecast" value={formatPaise(data.forecast.day3)} />
        <KPICard label="7-Day Forecast" value={formatPaise(data.forecast.day7)} />
        <KPICard label="30-Day Forecast" value={formatPaise(data.forecast.day30)} />
      </div>

      {data.liquidityRisk && (
        <div className="mb-6 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          <span className="font-medium">Liquidity risk:</span> projected minimum of{" "}
          {formatPaise(data.minimumProjected)} on day {data.minimumProjectedDay} falls below the{" "}
          {formatPaise(data.threshold)} threshold.
        </div>
      )}

      <div className="bg-card border border-border rounded-lg p-5 mb-6">
        <p className="text-sm font-medium mb-4">Actual vs. Forecast</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `₹${(v / 10000000).toFixed(1)}Cr`}
                width={60}
              />
              <Tooltip
                formatter={(value: number) => `₹${value.toLocaleString("en-IN")}`}
                labelStyle={{ fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine
                y={Number(data.threshold) / 100}
                stroke="hsl(var(--risk-critical))"
                strokeDasharray="4 4"
                label={{ value: "Min threshold", fontSize: 10, position: "insideTopLeft" }}
              />
              <Line type="monotone" dataKey="actual" name="Actual" stroke="hsl(var(--primary))" dot={false} strokeWidth={2} connectNulls={false} />
              <Line type="monotone" dataKey="projected" name="Forecast" stroke="hsl(var(--risk-medium))" dot={false} strokeWidth={2} strokeDasharray="5 3" connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-5">
        <p className="text-sm font-medium mb-4">30-Day Breakdown</p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          <BreakdownRow label="Expected Settlements" value={data.breakdown.expectedSettlements} sign="+" />
          <BreakdownRow label="Expected Receivables" value={data.breakdown.expectedReceivables} sign="+" />
          <BreakdownRow label="Approved Refunds" value={data.breakdown.approvedRefunds} sign="-" />
          <BreakdownRow label="Payouts" value={data.breakdown.payouts} sign="-" />
          <BreakdownRow label="Vendor Payments" value={data.breakdown.vendorPayments} sign="-" />
          <BreakdownRow label="Operating Outflows" value={data.breakdown.operatingOutflows} sign="-" />
        </div>
      </div>
    </div>
  );
}

function BreakdownRow({ label, value, sign }: { label: string; value: string; sign: "+" | "-" }) {
  return (
    <div className="flex items-center justify-between border border-border rounded-md px-3 py-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className={`font-medium ${sign === "+" ? "text-risk-low" : "text-risk-critical"}`}>
        {sign}
        {formatPaise(value)}
      </span>
    </div>
  );
}

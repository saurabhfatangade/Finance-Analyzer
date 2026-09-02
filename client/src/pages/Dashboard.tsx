import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { KPICard } from "@/components/KPICard";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";
import { formatPaise, formatDate } from "@/utils/format";
import type { CashFlowForecast, RiskSummary, ReconciliationDashboard, Paginated, Decision } from "@/types/api";

export default function Dashboard() {
  const { data: cashFlow, isLoading: cashFlowLoading } = useQuery({
    queryKey: ["dashboard-cash-flow"],
    queryFn: async () => (await apiClient.get<CashFlowForecast>("/cash-flow")).data,
  });

  const { data: risk } = useQuery({
    queryKey: ["dashboard-risk"],
    queryFn: async () => (await apiClient.get<RiskSummary>("/risk/summary")).data,
  });

  const { data: reconciliation } = useQuery({
    queryKey: ["dashboard-reconciliation"],
    queryFn: async () => (await apiClient.get<ReconciliationDashboard>("/reconciliation/dashboard")).data,
  });

  const { data: delayedSettlements } = useQuery({
    queryKey: ["dashboard-delayed-settlements"],
    queryFn: async () =>
      (await apiClient.get<Paginated<unknown>>("/settlements", { params: { status: "DELAYED", pageSize: 1 } })).data
        .pagination.total,
  });

  const { data: pendingApprovals } = useQuery({
    queryKey: ["dashboard-pending-approvals"],
    queryFn: async () =>
      (await apiClient.get<Paginated<unknown>>("/approvals", { params: { status: "PENDING", pageSize: 1 } })).data
        .pagination.total,
  });

  const { data: openDecisions } = useQuery({
    queryKey: ["dashboard-open-decisions"],
    queryFn: async () =>
      (
        await apiClient.get<Paginated<Decision>>("/decisions", {
          params: { status: "NEW", pageSize: 5 },
        })
      ).data.items,
  });

  const chartData = cashFlow?.forecastSeries.map((p) => ({
    date: formatDate(p.date),
    projected: Number(p.projected) / 100,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance Command Center"
        description="Live overview of liquidity, risk, and pending financial decisions."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard
          label="Available Liquidity"
          value={cashFlowLoading ? "—" : formatPaise(cashFlow?.currentLiquidity ?? "0")}
        />
        <KPICard
          label="7-Day Projected Position"
          value={cashFlowLoading ? "—" : formatPaise(cashFlow?.forecast.day7 ?? "0")}
        />
        <KPICard
          label="30-Day Minimum Projected"
          value={cashFlowLoading ? "—" : formatPaise(cashFlow?.minimumProjected ?? "0")}
          tone={cashFlow?.liquidityRisk ? "risk" : "default"}
        />
        <KPICard
          label="Overall Risk"
          value={risk ? `${risk.overallScore} (${risk.overallBand})` : "—"}
          tone={risk && (risk.overallBand === "HIGH" || risk.overallBand === "CRITICAL") ? "risk" : "default"}
        />
        <KPICard
          label="Open Decisions"
          value={openDecisions ? openDecisions.length.toString() : "—"}
          tone={openDecisions && openDecisions.length > 0 ? "risk" : "default"}
        />
        <KPICard
          label="Reconciliation Exceptions"
          value={reconciliation ? reconciliation.openExceptions.toString() : "—"}
        />
        <KPICard
          label="Delayed Settlements"
          value={delayedSettlements !== undefined ? delayedSettlements.toString() : "—"}
        />
        <KPICard
          label="Pending Approvals"
          value={pendingApprovals !== undefined ? pendingApprovals.toString() : "—"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-1">Cash Flow Forecast</p>
          <p className="text-xs text-muted-foreground mb-4">Next 30 days, projected liquidity</p>
          {cashFlowLoading || !chartData ? (
            <div className="h-56 flex items-center justify-center text-xs text-muted-foreground">Loading...</div>
          ) : (
            <ResponsiveContainer width="100%" height={224}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={4} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 10000000).toFixed(0)}Cr`} />
                <Tooltip formatter={(v: number) => [`₹${v.toLocaleString("en-IN")}`, "Projected"]} />
                <Line type="monotone" dataKey="projected" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-1">Reconciliation Health</p>
          <p className="text-xs text-muted-foreground mb-4">Matched vs exceptions</p>
          {reconciliation ? (
            <div className="flex flex-col items-center justify-center h-56">
              <p className="text-4xl font-semibold">{reconciliation.matchedPct}%</p>
              <p className="text-xs text-muted-foreground mt-1">matched</p>
              <p className="text-xs mt-4">
                <span className="text-risk-critical font-medium">{reconciliation.criticalExceptions}</span> critical ·{" "}
                <span className="text-muted-foreground">{reconciliation.openExceptions} total open</span>
              </p>
              <Link to="/reconciliation" className="text-xs text-primary hover:underline mt-3">
                View exceptions →
              </Link>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-muted-foreground">Loading...</div>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-5">
        <p className="text-sm font-medium mb-4">Today's Financial Priorities</p>
        {!openDecisions ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : openDecisions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No open decisions right now. Decisions appear here once the anomaly-detection sweep or the AI
            Controller flags something that needs review —{" "}
            <Link to="/ai-controller" className="text-primary hover:underline">
              ask the AI Controller
            </Link>{" "}
            or check{" "}
            <Link to="/reconciliation" className="text-primary hover:underline">
              Reconciliation
            </Link>{" "}
            for open exceptions.
          </p>
        ) : (
          <div className="space-y-3">
            {openDecisions.map((d) => (
              <div
                key={d.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border rounded-md p-3.5"
              >
                <div className="flex items-start gap-3">
                  <SeverityBadge severity={d.risk as Severity} />
                  <div>
                    <p className="text-sm font-medium">
                      {d.title} · <span className="font-mono">{formatPaise(d.amount)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{d.problem}</p>
                    <p className="text-xs mt-1">
                      <span className="text-muted-foreground">Recommendation: </span>
                      {d.recommendation}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 pl-8 sm:pl-0">
                  <span className="text-xs text-muted-foreground">Confidence {d.confidence}%</span>
                  <Link
                    to="/decisions"
                    className="text-xs font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:opacity-90"
                  >
                    View Decision
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

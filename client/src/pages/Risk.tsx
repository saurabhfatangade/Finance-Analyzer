import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import type { Paginated, RiskSummary, Anomaly } from "@/types/api";

const BAND_STYLES: Record<string, string> = {
  LOW: "text-risk-low",
  MEDIUM: "text-risk-medium",
  HIGH: "text-risk-high",
  CRITICAL: "text-risk-critical",
};

const CATEGORY_LABELS: Record<string, string> = {
  LIQUIDITY: "Liquidity Risk",
  SETTLEMENT: "Settlement Risk",
  REFUND: "Refund Risk",
  DISPUTE: "Dispute Risk",
  PAYOUT: "Payout Risk",
  VENDOR: "Vendor Risk",
  OPERATIONAL: "Operational Risk",
};

function TrendIcon({ trend }: { trend: string }) {
  if (trend === "UP") return <TrendingUp size={13} className="text-risk-critical" />;
  if (trend === "DOWN") return <TrendingDown size={13} className="text-risk-low" />;
  return <Minus size={13} className="text-muted-foreground" />;
}

export default function Risk() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["risk-summary"],
    queryFn: async () => (await apiClient.get<RiskSummary>("/risk/summary")).data,
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["anomalies", { page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Anomaly>>("/anomalies", {
        params: { page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const runDetectionMutation = useMutation({
    mutationFn: () => apiClient.post("/anomalies/run", {}),
  });

  const columns = 6;

  return (
    <div>
      <PageHeader
        title="Risk Center"
        description="Consolidated financial risk across liquidity, settlements, refunds, disputes, payouts, and vendors."
        actions={
          <button
            onClick={() => runDetectionMutation.mutate()}
            disabled={runDetectionMutation.isPending}
            className="flex items-center gap-1.5 text-xs font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw size={13} className={runDetectionMutation.isPending ? "animate-spin" : ""} />
            Run Anomaly Detection
          </button>
        }
      />

      {runDetectionMutation.isSuccess && (
        <div className="mb-4 text-xs bg-green-50 border border-green-200 text-green-700 rounded-md px-3 py-2">
          Detection queued — it runs in the background worker.{" "}
          <button
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: ["risk-summary"] });
              queryClient.invalidateQueries({ queryKey: ["anomalies"] });
            }}
            className="underline font-medium"
          >
            Refresh now
          </button>
        </div>
      )}

      <div className="bg-card border border-border rounded-lg p-5 mb-6 flex items-center gap-6">
        <div>
          <p className="text-xs text-muted-foreground mb-1">Overall Financial Risk</p>
          <p className={`text-4xl font-semibold ${BAND_STYLES[summary?.overallBand ?? "LOW"]}`}>
            {summaryLoading ? "—" : summary?.overallScore}
          </p>
          <p className={`text-xs font-medium mt-1 ${BAND_STYLES[summary?.overallBand ?? "LOW"]}`}>
            {summary?.overallBand ?? ""}
          </p>
        </div>
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {summary?.categories.map((c) => (
            <div key={c.category} className="border border-border rounded-md p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] text-muted-foreground">{CATEGORY_LABELS[c.category]}</span>
                <TrendIcon trend={c.trend} />
              </div>
              <span className={`text-lg font-semibold ${BAND_STYLES[c.band]}`}>{c.score}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <p className="text-sm font-medium">Active Anomalies</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Score</th>
                <th className="px-4 py-2.5 font-medium">Severity</th>
                <th className="px-4 py-2.5 font-medium">Financial Impact</th>
                <th className="px-4 py-2.5 font-medium">Detected</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load anomalies."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && (
                <TableEmpty colSpan={columns} message="No active anomalies — run detection to check for new ones." />
              )}
              {!isLoading &&
                !isError &&
                data?.items.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5">{a.type.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2.5 font-medium">{a.score}</td>
                    <td className="px-4 py-2.5">
                      <SeverityBadge severity={a.severity as Severity} />
                    </td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(a.financialImpact)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(a.createdAt)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{a.status}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {data && <PaginationBar pagination={data.pagination} onPageChange={setPage} />}
      </div>
    </div>
  );
}

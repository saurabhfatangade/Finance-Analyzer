import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, Sparkles, Download, Loader2 } from "lucide-react";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import type { Paginated, Report } from "@/types/api";

export default function Reports() {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Report | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["reports", { page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Report>>("/reports", { params: { page, pageSize: 10 } });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const generateMutation = useMutation({
    mutationFn: async () => (await apiClient.post<{ report: Report }>("/reports/generate", {})).data.report,
    onSuccess: (report) => {
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      setSelected(report);
    },
  });

  async function downloadPdf(report: Report) {
    setDownloadError(null);
    setDownloadingId(report.id);
    try {
      const res = await apiClient.get(`/reports/${report.id}/pdf`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `finance-report-${report.periodEnd.slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      setDownloadError(err?.response?.data?.error?.message ?? "Failed to download the PDF.");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Generate and review the Daily Finance Controller Report."
        actions={
          <button
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
            className="flex items-center gap-1.5 text-xs font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:opacity-90 disabled:opacity-50"
          >
            <Sparkles size={13} />
            {generateMutation.isPending ? "Generating..." : "Generate Daily Report"}
          </button>
        }
      />

      {generateMutation.isError && (
        <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          {(generateMutation.error as any)?.response?.data?.error?.message ?? "Could not generate report."}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b border-border">
                  <th className="px-3 py-2.5 font-medium">Report</th>
                  <th className="px-3 py-2.5 font-medium">Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading && <TableLoading colSpan={2} />}
                {isError && (
                  <TableError
                    colSpan={2}
                    message={(error as any)?.response?.data?.error?.message ?? "Failed to load reports."}
                  />
                )}
                {!isLoading && !isError && data?.items.length === 0 && (
                  <TableEmpty colSpan={2} message="No reports yet — generate one." />
                )}
                {!isLoading &&
                  !isError &&
                  data?.items.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelected(r)}
                      className={`cursor-pointer hover:bg-muted/50 ${selected?.id === r.id ? "bg-muted" : ""}`}
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <FileText size={14} className="text-muted-foreground" />
                          {r.type.replace(/_/g, " ")}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground text-xs">{formatDateTime(r.createdAt)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {data && <PaginationBar pagination={data.pagination} onPageChange={setPage} />}
        </div>

        <div className="lg:col-span-2 bg-card border border-border rounded-lg p-5">
          {!selected ? (
            <p className="text-sm text-muted-foreground">Select a report to preview it, or generate a new one.</p>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium">Executive Summary</p>
                </div>
                <button
                  onClick={() => downloadPdf(selected)}
                  disabled={downloadingId === selected.id}
                  className="flex items-center gap-1.5 text-xs font-medium border border-border rounded-md px-3 py-1.5 hover:bg-muted disabled:opacity-50"
                >
                  {downloadingId === selected.id ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Download size={13} />
                  )}
                  Download PDF
                </button>
              </div>

              {downloadError && (
                <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
                  {downloadError}
                </div>
              )}

              <div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2">
                  <div className="text-xs">
                    <p className="text-muted-foreground">Overall Risk</p>
                    <p className="font-medium text-base">{selected.data.executiveSummary.overallRisk}</p>
                  </div>
                  <div className="text-xs">
                    <p className="text-muted-foreground">Liquidity Risk</p>
                    <p className={`font-medium text-base ${selected.data.executiveSummary.liquidityRisk ? "text-risk-critical" : "text-risk-low"}`}>
                      {selected.data.executiveSummary.liquidityRisk ? "Yes" : "No"}
                    </p>
                  </div>
                  <div className="text-xs">
                    <p className="text-muted-foreground">Open Decisions</p>
                    <p className="font-medium text-base">{selected.data.executiveSummary.openDecisions}</p>
                  </div>
                  <div className="text-xs">
                    <p className="text-muted-foreground">Pending Approvals</p>
                    <p className="font-medium text-base">{selected.data.executiveSummary.pendingApprovals}</p>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium">Liquidity</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Current: {formatPaise(selected.data.liquidity.current)} · Minimum projected (30d):{" "}
                  {formatPaise(selected.data.liquidity.minimumProjected)}
                </p>
              </div>

              <div>
                <p className="text-sm font-medium">Settlement Health</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {selected.data.settlementHealth.matchedPct}% matched · {selected.data.settlementHealth.openExceptions}{" "}
                  open exceptions · {selected.data.settlementHealth.criticalExceptions} critical
                </p>
              </div>

              <div>
                <p className="text-sm font-medium">Payout Exposure</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatPaise(selected.data.payoutExposure.scheduledAmount)} scheduled
                </p>
              </div>

              {selected.data.topRisks.length > 0 && (
                <div>
                  <p className="text-sm font-medium">Top Risks</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {selected.data.topRisks.map((r, i) => (
                      <span key={i} className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-full px-2.5 py-1">
                        {r.category} · {r.score}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground pt-2 border-t border-border">
                Period: {formatDateTime(selected.periodStart)} — {formatDateTime(selected.periodEnd)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

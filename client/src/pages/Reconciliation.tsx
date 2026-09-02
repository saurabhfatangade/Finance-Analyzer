import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { KPICard } from "@/components/KPICard";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";
import { FilterBar } from "@/components/FilterBar";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import type { Paginated, ReconciliationDashboard, ReconciliationException } from "@/types/api";

const TYPE_OPTIONS = [
  { value: "TIMING_MISMATCH", label: "Timing Mismatch" },
  { value: "AMOUNT_MISMATCH", label: "Amount Mismatch" },
  { value: "MISSING_SETTLEMENT", label: "Missing Settlement" },
  { value: "DUPLICATE", label: "Duplicate" },
  { value: "REQUIRES_REVIEW", label: "Requires Review" },
];

export default function Reconciliation() {
  const [type, setType] = useState("");
  const [search, setSearch] = useState(""); // reserved for merchant search; kept for FilterBar symmetry
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { data: dashboard, isLoading: dashboardLoading } = useQuery({
    queryKey: ["reconciliation-dashboard"],
    queryFn: async () => (await apiClient.get<ReconciliationDashboard>("/reconciliation/dashboard")).data,
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["reconciliation-exceptions", { type, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<ReconciliationException>>("/reconciliation/exceptions", {
        params: { type: type || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const resolveMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/reconciliation/exceptions/${id}/resolve`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reconciliation-exceptions"] });
      queryClient.invalidateQueries({ queryKey: ["reconciliation-dashboard"] });
    },
  });

  const runSweepMutation = useMutation({
    mutationFn: () => apiClient.post("/reconciliation/run", {}),
  });

  const columns = 7;

  return (
    <div>
      <PageHeader
        title="Reconciliation"
        description="Matching engine results: payments vs. settlement records."
        actions={
          <button
            onClick={() => runSweepMutation.mutate()}
            disabled={runSweepMutation.isPending}
            className="flex items-center gap-1.5 text-xs font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw size={13} className={runSweepMutation.isPending ? "animate-spin" : ""} />
            Run Reconciliation Sweep
          </button>
        }
      />

      {runSweepMutation.isSuccess && (
        <div className="mb-4 text-xs bg-green-50 border border-green-200 text-green-700 rounded-md px-3 py-2">
          Sweep queued. It runs in the background worker — refresh in a few seconds to see updated results.
          {" "}
          <button
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: ["reconciliation-dashboard"] });
              queryClient.invalidateQueries({ queryKey: ["reconciliation-exceptions"] });
            }}
            className="underline font-medium"
          >
            Refresh now
          </button>
        </div>
      )}
      {runSweepMutation.isError && (
        <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          {(runSweepMutation.error as any)?.response?.data?.error?.message ??
            "Could not queue the sweep. Is the worker process running?"}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <KPICard label="Total Records" value={dashboardLoading ? "—" : (dashboard?.totalRecords ?? 0).toLocaleString("en-IN")} />
        <KPICard label="Matched %" value={dashboardLoading ? "—" : `${dashboard?.matchedPct ?? 100}%`} />
        <KPICard
          label="Unmatched Value"
          value={dashboardLoading ? "—" : formatPaise(dashboard?.unmatchedValue ?? "0")}
          tone={Number(dashboard?.unmatchedValue ?? 0) > 0 ? "risk" : "default"}
        />
        <KPICard
          label="Critical Exceptions"
          value={dashboardLoading ? "—" : (dashboard?.criticalExceptions ?? 0).toString()}
          tone={(dashboard?.criticalExceptions ?? 0) > 0 ? "risk" : "default"}
        />
        <KPICard
          label="Avg. Resolution Time"
          value={dashboardLoading || dashboard?.avgResolutionHours === null ? "—" : `${dashboard?.avgResolutionHours}h`}
        />
      </div>

      {dashboard && dashboard.breakdown.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {dashboard.breakdown.map((b) => (
            <button
              key={b.type}
              onClick={() => {
                setType(b.type);
                setPage(1);
              }}
              className={`text-xs border rounded-full px-3 py-1 ${
                type === b.type ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"
              }`}
            >
              {b.type.replace(/_/g, " ")} · {b.count}
            </button>
          ))}
        </div>
      )}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="(merchant search coming soon)"
        statusValue={type}
        onStatusChange={(v) => {
          setType(v);
          setPage(1);
        }}
        statusOptions={TYPE_OPTIONS}
      />

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Exception ID</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Age</th>
                <th className="px-4 py-2.5 font-medium">Severity</th>
                <th className="px-4 py-2.5 font-medium">Recommended Action</th>
                <th className="px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load exceptions."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && (
                <TableEmpty colSpan={columns} message="No open exceptions — run a sweep to check for new ones." />
              )}
              {!isLoading &&
                !isError &&
                data?.items.map((e) => (
                  <tr key={e.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 font-mono text-xs">{e.id.slice(0, 12)}…</td>
                    <td className="px-4 py-2.5">{e.type.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(e.amount)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{e.ageInDays}d</td>
                    <td className="px-4 py-2.5">
                      <SeverityBadge severity={e.severity as Severity} />
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground max-w-xs">{e.recommendedAction}</td>
                    <td className="px-4 py-2.5">
                      {e.status === "OPEN" ? (
                        <button
                          onClick={() => resolveMutation.mutate(e.id)}
                          disabled={resolveMutation.isPending}
                          className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                        >
                          Mark Resolved
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Resolved {e.resolvedAt ? formatDateTime(e.resolvedAt) : ""}
                        </span>
                      )}
                    </td>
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

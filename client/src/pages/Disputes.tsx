import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { KPICard } from "@/components/KPICard";
import { StatusPill } from "@/components/StatusPill";
import { FilterBar } from "@/components/FilterBar";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Paginated, Dispute, DisputeSummary } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "OPEN", label: "Open" },
  { value: "UNDER_REVIEW", label: "Under Review" },
  { value: "WON", label: "Won" },
  { value: "LOST", label: "Lost" },
  { value: "CLOSED", label: "Closed" },
];

export default function Disputes() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const { data: summary } = useQuery({
    queryKey: ["disputes-summary"],
    queryFn: async () => (await apiClient.get<DisputeSummary>("/disputes/summary")).data,
    refetchInterval: 60_000,
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["disputes", { search: debouncedSearch, status, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Dispute>>("/disputes", {
        params: { search: debouncedSearch || undefined, status: status || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const columns = 6;

  return (
    <div>
      <PageHeader title="Disputes" description="Dispute exposure, rates, and high-risk merchants." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <KPICard label="Total Disputes" value={summary ? summary.totalDisputes.toLocaleString("en-IN") : "—"} />
        <KPICard label="Open Disputes" value={summary ? summary.openCount.toLocaleString("en-IN") : "—"} />
        <KPICard label="Exposure" value={summary ? formatPaise(summary.exposureAmount) : "—"} tone="risk" />
        <KPICard label="High-Risk Merchants" value={summary ? summary.highRiskMerchantCount.toLocaleString("en-IN") : "—"} />
      </div>

      {summary?.isElevatedRisk && (
        <div className="mb-4 flex items-center gap-2 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          <span className="font-medium">Potential risk increase:</span>
          current dispute rate ({summary.currentRatePct}%) is {summary.growthMultiple}× the prior-period
          baseline ({summary.baselineRatePct}%).
        </div>
      )}

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search by dispute ID or merchant..."
        statusValue={status}
        onStatusChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        statusOptions={STATUS_OPTIONS}
      />

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Dispute ID</th>
                <th className="px-4 py-2.5 font-medium">Merchant</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Reason</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Created At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load disputes."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 font-mono text-xs">{d.id.slice(0, 12)}…</td>
                    <td className="px-4 py-2.5">{d.merchant?.name ?? "—"}</td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(d.amount)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{d.reason.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={d.status} />
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(d.createdAt)}</td>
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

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
import type { Paginated, Refund, RefundSummary } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "PROCESSED", label: "Processed" },
  { value: "PENDING", label: "Pending" },
  { value: "FAILED", label: "Failed" },
];

export default function Refunds() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const { data: summary } = useQuery({
    queryKey: ["refunds-summary"],
    queryFn: async () => (await apiClient.get<RefundSummary>("/refunds/summary")).data,
    refetchInterval: 60_000,
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["refunds", { search: debouncedSearch, status, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Refund>>("/refunds", {
        params: { search: debouncedSearch || undefined, status: status || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const columns = 6;

  return (
    <div>
      <PageHeader title="Refunds" description="Refund volume, exposure, and spike detection." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <KPICard label="Total Refunded" value={summary ? formatPaise(summary.totalAmount) : "—"} />
        <KPICard label="Refund Count" value={summary ? summary.totalCount.toLocaleString("en-IN") : "—"} />
        <KPICard label="Pending Refunds" value={summary ? summary.pendingCount.toLocaleString("en-IN") : "—"} />
        <KPICard label="Large Refunds (≥ ₹50k)" value={summary ? summary.largeRefundsCount.toLocaleString("en-IN") : "—"} />
      </div>

      {summary?.isSpike && (
        <div className="mb-4 flex items-center gap-2 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          <span className="font-medium">Refund spike detected:</span>
          current daily rate is {summary.pctOfBaseline}% of the 30-day baseline (
          {summary.currentDailyRate}/day vs. {summary.baselineDailyAvg}/day average).
        </div>
      )}

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search by refund ID or merchant..."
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
                <th className="px-4 py-2.5 font-medium">Refund ID</th>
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
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load refunds."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 font-mono text-xs">{r.id.slice(0, 12)}…</td>
                    <td className="px-4 py-2.5">{r.merchant?.name ?? "—"}</td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(r.amount)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{r.reason ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(r.createdAt)}</td>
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

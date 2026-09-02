import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { KPICard } from "@/components/KPICard";
import { StatusPill } from "@/components/StatusPill";
import { FilterBar } from "@/components/FilterBar";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Paginated, Payout } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "PROCESSING", label: "Processing" },
  { value: "COMPLETED", label: "Completed" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "FAILED", label: "Failed" },
];

const NEXT_ACTIONS: Record<string, { label: string; status: string }[]> = {
  SCHEDULED: [
    { label: "Start Processing", status: "PROCESSING" },
    { label: "Hold", status: "ON_HOLD" },
  ],
  PROCESSING: [{ label: "Mark Completed", status: "COMPLETED" }],
  ON_HOLD: [
    { label: "Resume", status: "SCHEDULED" },
    { label: "Fail", status: "FAILED" },
  ],
  FAILED: [{ label: "Reschedule", status: "SCHEDULED" }],
  COMPLETED: [],
};

export default function Payouts() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["payouts", { search: debouncedSearch, status, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Payout>>("/payouts", {
        params: { search: debouncedSearch || undefined, status: status || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: string }) =>
      apiClient.patch(`/payouts/${id}/status`, { status: nextStatus }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["payouts"] });
    },
    onError: (err: any) => {
      setActionError(err?.response?.data?.error?.message ?? "Unable to update payout status.");
    },
  });

  const pendingCount =
    data?.items.filter((p) => p.requiresApproval && p.status === "SCHEDULED").length ?? 0;
  const totalScheduledAmount =
    data?.items
      .filter((p) => p.status === "SCHEDULED")
      .reduce((sum, p) => sum + BigInt(p.amount), 0n) ?? 0n;

  const columns = 6;

  return (
    <div>
      <PageHeader title="Payouts" description="Payout queue, approval thresholds, and status." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <KPICard label="Scheduled Amount (this page)" value={formatPaise(totalScheduledAmount.toString())} />
        <KPICard
          label="Requiring Approval (this page)"
          value={pendingCount.toString()}
          tone={pendingCount > 0 ? "risk" : "default"}
        />
      </div>

      {actionError && (
        <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          {actionError}
        </div>
      )}

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search by payout ID or recipient..."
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
                <th className="px-4 py-2.5 font-medium">Payout ID</th>
                <th className="px-4 py-2.5 font-medium">Recipient</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Scheduled</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load payouts."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 font-mono text-xs">{p.id.slice(0, 12)}…</td>
                    <td className="px-4 py-2.5">{p.recipient}</td>
                    <td className="px-4 py-2.5 font-medium">
                      {formatPaise(p.amount)}
                      {p.requiresApproval && (
                        <span className="ml-1.5 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 py-0.5">
                          Needs approval
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(p.scheduledAt)}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={p.status} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-2">
                        {(NEXT_ACTIONS[p.status] ?? []).map((action) => (
                          <button
                            key={action.status}
                            onClick={() => statusMutation.mutate({ id: p.id, nextStatus: action.status })}
                            disabled={statusMutation.isPending}
                            className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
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

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { FilterBar } from "@/components/FilterBar";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDate } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Paginated, Settlement } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "COMPLETED", label: "Completed" },
  { value: "PENDING", label: "Pending" },
  { value: "DELAYED", label: "Delayed" },
  { value: "MISMATCHED", label: "Mismatched" },
];

export default function Settlements() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["settlements", { search: debouncedSearch, status, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Settlement>>("/settlements", {
        params: { search: debouncedSearch || undefined, status: status || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const investigateMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/settlements/${id}/investigate`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settlements"] }),
  });

  const columns = 8;

  return (
    <div>
      <PageHeader
        title="Settlements"
        description="Track expected vs. actual settlement amounts and delays by merchant."
      />

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search by settlement ID or merchant..."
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
                <th className="px-4 py-2.5 font-medium">Settlement ID</th>
                <th className="px-4 py-2.5 font-medium">Merchant</th>
                <th className="px-4 py-2.5 font-medium">Expected</th>
                <th className="px-4 py-2.5 font-medium">Actual</th>
                <th className="px-4 py-2.5 font-medium">Difference</th>
                <th className="px-4 py-2.5 font-medium">Expected Date</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load settlements."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((s) => {
                  const diff = BigInt(s.difference || "0");
                  return (
                    <tr key={s.id} className="hover:bg-muted/50">
                      <td className="px-4 py-2.5 font-mono text-xs">{s.id.slice(0, 12)}…</td>
                      <td className="px-4 py-2.5">{s.merchant?.name ?? "—"}</td>
                      <td className="px-4 py-2.5">{formatPaise(s.expectedAmount)}</td>
                      <td className="px-4 py-2.5">{formatPaise(s.actualAmount)}</td>
                      <td
                        className={`px-4 py-2.5 font-medium ${
                          diff === 0n ? "text-muted-foreground" : diff < 0n ? "text-risk-critical" : "text-risk-low"
                        }`}
                      >
                        {diff === 0n ? "—" : formatPaise(s.difference)}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {formatDate(s.expectedDate)}
                        {s.delayDays !== null && (
                          <span className="ml-1.5 text-[11px] text-risk-critical font-medium">
                            +{s.delayDays}d
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusPill status={s.status} />
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          onClick={() => investigateMutation.mutate(s.id)}
                          disabled={investigateMutation.isPending}
                          className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                        >
                          Investigate
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        {data && <PaginationBar pagination={data.pagination} onPageChange={setPage} />}
      </div>
    </div>
  );
}

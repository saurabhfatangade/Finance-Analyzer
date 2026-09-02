import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { FilterBar } from "@/components/FilterBar";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Paginated, Payment } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "CAPTURED", label: "Captured" },
  { value: "AUTHORIZED", label: "Authorized" },
  { value: "FAILED", label: "Failed" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "PARTIALLY_REFUNDED", label: "Partially Refunded" },
  { value: "CREATED", label: "Created" },
];

export default function Transactions() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["payments", { search: debouncedSearch, status, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Payment>>("/payments", {
        params: { search: debouncedSearch || undefined, status: status || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const columns = 8;

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Search and inspect individual payments across all merchants."
      />

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search by payment ID or merchant..."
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
                <th className="px-4 py-2.5 font-medium">Transaction ID</th>
                <th className="px-4 py-2.5 font-medium">Merchant</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Method</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Risk</th>
                <th className="px-4 py-2.5 font-medium">Created At</th>
                <th className="px-4 py-2.5 font-medium">Settled At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={(error as any)?.response?.data?.error?.message ?? "Failed to load transactions."}
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 font-mono text-xs">{p.id.slice(0, 12)}…</td>
                    <td className="px-4 py-2.5">{p.merchant?.name ?? "—"}</td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(p.amount)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{p.method}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={p.status} />
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={
                          p.riskScore >= 60
                            ? "text-risk-high font-medium"
                            : p.riskScore >= 30
                            ? "text-risk-medium"
                            : "text-muted-foreground"
                        }
                      >
                        {p.riskScore}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(p.createdAt)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {p.settledAt ? formatDateTime(p.settledAt) : "—"}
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

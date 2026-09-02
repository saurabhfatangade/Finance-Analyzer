import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { FilterBar } from "@/components/FilterBar";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDate } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Paginated, Invoice } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "PAID", label: "Paid" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "DISPUTED", label: "Disputed" },
];

export default function Invoices() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["invoices", { search: debouncedSearch, status, duplicatesOnly, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Invoice>>("/invoices", {
        params: {
          search: debouncedSearch || undefined,
          status: status || undefined,
          duplicatesOnly: duplicatesOnly || undefined,
          page,
          pageSize: 15,
        },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const columns = 6;

  return (
    <div>
      <PageHeader title="Invoices" description="Vendor invoices and duplicate detection." />

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search by invoice number or vendor..."
        statusValue={status}
        onStatusChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        statusOptions={STATUS_OPTIONS}
        extra={
          <button
            onClick={() => {
              setDuplicatesOnly((v) => !v);
              setPage(1);
            }}
            className={`text-sm rounded-md border px-2.5 py-1.5 ${
              duplicatesOnly ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"
            }`}
          >
            Duplicates only
          </button>
        }
      />

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Invoice ID</th>
                <th className="px-4 py-2.5 font-medium">Vendor</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Due Date</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Duplicate Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError colSpan={columns} message={(error as any)?.response?.data?.error?.message} />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="px-4 py-2.5">{inv.vendor?.name ?? "—"}</td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(inv.amount)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDate(inv.dueDate)}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={inv.status} />
                    </td>
                    <td className="px-4 py-2.5">
                      {inv.similarityScore !== null ? (
                        <span className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-full px-2 py-0.5">
                          {inv.similarityScore}% match
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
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

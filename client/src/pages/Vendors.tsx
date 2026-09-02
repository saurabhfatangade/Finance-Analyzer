import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Search } from "lucide-react";
import type { Paginated, Vendor } from "@/types/api";

export default function Vendors() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["vendors", { search: debouncedSearch, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Vendor>>("/vendors", {
        params: { search: debouncedSearch || undefined, page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const columns = 6;

  return (
    <div>
      <PageHeader title="Vendors" description="Payables, overdue invoices, and concentration by vendor." />

      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search vendors..."
          className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Vendor</th>
                <th className="px-4 py-2.5 font-medium">Total Payables</th>
                <th className="px-4 py-2.5 font-medium">Due Soon</th>
                <th className="px-4 py-2.5 font-medium">Overdue</th>
                <th className="px-4 py-2.5 font-medium">Invoice Count</th>
                <th className="px-4 py-2.5 font-medium">Risk</th>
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
                data?.items.map((v) => (
                  <tr key={v.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5">
                      <div>{v.name}</div>
                      <div className="text-xs text-muted-foreground">{v.category}</div>
                    </td>
                    <td className="px-4 py-2.5 font-medium">{formatPaise(v.totalPayables)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{v.dueSoon}</td>
                    <td className="px-4 py-2.5">
                      {v.overdue > 0 ? (
                        <span className="text-risk-critical font-medium">{v.overdue}</span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{v.invoiceCount}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={
                          v.riskScore >= 60
                            ? "text-risk-high font-medium"
                            : v.riskScore >= 30
                            ? "text-risk-medium"
                            : "text-muted-foreground"
                        }
                      >
                        {v.riskScore}
                      </span>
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

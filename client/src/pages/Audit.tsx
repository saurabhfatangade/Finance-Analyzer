import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatDateTime } from "@/utils/format";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Paginated, AuditLogEntry } from "@/types/api";

export default function Audit() {
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const debouncedAction = useDebouncedValue(action);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["audit-logs", { action: debouncedAction, entity, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<AuditLogEntry>>("/audit", {
        params: { action: debouncedAction || undefined, entity: entity || undefined, page, pageSize: 20 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const columns = 6;

  return (
    <div>
      <PageHeader
        title="Audit Log"
        description="Append-only record of every sensitive financial operation."
      />

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <input
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          placeholder="Filter by action (e.g. PAYOUT_STATUS_CHANGE)..."
          className="flex-1 max-w-sm px-3 py-1.5 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <select
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(1);
          }}
          className="text-sm rounded-md border border-border bg-background px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">All entities</option>
          <option value="AUTH">Auth</option>
          <option value="Settlement">Settlement</option>
          <option value="Payout">Payout</option>
          <option value="Decision">Decision</option>
          <option value="Approval">Approval</option>
          <option value="ReconciliationException">Reconciliation Exception</option>
        </select>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">User</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Entity</th>
                <th className="px-4 py-2.5 font-medium">Entity ID</th>
                <th className="px-4 py-2.5 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError
                  colSpan={columns}
                  message={
                    (error as any)?.response?.data?.error?.message ??
                    "Failed to load audit log. Admin, Finance Manager, or Auditor access is required."
                  }
                />
              )}
              {!isLoading && !isError && data?.items.length === 0 && <TableEmpty colSpan={columns} />}
              {!isLoading &&
                !isError &&
                data?.items.map((log) => (
                  <tr key={log.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      {log.user?.name ?? <span className="text-muted-foreground">System</span>}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{log.action}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{log.entity}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {log.entityId ? `${log.entityId.slice(0, 10)}…` : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={
                          log.result === "SUCCESS"
                            ? "text-risk-low text-xs font-medium"
                            : "text-risk-critical text-xs font-medium"
                        }
                      >
                        {log.result}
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

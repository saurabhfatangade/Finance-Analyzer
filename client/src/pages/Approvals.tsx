import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { KPICard } from "@/components/KPICard";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";
import { PaginationBar } from "@/components/PaginationBar";
import { TableLoading, TableEmpty, TableError } from "@/components/TableStates";
import { formatPaise, formatDateTime } from "@/utils/format";
import type { Paginated, Approval } from "@/types/api";

export default function Approvals() {
  const [page, setPage] = useState(1);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["approvals", { page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Approval>>("/approvals", {
        params: { status: "PENDING", page, pageSize: 15 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, action, comment }: { id: string; action: string; comment?: string }) =>
      apiClient.post(`/approvals/${id}/decide`, { action, comment }),
    onSuccess: () => {
      setActionError(null);
      setRejectingId(null);
      setComment("");
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
    },
    onError: (err: any) => {
      setActionError(err?.response?.data?.error?.message ?? "Action failed.");
    },
  });

  const columns = 7;

  return (
    <div>
      <PageHeader title="Approvals" description="Decisions awaiting sign-off before any action is taken." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <KPICard label="Pending Approvals" value={(data?.pagination.total ?? 0).toString()} />
      </div>

      {actionError && (
        <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          {actionError}
        </div>
      )}

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground border-b border-border">
                <th className="px-4 py-2.5 font-medium">Decision</th>
                <th className="px-4 py-2.5 font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Risk</th>
                <th className="px-4 py-2.5 font-medium">Required Approver</th>
                <th className="px-4 py-2.5 font-medium">Created</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading && <TableLoading colSpan={columns} />}
              {isError && (
                <TableError colSpan={columns} message={(error as any)?.response?.data?.error?.message} />
              )}
              {!isLoading && !isError && data?.items.length === 0 && (
                <TableEmpty colSpan={columns} message="No pending approvals." />
              )}
              {!isLoading &&
                !isError &&
                data?.items.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/50">
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-xs">{a.decision?.code}</div>
                      <div className="text-xs text-muted-foreground">{a.decision?.title}</div>
                    </td>
                    <td className="px-4 py-2.5 font-medium">
                      {a.decision ? formatPaise(a.decision.amount) : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      {a.decision && <SeverityBadge severity={a.decision.risk as Severity} />}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {a.requiredApproverRole.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{formatDateTime(a.createdAt)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{a.status}</td>
                    <td className="px-4 py-2.5">
                      {rejectingId === a.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            placeholder="Reason (required)"
                            className="text-xs border border-border rounded px-2 py-1 w-32"
                          />
                          <button
                            onClick={() => decideMutation.mutate({ id: a.id, action: "REJECT", comment })}
                            disabled={!comment.trim() || decideMutation.isPending}
                            className="text-xs font-medium text-risk-critical hover:underline disabled:opacity-40"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setRejectingId(null)}
                            className="text-xs text-muted-foreground hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-3">
                          <button
                            onClick={() => decideMutation.mutate({ id: a.id, action: "APPROVE" })}
                            disabled={decideMutation.isPending}
                            className="text-xs font-medium text-risk-low hover:underline disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => setRejectingId(a.id)}
                            className="text-xs font-medium text-risk-critical hover:underline"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => decideMutation.mutate({ id: a.id, action: "REQUEST_INFO" })}
                            disabled={decideMutation.isPending}
                            className="text-xs font-medium text-muted-foreground hover:underline disabled:opacity-50"
                          >
                            Request Info
                          </button>
                        </div>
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

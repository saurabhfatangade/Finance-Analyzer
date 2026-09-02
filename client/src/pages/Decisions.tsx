import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";
import { StatusPill } from "@/components/StatusPill";
import { PaginationBar } from "@/components/PaginationBar";
import { formatPaise, formatDateTime } from "@/utils/format";
import type { Paginated, Decision } from "@/types/api";

const STATUS_OPTIONS = ["", "NEW", "UNDER_REVIEW", "APPROVED", "REJECTED", "EXECUTED", "CLOSED"];

export default function Decisions() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["decisions", { status, page }],
    queryFn: async () => {
      const res = await apiClient.get<Paginated<Decision>>("/decisions", {
        params: { status: status || undefined, page, pageSize: 10 },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action, comment }: { id: string; action: string; comment?: string }) =>
      apiClient.post(`/decisions/${id}/actions`, { action, comment }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ["decisions"] });
    },
    onError: (err: any) => {
      setActionError(err?.response?.data?.error?.message ?? "Action failed.");
    },
  });

  return (
    <div>
      <PageHeader
        title="AI Decision Center"
        description="Financial events converted into actionable, approval-aware decisions."
      />

      {actionError && (
        <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2">
          {actionError}
        </div>
      )}

      <div className="flex gap-2 mb-4">
        {STATUS_OPTIONS.map((s) => (
          <button
            key={s || "ALL"}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
            className={`text-xs rounded-full border px-3 py-1 ${
              status === s ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"
            }`}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground py-10 text-center">Loading decisions…</p>}
      {isError && (
        <p className="text-sm text-red-600 py-10 text-center">
          {(error as any)?.response?.data?.error?.message ?? "Failed to load decisions."}
        </p>
      )}
      {!isLoading && !isError && data?.items.length === 0 && (
        <p className="text-sm text-muted-foreground py-10 text-center">
          No decisions yet. They're created by the AI Controller or manually from a flagged settlement/anomaly.
        </p>
      )}

      <div className="space-y-3">
        {data?.items.map((d) => {
          const expanded = expandedId === d.id;
          return (
            <div key={d.id} className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs text-muted-foreground">{d.code}</span>
                    <SeverityBadge severity={d.risk as Severity} />
                    <StatusPill status={d.status} />
                  </div>
                  <p className="font-medium text-sm">{d.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{d.problem}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-semibold">{formatPaise(d.amount)}</p>
                  <p className="text-xs text-muted-foreground">Confidence {d.confidence}%</p>
                </div>
              </div>

              <button
                onClick={() => setExpandedId(expanded ? null : d.id)}
                className="text-xs text-primary hover:underline mt-2"
              >
                {expanded ? "Hide evidence" : "Open Evidence"}
              </button>

              {expanded && (
                <div className="mt-3 pt-3 border-t border-border text-xs space-y-2">
                  <div>
                    <p className="font-medium mb-1">Evidence</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                      {d.evidence.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-medium mb-1">Recommendation</p>
                    <p className="text-muted-foreground">{d.recommendation}</p>
                  </div>
                  {d.assumptions && d.assumptions.length > 0 && (
                    <div>
                      <p className="font-medium mb-1">Assumptions</p>
                      <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                        {d.assumptions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-muted-foreground">Created {formatDateTime(d.createdAt)}</p>
                </div>
              )}

              {!["EXECUTED", "CLOSED"].includes(d.status) && (
                <div className="flex gap-3 mt-3 pt-3 border-t border-border">
                  <button
                    onClick={() => actionMutation.mutate({ id: d.id, action: "APPROVE" })}
                    disabled={actionMutation.isPending}
                    className="text-xs font-medium text-risk-low hover:underline disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => actionMutation.mutate({ id: d.id, action: "REJECT" })}
                    disabled={actionMutation.isPending}
                    className="text-xs font-medium text-risk-critical hover:underline disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => actionMutation.mutate({ id: d.id, action: "ESCALATE" })}
                    disabled={actionMutation.isPending}
                    className="text-xs font-medium text-amber-600 hover:underline disabled:opacity-50"
                  >
                    Escalate
                  </button>
                  <button
                    onClick={() => actionMutation.mutate({ id: d.id, action: "REQUEST_INFO" })}
                    disabled={actionMutation.isPending}
                    className="text-xs font-medium text-muted-foreground hover:underline disabled:opacity-50"
                  >
                    Request More Info
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {data && data.items.length > 0 && (
        <div className="mt-2">
          <PaginationBar pagination={data.pagination} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import { CheckCircle2, XCircle, AlertCircle, Save } from "lucide-react";
import { formatPaise } from "@/utils/format";

interface HealthResponse {
  status: string;
  timestamp: string;
  services: { claude: string; razorpay: string; redis: string };
}

interface ThresholdSummary {
  editable: { minLiquidityThresholdPaise: string; payoutApprovalThresholdPaise: string };
  fixed: Record<string, unknown>;
}

const ROLE_DESCRIPTIONS: { role: string; description: string }[] = [
  { role: "ADMIN", description: "Full access to every module and action." },
  { role: "FINANCE_MANAGER", description: "View, analyze, approve/reject decisions and payouts, view audit logs, generate reports." },
  { role: "FINANCE_ANALYST", description: "View, analyze, create investigations/decisions. Cannot execute sensitive actions (approve/reject)." },
  { role: "OPERATIONS", description: "View operational financial events, investigate, manage operational workflows." },
  { role: "AUDITOR", description: "Read-only access to financial data and audit trails." },
  { role: "VIEWER", description: "Dashboard and read-only views only." },
];

function StatusRow({ label, status }: { label: string; status: string }) {
  const isGood = status === "configured" || status === "ready";
  const isWarning = status.includes("not_configured") || status === "connecting" || status === "close";
  const Icon = isGood ? CheckCircle2 : isWarning ? AlertCircle : XCircle;
  const color = isGood ? "text-risk-low" : isWarning ? "text-risk-medium" : "text-risk-critical";
  return (
    <div className="flex items-center justify-between py-2 border-b border-border last:border-0">
      <span className="text-sm">{label}</span>
      <span className={`flex items-center gap-1.5 text-xs font-medium ${color}`}>
        <Icon size={14} />
        {status}
      </span>
    </div>
  );
}

function ThresholdsCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === "ADMIN";

  const { data, isLoading } = useQuery({
    queryKey: ["settings-thresholds"],
    queryFn: async () => (await apiClient.get<ThresholdSummary>("/settings/thresholds")).data,
  });

  const [minLiquidityRupees, setMinLiquidityRupees] = useState<number | "">("");
  const [payoutApprovalRupees, setPayoutApprovalRupees] = useState<number | "">("");
  const [saved, setSaved] = useState(false);

  const currentMinLiquidity = data ? Number(data.editable.minLiquidityThresholdPaise) / 100 : undefined;
  const currentPayoutApproval = data ? Number(data.editable.payoutApprovalThresholdPaise) / 100 : undefined;

  const mutation = useMutation({
    mutationFn: async () =>
      apiClient.put("/settings/thresholds", {
        ...(minLiquidityRupees !== "" ? { minLiquidityThresholdRupees: minLiquidityRupees } : {}),
        ...(payoutApprovalRupees !== "" ? { payoutApprovalThresholdRupees: payoutApprovalRupees } : {}),
      }),
    onSuccess: () => {
      setSaved(true);
      setMinLiquidityRupees("");
      setPayoutApprovalRupees("");
      queryClient.invalidateQueries({ queryKey: ["settings-thresholds"] });
      setTimeout(() => setSaved(false), 3000);
    },
  });

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <p className="text-sm font-medium mb-3">Financial & Approval Thresholds</p>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Loading...</p>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span>
              <span className="font-medium">Minimum liquidity threshold</span>
              <span className="text-muted-foreground"> — currently {formatPaise(data?.editable.minLiquidityThresholdPaise ?? "0")}</span>
            </span>
            {isAdmin && (
              <input
                type="number"
                placeholder={currentMinLiquidity?.toString()}
                value={minLiquidityRupees}
                onChange={(e) => setMinLiquidityRupees(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-32 px-2 py-1 text-xs rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
              />
            )}
          </div>

          <div className="flex items-center justify-between">
            <span>
              <span className="font-medium">Payout approval threshold</span>
              <span className="text-muted-foreground"> — currently {formatPaise(data?.editable.payoutApprovalThresholdPaise ?? "0")}</span>
            </span>
            {isAdmin && (
              <input
                type="number"
                placeholder={currentPayoutApproval?.toString()}
                value={payoutApprovalRupees}
                onChange={(e) => setPayoutApprovalRupees(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-32 px-2 py-1 text-xs rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
              />
            )}
          </div>

          {isAdmin ? (
            <button
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending || (minLiquidityRupees === "" && payoutApprovalRupees === "")}
              className="flex items-center gap-1.5 text-xs font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:opacity-90 disabled:opacity-50 mt-1"
            >
              <Save size={13} />
              {mutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          ) : (
            <p className="text-[11px] text-muted-foreground">Only Admins can edit these values.</p>
          )}

          {saved && <p className="text-[11px] text-risk-low">Saved. New payouts and forecasts will use the updated value.</p>}
          {mutation.isError && (
            <p className="text-[11px] text-risk-critical">
              {(mutation.error as any)?.response?.data?.error?.message ?? "Failed to save."}
            </p>
          )}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground mt-3 pt-3 border-t border-border">
        Note: the payout approval threshold only affects payouts created after this change — it doesn't
        retroactively change whether an existing payout requires approval.
      </p>
    </div>
  );
}

export default function Settings() {
  const { user } = useAuth();

  const { data: health, isLoading } = useQuery({
    queryKey: ["settings-health"],
    queryFn: async () => (await apiClient.get<HealthResponse>("/health")).data,
    refetchInterval: 30_000,
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Profile, roles, thresholds, and system health." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-3">Profile</p>
          {user ? (
            <div className="text-sm space-y-1.5">
              <p><span className="text-muted-foreground">Name:</span> {user.name}</p>
              <p><span className="text-muted-foreground">Email:</span> {user.email}</p>
              <p><span className="text-muted-foreground">Role:</span> {user.role.replace(/_/g, " ")}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not signed in.</p>
          )}
        </div>

        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-3">System Health</p>
          {isLoading && <p className="text-sm text-muted-foreground">Checking...</p>}
          {health && (
            <div>
              <StatusRow label="AI Controller (Claude)" status={health.services.claude} />
              <StatusRow label="Razorpay Integration" status={health.services.razorpay} />
              <StatusRow label="Redis / Background Jobs" status={health.services.redis} />
            </div>
          )}
          <p className="text-[11px] text-muted-foreground mt-3">
            When Claude or Razorpay show "not configured", the app runs on synthetic data and the AI
            Controller is disabled — nothing is faked in their place.
          </p>
        </div>

        <div className="bg-card border border-border rounded-lg p-5">
          <p className="text-sm font-medium mb-3">Roles & Permissions</p>
          <div className="space-y-2.5">
            {ROLE_DESCRIPTIONS.map((r) => (
              <div key={r.role} className="text-xs">
                <span className="font-medium">{r.role.replace(/_/g, " ")}</span>
                <span className="text-muted-foreground"> — {r.description}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">
            Enforced server-side on every request. This list is informational — the backend never
            relies on frontend checks for authorization.
          </p>
        </div>

        <ThresholdsCard />
      </div>

      <div className="bg-card border border-border rounded-lg p-5">
        <p className="text-sm font-medium mb-2">Fixed thresholds (not yet editable)</p>
        <div className="space-y-1.5 text-xs">
          <p><span className="font-medium">Decision approval routing:</span> CRITICAL risk → Admin; all other risk levels → Finance Manager</p>
          <p><span className="font-medium">Settlement date tolerance:</span> ±2 days</p>
          <p><span className="font-medium">Refund spike threshold:</span> &gt;130% of 30-day baseline</p>
          <p><span className="font-medium">Dispute risk threshold:</span> &gt;2× historical baseline rate</p>
          <p><span className="font-medium">Duplicate invoice threshold:</span> ≥90% similarity</p>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-5">
        <p className="text-sm font-medium mb-2">Not yet implemented</p>
        <p className="text-xs text-muted-foreground">
          Data import (CSV/XLSX upload UI), notification preferences, and PDF report export are not
          built in this version. The backend CSV/XLSX-friendly data model exists, but the upload
          workflow itself has not been wired up yet.
        </p>
      </div>
    </div>
  );
}

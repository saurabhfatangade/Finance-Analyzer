import { prisma } from "../config/prisma.js";
import { getCashFlowForecast } from "./cashFlowService.js";
import { getReconciliationDashboard } from "./reconciliationService.js";
import { getRefundSummary } from "./refundService.js";
import { getDisputeSummary } from "./disputeService.js";
import { getRiskSummary } from "./riskService.js";

/**
 * Assembles the "Daily Finance Controller Report" structure from product
 * spec §23/§49: every section is pulled from the same services the rest of
 * the app already uses, so the report can never drift from what the
 * dashboard shows.
 */
export async function generateDailyReport(generatedById: string | null) {
  const now = new Date();
  const periodStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [cashFlow, reconciliation, refunds, disputes, risk, pendingApprovals, openDecisions] = await Promise.all([
    getCashFlowForecast(),
    getReconciliationDashboard(),
    getRefundSummary(),
    getDisputeSummary(),
    getRiskSummary(),
    prisma.approval.count({ where: { status: "PENDING" } }),
    prisma.decision.count({ where: { status: { in: ["NEW", "UNDER_REVIEW"] } } }),
  ]);

  const data = {
    executiveSummary: {
      overallRisk: risk.overallScore,
      liquidityRisk: cashFlow.liquidityRisk,
      openDecisions,
      pendingApprovals,
    },
    liquidity: {
      current: cashFlow.currentLiquidity,
      forecast: cashFlow.forecast,
      minimumProjected: cashFlow.minimumProjected,
    },
    settlementHealth: {
      matchedPct: reconciliation.matchedPct,
      openExceptions: reconciliation.openExceptions,
      criticalExceptions: reconciliation.criticalExceptions,
    },
    refundExposure: refunds,
    disputeExposure: disputes,
    payoutExposure: {
      // Deliberately scoped to what's cheap to compute here; the Payouts
      // page has the full breakdown.
      scheduledAmount: cashFlow.breakdown.payouts,
    },
    topRisks: risk.categories.filter((c: { score: number }) => c.score >= 60),
    pendingDecisions: openDecisions,
    auditSummary: { generatedAt: now.toISOString() },
  };

  const report = await prisma.report.create({
    data: {
      type: "DAILY_FINANCE",
      generatedById: generatedById ?? undefined,
      periodStart,
      periodEnd: now,
      data,
    },
  });

  return report;
}

export async function listReports(page: number, pageSize: number) {
  const [items, total] = await Promise.all([
    prisma.report.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.report.count(),
  ]);
  return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

export async function getReportById(id: string) {
  return prisma.report.findUnique({ where: { id } });
}

/**
 * Minimal CSV export for a list of plain objects. Used for "Export CSV" on
 * the Reports page. PDF generation ("Download PDF") is not implemented in
 * this phase — it needs a proper PDF layout pass, not a quick add-on here.
 */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}

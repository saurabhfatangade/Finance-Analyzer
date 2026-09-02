import type Anthropic from "@anthropic-ai/sdk";
import * as paymentService from "../services/paymentService.js";
import * as settlementService from "../services/settlementService.js";
import * as reconciliationService from "../services/reconciliationService.js";
import * as refundService from "../services/refundService.js";
import * as disputeService from "../services/disputeService.js";
import * as payoutService from "../services/payoutService.js";
import * as vendorService from "../services/vendorService.js";
import * as merchantService from "../services/merchantService.js";
import * as riskService from "../services/riskService.js";
import * as decisionService from "../services/decisionService.js";
import * as approvalService from "../services/approvalService.js";
import * as reportService from "../services/reportService.js";
import { getCashFlowForecast } from "../services/cashFlowService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { createDecisionSchema } from "../validators/decision.validators.js";
import type { AuthenticatedUser } from "../types/express.js";

/**
 * Every tool here does exactly one thing: fetch or write verified data
 * through the same services the REST API uses. The AI never computes a
 * number itself — per product spec §32, Claude is the reasoning and
 * explanation layer, not the financial database or calculator.
 */

export interface ToolContext {
  actor: AuthenticatedUser;
}

type ToolExecutor = (input: any, context: ToolContext) => Promise<unknown>;

/**
 * AI tools that write data (create_financial_decision, request_human_approval)
 * must respect the same RBAC boundaries as their REST equivalents. Without
 * this, a VIEWER or AUDITOR - who should be strictly read-only - could ask
 * the AI Controller to do something the UI and REST API both correctly
 * block them from doing directly.
 */
function requireRole(context: ToolContext, allowed: string[], action: string) {
  if (!allowed.includes(context.actor.role)) {
    throw new Error(
      `Your role (${context.actor.role}) is not permitted to ${action}. This requires one of: ${allowed.join(", ")}.`
    );
  }
}

export const AI_TOOLS: Anthropic.Tool[] = [
  {
    name: "get_cash_position",
    description: "Get the current cash/liquidity position, computed from actual bank transaction history.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_cash_forecast",
    description:
      "Get the full 30-day cash flow forecast, including the 1/3/7/30-day projections, minimum projected liquidity, and the breakdown of expected settlements, receivables, refunds, payouts, vendor payments, and operating outflows.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_transactions",
    description: "Search payment transactions with optional filters.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: "e.g. CAPTURED, FAILED, REFUNDED" },
        merchantId: { type: "string" },
        limit: { type: "number", description: "Max results, default 10" },
      },
    },
  },
  {
    name: "get_transaction_details",
    description: "Get full details for a single payment, including its refunds, disputes, and settlement items.",
    input_schema: {
      type: "object",
      properties: { paymentId: { type: "string" } },
      required: ["paymentId"],
    },
  },
  {
    name: "get_settlements",
    description: "Search settlements with optional filters.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: "e.g. PENDING, DELAYED, MISMATCHED, COMPLETED" },
        merchantId: { type: "string" },
        limit: { type: "number", description: "Max results, default 10" },
      },
    },
  },
  {
    name: "get_settlement_exceptions",
    description: "Get open reconciliation exceptions (timing mismatches, amount mismatches, missing settlements, duplicates).",
    input_schema: {
      type: "object",
      properties: {
        severity: { type: "string", description: "LOW, MEDIUM, HIGH, or CRITICAL" },
        limit: { type: "number", description: "Max results, default 10" },
      },
    },
  },
  {
    name: "get_reconciliation_exceptions",
    description: "Alias of get_settlement_exceptions.",
    input_schema: {
      type: "object",
      properties: {
        severity: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_refund_summary",
    description: "Get refund volume, count, rate, and whether a refund spike is currently detected vs. the 30-day baseline.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_dispute_summary",
    description: "Get dispute volume, exposure, and whether the dispute rate is elevated vs. the historical baseline.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_vendor_liabilities",
    description: "Get total outstanding vendor payables, overdue invoice count, and the top vendors by exposure.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_payout_queue",
    description: "Search the payout queue with optional filters.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: "e.g. SCHEDULED, ON_HOLD, PROCESSING" },
        limit: { type: "number", description: "Max results, default 10" },
      },
    },
  },
  {
    name: "get_merchant_risk",
    description: "Get a specific merchant's risk score, payment/dispute/refund counts, and dispute exposure.",
    input_schema: {
      type: "object",
      properties: { merchantId: { type: "string" } },
      required: ["merchantId"],
    },
  },
  {
    name: "get_risk_summary",
    description: "Get the overall deterministic risk score and per-category breakdown (liquidity, settlement, refund, dispute, payout, vendor, operational).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "create_financial_decision",
    description:
      "Create a financial decision for human review. Only call this when you have verified evidence for a real problem. This never executes any action by itself — it always requires human approval afterward.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        problem: { type: "string" },
        amountRupees: { type: "number" },
        risk: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
        confidence: { type: "number", description: "0-100" },
        evidence: { type: "array", items: { type: "string" } },
        recommendation: { type: "string" },
        assumptions: { type: "array", items: { type: "string" } },
        requiresApproval: { type: "boolean" },
      },
      required: ["title", "problem", "amountRupees", "risk", "confidence", "evidence", "recommendation"],
    },
  },
  {
    name: "request_human_approval",
    description: "Ensure a pending approval exists for a given decision ID. Does not approve or reject anything itself.",
    input_schema: {
      type: "object",
      properties: { decisionId: { type: "string" } },
      required: ["decisionId"],
    },
  },
  {
    name: "generate_finance_report",
    description: "Generate the daily finance controller report snapshot from current verified data.",
    input_schema: { type: "object", properties: {} },
  },
];

export const TOOL_EXECUTORS: Record<string, ToolExecutor> = {
  get_cash_position: async () => {
    const forecast = await getCashFlowForecast();
    return { currentLiquidity: forecast.currentLiquidity, asOf: forecast.asOf };
  },
  get_cash_forecast: async () => getCashFlowForecast(),
  get_transactions: async (input) =>
    paymentService.listPayments({
      page: 1,
      pageSize: Math.min(input?.limit ?? 10, 50),
      status: input?.status,
      merchantId: input?.merchantId,
    } as any),
  get_transaction_details: async (input) => {
    if (!input?.paymentId) throw new Error("paymentId is required");
    return paymentService.getPaymentById(input.paymentId);
  },
  get_settlements: async (input) =>
    settlementService.listSettlements({
      page: 1,
      pageSize: Math.min(input?.limit ?? 10, 50),
      status: input?.status,
      merchantId: input?.merchantId,
    } as any),
  get_settlement_exceptions: async (input) =>
    reconciliationService.listExceptions({
      page: 1,
      pageSize: Math.min(input?.limit ?? 10, 50),
      severity: input?.severity,
    } as any),
  get_reconciliation_exceptions: async (input) =>
    reconciliationService.listExceptions({
      page: 1,
      pageSize: Math.min(input?.limit ?? 10, 50),
      severity: input?.severity,
    } as any),
  get_refund_summary: async () => refundService.getRefundSummary(),
  get_dispute_summary: async () => disputeService.getDisputeSummary(),
  get_vendor_liabilities: async () => vendorService.getVendorLiabilitiesSummary(),
  get_payout_queue: async (input) =>
    payoutService.listPayouts({
      page: 1,
      pageSize: Math.min(input?.limit ?? 10, 50),
      status: input?.status,
    } as any),
  get_merchant_risk: async (input) => {
    if (!input?.merchantId) throw new Error("merchantId is required");
    return merchantService.getMerchantRiskSummary(input.merchantId);
  },
  get_risk_summary: async () => riskService.getRiskSummary(),
  create_financial_decision: async (input, context) => {
    requireRole(context, ["ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST"], "create a financial decision");
    const parsed = createDecisionSchema.parse({ ...input, requiresApproval: input?.requiresApproval ?? true });
    const decision = await decisionService.createDecision(parsed);
    return { id: decision.id, code: decision.code, status: decision.status };
  },
  request_human_approval: async (input, context) => {
    requireRole(context, ["ADMIN", "FINANCE_MANAGER", "FINANCE_ANALYST"], "request a human approval");
    if (!input?.decisionId) throw new Error("decisionId is required");
    const decision = await decisionService.getDecisionById(input.decisionId);
    if (!decision) throw new Error("Decision not found");
    const existingPending = decision.approvals?.find((a: { status: string }) => a.status === "PENDING");
    if (existingPending) return { approvalId: existingPending.id, status: "PENDING", created: false };
    const approval = await approvalService.createApprovalForDecision(input.decisionId, decision.risk);
    return { approvalId: approval.id, status: approval.status, created: true };
  },
  generate_finance_report: async (_input, context) => {
    const report = await reportService.generateDailyReport(context.actor.id);
    return { id: report.id, type: report.type, createdAt: report.createdAt };
  },
};

export async function executeTool(name: string, input: unknown, context: ToolContext): Promise<unknown> {
  const executor = TOOL_EXECUTORS[name];
  if (!executor) {
    return { error: `Unknown tool: ${name}` };
  }
  try {
    const result = await executor(input, context);
    return serializeBigInts(result as any);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

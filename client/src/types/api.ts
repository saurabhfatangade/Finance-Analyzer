export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export interface MerchantRef {
  id: string;
  name: string;
  category?: string | null;
  riskScore?: number;
}

export interface Payment {
  id: string;
  razorpayPaymentId: string | null;
  merchantId: string;
  merchant?: MerchantRef;
  amount: string;
  currency: string;
  method: string;
  status: string;
  riskScore: number;
  createdAt: string;
  settledAt: string | null;
}

export interface Settlement {
  id: string;
  merchantId: string;
  merchant?: MerchantRef;
  expectedAmount: string;
  actualAmount: string;
  difference: string;
  expectedDate: string;
  actualDate: string | null;
  status: string;
  delayDays: number | null;
  createdAt: string;
}

export interface Refund {
  id: string;
  paymentId: string;
  merchantId: string;
  merchant?: MerchantRef;
  payment?: { id: string; amount: string; method: string };
  amount: string;
  reason: string | null;
  status: string;
  createdAt: string;
}

export interface RefundSummary {
  totalCount: number;
  totalAmount: string;
  pendingCount: number;
  largeRefundsCount: number;
  last7dCount: number;
  baselineDailyAvg: number;
  currentDailyRate: number;
  pctOfBaseline: number;
  isSpike: boolean;
}

export interface Dispute {
  id: string;
  paymentId: string;
  merchantId: string;
  merchant?: MerchantRef;
  payment?: { id: string; amount: string; method: string };
  amount: string;
  reason: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface DisputeSummary {
  totalDisputes: number;
  totalAmount: string;
  openCount: number;
  exposureAmount: string;
  highRiskMerchantCount: number;
  currentRatePct: number;
  baselineRatePct: number;
  growthMultiple: number | null;
  isElevatedRisk: boolean;
}

export interface Payout {
  id: string;
  recipient: string;
  amount: string;
  purpose: string | null;
  scheduledAt: string;
  status: string;
  requiresApproval: boolean;
  createdAt: string;
}

export interface CashFlowForecast {
  asOf: string;
  currentLiquidity: string;
  forecast: { day1: string; day3: string; day7: string; day30: string };
  minimumProjected: string;
  minimumProjectedDay: number;
  liquidityRisk: boolean;
  threshold: string;
  breakdown: {
    expectedSettlements: string;
    expectedReceivables: string;
    approvedRefunds: string;
    payouts: string;
    vendorPayments: string;
    operatingOutflows: string;
  };
  actualSeries: { day: number; date: string; actual: string }[];
  forecastSeries: { day: number; date: string; projected: string }[];
}
export interface RiskCategoryResult {
  category: string;
  score: number;
  band: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  trend: string;
  factors: Record<string, unknown>;
  asOf: string | null;
}

export interface RiskSummary {
  overallScore: number;
  overallBand: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  categories: RiskCategoryResult[];
}

export interface Anomaly {
  id: string;
  type: string;
  score: number;
  severity: string;
  evidence: Record<string, unknown>;
  financialImpact: string;
  status: string;
  settlementId: string | null;
  createdAt: string;
}

export interface ReconciliationDashboard {
  totalRecords: number;
  matchedCount: number;
  matchedPct: number;
  unmatchedValue: string;
  openExceptions: number;
  criticalExceptions: number;
  avgResolutionHours: number | null;
  breakdown: { type: string; count: number }[];
}

export interface ReconciliationException {
  id: string;
  type: string;
  paymentId: string | null;
  settlementId: string | null;
  amount: string;
  merchantId: string | null;
  severity: string;
  ageInDays: number;
  recommendedAction: string | null;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface Vendor {
  id: string;
  name: string;
  email: string | null;
  category: string | null;
  riskScore: number;
  createdAt: string;
  totalPayables: string;
  dueSoon: number;
  overdue: number;
  invoiceCount: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  vendorId: string;
  vendor?: { id: string; name: string };
  amount: string;
  issueDate: string;
  dueDate: string;
  status: string;
  description: string | null;
  similarityScore: number | null;
  duplicateOfId: string | null;
  createdAt: string;
}

export interface Decision {
  id: string;
  code: string;
  title: string;
  problem: string;
  amount: string;
  risk: string;
  confidence: number;
  evidence: string[];
  recommendation: string;
  assumptions: string[] | null;
  requiresApproval: boolean;
  status: string;
  createdAt: string;
  closedAt: string | null;
}

export interface Approval {
  id: string;
  decisionId: string | null;
  decision?: { id: string; code: string; title: string; amount: string; risk: string; status: string };
  requiredApproverRole: string;
  status: string;
  approver?: { name: string; role: string } | null;
  comment: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface CashFlowForecast {
  asOf: string;
  currentLiquidity: string;
  forecast: { day1: string; day3: string; day7: string; day30: string };
  minimumProjected: string;
  minimumProjectedDay: number;
  liquidityRisk: boolean;
  threshold: string;
  breakdown: {
    expectedSettlements: string;
    expectedReceivables: string;
    approvedRefunds: string;
    payouts: string;
    vendorPayments: string;
    operatingOutflows: string;
  };
  forecastSeries: { day: number; date: string; projected: string }[];
  actualSeries: { day: number; date: string; actual: string }[];
}

export interface ScenarioResult {
  baseline: { day1: string; day3: string; day7: string; day30: string; minimumProjected: string };
  scenario: { day1: string; day3: string; day7: string; day30: string; minimumProjected: string };
  difference: { day1: string; day3: string; day7: string; day30: string; minimumProjected: string };
  risk: boolean;
  threshold: string;
  recommendation: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  user?: { name: string; email: string } | null;
  role: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  previousState: unknown;
  newState: unknown;
  decisionId: string | null;
  ip: string | null;
  result: string;
  createdAt: string;
}

export interface Report {
  id: string;
  type: string;
  generatedById: string | null;
  periodStart: string;
  periodEnd: string;
  data: {
    executiveSummary: { overallRisk: number; liquidityRisk: boolean; openDecisions: number; pendingApprovals: number };
    liquidity: { current: string; forecast: Record<string, string>; minimumProjected: string };
    settlementHealth: { matchedPct: number; openExceptions: number; criticalExceptions: number };
    refundExposure: Record<string, unknown>;
    disputeExposure: Record<string, unknown>;
    payoutExposure: { scheduledAmount: string };
    topRisks: { category: string; score: number }[];
    pendingDecisions: number;
    auditSummary: { generatedAt: string };
  };
  createdAt: string;
}

export interface AIToolCall {
  id: string;
  toolName: string;
  input: unknown;
  output: unknown;
}

export interface AIChatResponse {
  conversationId: string;
  message: string;
  toolCalls: { toolName: string; input: unknown; output: unknown }[];
}

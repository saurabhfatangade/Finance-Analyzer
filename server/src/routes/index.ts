import { Router } from "express";
import { healthRouter } from "./health.routes.js";
import { authRouter } from "./auth.routes.js";
import { financialEventRouter } from "./financialEvent.routes.js";
import { paymentRouter } from "./payment.routes.js";
import { settlementRouter } from "./settlement.routes.js";
import { refundRouter } from "./refund.routes.js";
import { disputeRouter } from "./dispute.routes.js";
import { payoutRouter } from "./payout.routes.js";
import { reconciliationRouter } from "./reconciliation.routes.js";
import { cashFlowRouter } from "./cashFlow.routes.js";
import { riskRouter, anomalyRouter } from "./risk.routes.js";
import { vendorRouter } from "./vendor.routes.js";
import { invoiceRouter } from "./invoice.routes.js";
import { decisionRouter } from "./decision.routes.js";
import { approvalRouter } from "./approval.routes.js";
import { aiRouter } from "./ai.routes.js";
import { reportRouter } from "./report.routes.js";
import { auditRouter } from "./audit.routes.js";
import { scenarioRouter } from "./scenario.routes.js";
import { settingsRouter } from "./settings.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/financial-events", financialEventRouter);
apiRouter.use("/payments", paymentRouter);
apiRouter.use("/settlements", settlementRouter);
apiRouter.use("/refunds", refundRouter);
apiRouter.use("/disputes", disputeRouter);
apiRouter.use("/payouts", payoutRouter);
apiRouter.use("/reconciliation", reconciliationRouter);
apiRouter.use("/cash-flow", cashFlowRouter);
apiRouter.use("/risk", riskRouter);
apiRouter.use("/anomalies", anomalyRouter);
apiRouter.use("/vendors", vendorRouter);
apiRouter.use("/invoices", invoiceRouter);
apiRouter.use("/decisions", decisionRouter);
apiRouter.use("/approvals", approvalRouter);
apiRouter.use("/ai", aiRouter);
apiRouter.use("/reports", reportRouter);
apiRouter.use("/audit", auditRouter);
apiRouter.use("/scenario", scenarioRouter);
apiRouter.use("/settings", settingsRouter);

// Webhook route is mounted separately in index.ts (before JSON body
// parsing, so Razorpay's raw body is available for signature verification).

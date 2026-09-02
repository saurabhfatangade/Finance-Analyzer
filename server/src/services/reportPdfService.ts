import PDFDocument from "pdfkit";
import { paiseToRupees } from "../financial-engine/normalize.js";

function formatRupees(paise: string | number): string {
  const rupees = typeof paise === "string" ? paiseToRupees(BigInt(paise)) : paise;
  // pdfkit's standard PDF fonts (Helvetica etc.) only support WinAnsiEncoding,
  // not the ₹ Unicode glyph - it renders as garbled characters. "Rs." is the
  // correct fix for this font, not a placeholder; embedding a Unicode font
  // just for one symbol isn't worth the added binary dependency.
  return `Rs. ${rupees.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

interface ReportData {
  executiveSummary: { overallRisk: number; liquidityRisk: boolean; openDecisions: number; pendingApprovals: number };
  liquidity: { current: string; forecast: Record<string, string>; minimumProjected: string };
  settlementHealth: { matchedPct: number; openExceptions: number; criticalExceptions: number };
  refundExposure: Record<string, unknown>;
  disputeExposure: Record<string, unknown>;
  payoutExposure: { scheduledAmount: string };
  topRisks: { category: string; score: number }[];
  pendingDecisions: number;
  auditSummary: { generatedAt: string };
}

/**
 * Renders the Daily Finance Report as a PDF buffer. pdfkit streams pages
 * rather than building a DOM, so this collects chunks into a Buffer that
 * the controller can send directly as a download - no temp files, no
 * headless browser.
 */
export function generateReportPdf(report: { id: string; type: string; periodStart: Date; periodEnd: Date; data: ReportData }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const { data } = report;

    // Header
    doc.fontSize(20).font("Helvetica-Bold").text("AI Finance Controller", { align: "left" });
    doc.fontSize(14).font("Helvetica").fillColor("#555").text("Daily Finance Controller Report");
    doc
      .fontSize(9)
      .fillColor("#888")
      .text(
        `Period: ${report.periodStart.toISOString().slice(0, 10)} to ${report.periodEnd.toISOString().slice(0, 10)} · Generated ${new Date(
          data.auditSummary.generatedAt
        ).toLocaleString("en-IN")}`
      );
    doc.moveDown(1.2);
    doc.strokeColor("#ddd").moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(1);

    const section = (title: string) => {
      doc.moveDown(0.6);
      doc.fontSize(13).fillColor("#111").font("Helvetica-Bold").text(title);
      doc.moveDown(0.3);
      doc.font("Helvetica").fontSize(10).fillColor("#333");
    };

    const row = (label: string, value: string) => {
      doc.text(`${label}: `, { continued: true }).font("Helvetica-Bold").text(value).font("Helvetica");
    };

    section("Executive Summary");
    row("Overall Risk Score", `${data.executiveSummary.overallRisk}/100`);
    row("Liquidity Risk", data.executiveSummary.liquidityRisk ? "YES - below threshold" : "No");
    row("Open Decisions", String(data.executiveSummary.openDecisions));
    row("Pending Approvals", String(data.executiveSummary.pendingApprovals));

    section("Liquidity");
    row("Current Liquidity", formatRupees(data.liquidity.current));
    row("1-Day Projected", formatRupees(data.liquidity.forecast.day1 ?? "0"));
    row("7-Day Projected", formatRupees(data.liquidity.forecast.day7 ?? "0"));
    row("30-Day Projected", formatRupees(data.liquidity.forecast.day30 ?? "0"));
    row("30-Day Minimum Projected", formatRupees(data.liquidity.minimumProjected));

    section("Settlement Health");
    row("Matched", `${data.settlementHealth.matchedPct}%`);
    row("Open Exceptions", String(data.settlementHealth.openExceptions));
    row("Critical Exceptions", String(data.settlementHealth.criticalExceptions));

    section("Payout Exposure");
    row("Scheduled (30-day)", formatRupees(data.payoutExposure.scheduledAmount));

    if (data.topRisks.length > 0) {
      section("Top Risks (score 60+)");
      for (const r of data.topRisks) {
        row(r.category, `${r.score}/100`);
      }
    }

    doc.moveDown(1.5);
    doc
      .fontSize(8)
      .fillColor("#999")
      .text(
        "This report reflects data available at generation time. All figures are computed by the backend's " +
          "deterministic financial engines; nothing in this document is AI-generated.",
        { width: 495 }
      );

    doc.end();
  });
}

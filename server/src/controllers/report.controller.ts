import type { Request, Response, NextFunction } from "express";
import * as reportService from "../services/reportService.js";
import { generateReportPdf } from "../services/reportPdfService.js";
import { serializeBigInts } from "../utils/serialization.js";
import { AppError } from "../middleware/errorHandler.js";

export async function generateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const report = await reportService.generateDailyReport(req.user?.id ?? null);
    res.status(201).json(serializeBigInts({ report }));
  } catch (err) {
    next(err);
  }
}

export async function listHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Number(req.query.page ?? 1);
    const pageSize = Math.min(Number(req.query.pageSize ?? 20), 100);
    const result = await reportService.listReports(page, pageSize);
    res.json(serializeBigInts(result));
  } catch (err) {
    next(err);
  }
}

export async function getHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const report = await reportService.getReportById(req.params.id);
    if (!report) throw new AppError("Report not found", 404);
    res.json(serializeBigInts({ report }));
  } catch (err) {
    next(err);
  }
}

export async function getPdfHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const report = await reportService.getReportById(req.params.id);
    if (!report) throw new AppError("Report not found", 404);

    const pdfBuffer = await generateReportPdf({
      id: report.id,
      type: report.type,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
      data: report.data as any,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="finance-report-${report.periodEnd.toISOString().slice(0, 10)}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

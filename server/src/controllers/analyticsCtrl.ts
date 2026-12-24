import { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  buildCsvBuffer,
  buildPdfBuffer,
  DateRange,
  generateExportData,
  getDashboardAnalytics,
  getProductAnalytics,
} from '../services/reportSvc.js';

export async function dashboardAnalytics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const range = (String(req.query.range || 'week') as DateRange);
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;

    const data = await getDashboardAnalytics(range, from, to);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function productAnalytics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deadStockDays = Math.max(1, Number(req.query.deadStockDays || 30));
    const expiryDays = Math.max(1, Number(req.query.expiryDays || 14));

    const data = await getProductAnalytics(deadStockDays, expiryDays);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function exportReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const type = String(req.query.type || 'sales') as 'sales' | 'inventory' | 'slow_moving';
    const format = String(req.query.format || 'csv') as 'csv' | 'pdf';
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;

    if (!['sales', 'inventory', 'slow_moving'].includes(type)) {
      throw new AppError(400, 'Invalid report type');
    }
    if (!['csv', 'pdf'].includes(format)) {
      throw new AppError(400, 'Invalid export format');
    }

    const { title, columns, rows } = await generateExportData(type, from, to);
    const filename = `retailflow_${type}_${new Date().toISOString().slice(0, 10)}.${format}`;

    if (format === 'csv') {
      const buffer = buildCsvBuffer(columns, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
      return;
    }

    const pdfBuffer = await buildPdfBuffer(title, columns, rows);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

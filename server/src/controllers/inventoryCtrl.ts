import { NextFunction, Request, Response } from 'express';
import { query } from '../config/db.js';
import { getActiveAlerts } from '../services/alertEngine.js';
import { processAdjustment, processStockIn } from '../services/stockTxSvc.js';
import { adjustmentSchema, stockInSchema } from '../validation/schemas.js';

export async function stockIn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = stockInSchema.parse(req.body);
    const result = await processStockIn({
      user_id: req.user!.user_id,
      product_id: data.product_id,
      quantity: data.quantity,
      reason: data.reason,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function adjustStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = adjustmentSchema.parse(req.body);
    const result = await processAdjustment({
      user_id: req.user!.user_id,
      product_id: data.product_id,
      adjustment_type: data.adjustment_type,
      quantity: data.quantity,
      reason: data.reason,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const productId = req.query.product_id ? Number(req.query.product_id) : null;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const offset = (page - 1) * limit;

    const where = productId ? 'WHERE m.product_id = $3' : '';
    const params = productId ? [limit, offset, productId] : [limit, offset];

    const result = await query(
      `SELECT
         m.movement_id,
         m.product_id,
         p.name AS product_name,
         p.sku,
         m.user_id,
         u.full_name AS user_name,
         m.movement_type,
         m.qty_change,
         m.reason,
         m.created_at
       FROM stock_movements m
       JOIN products p ON p.product_id = m.product_id
       JOIN users u ON u.user_id = m.user_id
       ${where}
       ORDER BY m.created_at DESC, m.movement_id DESC
       LIMIT $1 OFFSET $2`,
      params
    );

    const countRes = await query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM stock_movements m ${productId ? 'WHERE m.product_id = $1' : ''}`,
      productId ? [productId] : []
    );

    res.json({
      movements: result.rows,
      pagination: {
        page,
        limit,
        total: Number(countRes.rows[0]?.total ?? 0),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listAlerts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const warningDays = Math.max(1, Number(req.query.warningDays || 14));
    const alerts = await getActiveAlerts(warningDays);
    res.json(alerts);
  } catch (err) {
    next(err);
  }
}

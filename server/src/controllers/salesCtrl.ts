import { NextFunction, Request, Response } from 'express';
import { query } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { processSale } from '../services/stockTxSvc.js';
import { createSaleSchema } from '../validation/schemas.js';

export async function createSale(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = createSaleSchema.parse(req.body);
    const receipt = await processSale({
      cashier_id: req.user!.user_id,
      cashier_name: req.user!.full_name,
      items: data.items,
      discount_amount: data.discount_amount,
      payment_method: data.payment_method,
    });
    res.status(201).json({ sale: receipt });
  } catch (err) {
    next(err);
  }
}

export async function listSales(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const result = await query(
      `SELECT
         s.sale_id,
         'RCP-' || LPAD(s.sale_id::text, 6, '0') AS receipt_number,
         s.cashier_id,
         u.full_name AS cashier_name,
         s.payment_method,
         s.discount_amount,
         s.total_amount,
         s.created_at
       FROM sales s
       JOIN users u ON u.user_id = s.cashier_id
       ORDER BY s.created_at DESC, s.sale_id DESC
       LIMIT $1`,
      [limit]
    );
    res.json({ sales: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function getSaleById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const saleId = Number(req.params.id);
    if (!Number.isInteger(saleId) || saleId <= 0) {
      throw new AppError(400, 'Invalid sale ID');
    }

    const saleRes = await query(
      `SELECT
         s.sale_id,
         'RCP-' || LPAD(s.sale_id::text, 6, '0') AS receipt_number,
         s.cashier_id,
         u.full_name AS cashier_name,
         s.payment_method,
         s.discount_amount,
         s.total_amount,
         s.created_at
       FROM sales s
       JOIN users u ON u.user_id = s.cashier_id
       WHERE s.sale_id = $1`,
      [saleId]
    );
    const sale = saleRes.rows[0];
    if (!sale) {
      throw new AppError(404, 'Sale not found');
    }

    const itemsRes = await query(
      `SELECT
         si.sale_item_id,
         si.product_id,
         p.name,
         p.sku,
         si.quantity,
         si.unit_price,
         si.subtotal
       FROM sale_items si
       JOIN products p ON p.product_id = si.product_id
       WHERE si.sale_id = $1
       ORDER BY si.sale_item_id ASC`,
      [saleId]
    );

    res.json({ sale: { ...sale, items: itemsRes.rows } });
  } catch (err) {
    next(err);
  }
}

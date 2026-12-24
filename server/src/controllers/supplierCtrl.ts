import { NextFunction, Request, Response } from 'express';
import { query } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { supplierSchema } from '../validation/schemas.js';

export async function listSuppliers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await query('SELECT * FROM suppliers ORDER BY company_name ASC');
    res.json({ suppliers: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function createSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = supplierSchema.parse(req.body);
    const result = await query(
      `INSERT INTO suppliers (company_name, contact_name, phone, email, address, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        data.company_name,
        data.contact_name ?? null,
        data.phone ?? null,
        data.email || null,
        data.address ?? null,
        data.is_active ?? true,
      ]
    );
    res.status(201).json({ supplier: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      throw new AppError(400, 'Invalid supplier ID');
    }

    const data = supplierSchema.partial().parse(req.body);
    const result = await query(
      `UPDATE suppliers
       SET company_name = COALESCE($1, company_name),
           contact_name = COALESCE($2, contact_name),
           phone = COALESCE($3, phone),
           email = COALESCE($4, email),
           address = COALESCE($5, address),
           is_active = COALESCE($6, is_active)
       WHERE supplier_id = $7
       RETURNING *`,
      [
        data.company_name ?? null,
        data.contact_name ?? null,
        data.phone ?? null,
        data.email === '' ? null : (data.email ?? null),
        data.address ?? null,
        data.is_active ?? null,
        supplierId,
      ]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'Supplier not found');
    }
    res.json({ supplier: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function getSupplierHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      throw new AppError(400, 'Invalid supplier ID');
    }

    const supplierRes = await query('SELECT * FROM suppliers WHERE supplier_id = $1', [supplierId]);
    const supplier = supplierRes.rows[0];
    if (!supplier) {
      throw new AppError(404, 'Supplier not found');
    }

    const productsRes = await query(
      `SELECT product_id, sku, name, current_stock, reorder_level, cost_price
       FROM products
       WHERE supplier_id = $1 AND is_active = TRUE
       ORDER BY name ASC`,
      [supplierId]
    );

    const posRes = await query<{
      po_id: number;
      po_number: string;
      status: string;
      order_date: string;
      received_date: string | null;
      lead_time_days: number | null;
    }>(
      `SELECT
         po_id,
         po_number,
         status,
         order_date::text,
         received_date::text,
         CASE
           WHEN received_date IS NOT NULL THEN (received_date - order_date)::int
           ELSE NULL
         END AS lead_time_days
       FROM purchase_orders
       WHERE supplier_id = $1
       ORDER BY created_at DESC`,
      [supplierId]
    );

    const completedWithLead = posRes.rows.filter((p) => p.lead_time_days !== null);
    const avgLeadTimeDays =
      completedWithLead.length > 0
        ? Number(
            (
              completedWithLead.reduce((sum, p) => sum + (p.lead_time_days ?? 0), 0) /
              completedWithLead.length
            ).toFixed(1)
          )
        : null;

    res.json({
      supplier,
      linked_products: productsRes.rows,
      purchase_orders: posRes.rows,
      average_lead_time_days: avgLeadTimeDays,
    });
  } catch (err) {
    next(err);
  }
}

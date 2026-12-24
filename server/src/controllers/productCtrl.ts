import { NextFunction, Request, Response } from 'express';
import { query } from '../config/db.js';
import { UserRole } from '../middleware/authGuard.js';
import { AppError } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditSvc.js';
import { generateInternalBarcode } from '../services/stockTxSvc.js';
import { createProductSchema, updateProductSchema } from '../validation/schemas.js';

function shapeProductForRole(row: Record<string, unknown>, role: UserRole): Record<string, unknown> {
  if (role === 'CASHIER') {
    const { cost_price: _omit, ...rest } = row;
    return rest;
  }
  return row;
}

export async function listCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await query('SELECT category_id, name, description FROM categories ORDER BY name ASC');
    res.json({ categories: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function listProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = String(req.query.search || '').trim();
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
    const activeFilter = req.query.active;
    const lowStockOnly = req.query.low_stock === 'true';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length} OR p.barcode ILIKE $${params.length})`);
    }
    if (categoryId) {
      params.push(categoryId);
      conditions.push(`p.category_id = $${params.length}`);
    }
    if (activeFilter === 'true') {
      conditions.push(`p.is_active = TRUE`);
    } else if (activeFilter === 'false') {
      conditions.push(`p.is_active = FALSE`);
    }
    if (lowStockOnly) {
      conditions.push(`p.current_stock <= p.reorder_level`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await query(
      `SELECT
         p.product_id,
         p.category_id,
         c.name AS category_name,
         p.supplier_id,
         s.company_name AS supplier_name,
         p.sku,
         p.barcode,
         p.name,
         p.unit_of_measure,
         p.cost_price,
         p.selling_price,
         p.current_stock,
         p.reorder_level,
         p.expiry_date::text AS expiry_date,
         p.is_active,
         p.created_at,
         p.updated_at
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id
       ${where}
       ORDER BY p.name ASC`,
      params
    );

    const role = req.user!.role;
    res.json({
      products: result.rows.map((r) => shapeProductForRole(r, role)),
    });
  } catch (err) {
    next(err);
  }
}

export async function getProductByBarcode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const code = String(req.params.code || '').trim();
    if (!code) {
      throw new AppError(400, 'Barcode is required');
    }

    const result = await query(
      `SELECT
         p.product_id,
         p.category_id,
         c.name AS category_name,
         p.supplier_id,
         s.company_name AS supplier_name,
         p.sku,
         p.barcode,
         p.name,
         p.unit_of_measure,
         p.cost_price,
         p.selling_price,
         p.current_stock,
         p.reorder_level,
         p.expiry_date::text AS expiry_date,
         p.is_active
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id
       WHERE p.barcode = $1 AND p.is_active = TRUE
       LIMIT 1`,
      [code]
    );

    const product = result.rows[0];
    if (!product) {
      throw new AppError(404, 'Product not found');
    }

    res.json({ product: shapeProductForRole(product, req.user!.role) });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = createProductSchema.parse(req.body);
    const tempBarcode = data.barcode || `LOC-TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const result = await query<{ product_id: number }>(
      `INSERT INTO products (
         category_id, supplier_id, sku, barcode, name, unit_of_measure,
         cost_price, selling_price, current_stock, reorder_level, expiry_date
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        data.category_id,
        data.supplier_id ?? null,
        data.sku,
        tempBarcode,
        data.name,
        data.unit_of_measure,
        data.cost_price,
        data.selling_price,
        data.current_stock,
        data.reorder_level,
        data.expiry_date ?? null,
      ]
    );

    let product = result.rows[0];
    if (!data.barcode) {
      const generated = generateInternalBarcode(product.product_id);
      const updated = await query(
        `UPDATE products SET barcode = $1 WHERE product_id = $2 RETURNING *`,
        [generated, product.product_id]
      );
      product = updated.rows[0] as { product_id: number };
    }

    await logAudit({
      user_id: req.user!.user_id,
      action_type: 'PRODUCT_CREATED',
      entity_name: 'products',
      entity_id: product.product_id,
      details: { sku: data.sku, name: data.name },
    });

    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'Invalid product ID');
    }

    const data = updateProductSchema.parse(req.body);
    const existingRes = await query<{
      product_id: number;
      cost_price: string;
      selling_price: string;
      name: string;
    }>('SELECT product_id, cost_price, selling_price, name FROM products WHERE product_id = $1', [productId]);

    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError(404, 'Product not found');
    }

    // FR02: Modifying cost_price is strictly restricted to OWNER and ADMIN
    const costChanged =
      data.cost_price !== undefined && Number(data.cost_price) !== Number(existing.cost_price);
    if (costChanged && req.user!.role !== 'OWNER' && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'Access denied: only OWNER or ADMIN can modify cost price');
    }

    const updated = await query(
      `UPDATE products
       SET category_id = COALESCE($1, category_id),
           supplier_id = CASE WHEN $2::boolean THEN $3 ELSE supplier_id END,
           sku = COALESCE($4, sku),
           barcode = COALESCE($5, barcode),
           name = COALESCE($6, name),
           unit_of_measure = COALESCE($7, unit_of_measure),
           cost_price = COALESCE($8, cost_price),
           selling_price = COALESCE($9, selling_price),
           reorder_level = COALESCE($10, reorder_level),
           expiry_date = CASE WHEN $11::boolean THEN $12::date ELSE expiry_date END,
           is_active = COALESCE($13, is_active),
           updated_at = NOW()
       WHERE product_id = $14
       RETURNING *`,
      [
        data.category_id ?? null,
        data.supplier_id !== undefined,
        data.supplier_id ?? null,
        data.sku ?? null,
        data.barcode ?? null,
        data.name ?? null,
        data.unit_of_measure ?? null,
        costChanged ? data.cost_price : null,
        data.selling_price ?? null,
        data.reorder_level ?? null,
        data.expiry_date !== undefined,
        data.expiry_date ?? null,
        data.is_active ?? null,
        productId,
      ]
    );

    if (costChanged) {
      await logAudit({
        user_id: req.user!.user_id,
        action_type: 'COST_PRICE_UPDATED',
        entity_name: 'products',
        entity_id: productId,
        details: {
          name: existing.name,
          previous_cost_price: Number(existing.cost_price),
          new_cost_price: data.cost_price,
        },
      });
    }

    res.json({ product: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function deactivateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'Invalid product ID');
    }

    const result = await query(
      `UPDATE products SET is_active = FALSE, updated_at = NOW() WHERE product_id = $1 RETURNING *`,
      [productId]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'Product not found');
    }

    await logAudit({
      user_id: req.user!.user_id,
      action_type: 'PRODUCT_DEACTIVATED',
      entity_name: 'products',
      entity_id: productId,
      details: { name: result.rows[0].name },
    });

    res.json({ product: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function generateBarcodeForProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'Invalid product ID');
    }

    const barcode = generateInternalBarcode(productId);
    const result = await query(
      `UPDATE products SET barcode = $1, updated_at = NOW() WHERE product_id = $2 RETURNING *`,
      [barcode, productId]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'Product not found');
    }

    res.json({ product: result.rows[0], barcode });
  } catch (err) {
    next(err);
  }
}

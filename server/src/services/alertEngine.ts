import { query } from '../config/db.js';
import { sendNotification } from './notificationSvc.js';

export async function checkLowStock(productIds: number[]): Promise<void> {
  if (productIds.length === 0) return;

  const uniqueIds = Array.from(new Set(productIds));
  const res = await query<{
    product_id: number;
    name: string;
    sku: string;
    current_stock: number;
    reorder_level: number;
    is_active: boolean;
  }>(
    `SELECT product_id, name, sku, current_stock, reorder_level, is_active
     FROM products
     WHERE product_id = ANY($1::int[])`,
    [uniqueIds]
  );

  for (const product of res.rows) {
    if (!product.is_active) continue;

    if (product.current_stock <= product.reorder_level) {
      // Partial unique index guarantees zero duplicate OPEN LOW_STOCK alerts
      const insertRes = await query<{ alert_id: number }>(
        `INSERT INTO low_stock_alerts (product_id, alert_type, status)
         VALUES ($1, 'LOW_STOCK', 'OPEN')
         ON CONFLICT (product_id, alert_type) WHERE status = 'OPEN'
         DO NOTHING
         RETURNING alert_id`,
        [product.product_id]
      );

      if (insertRes.rowCount && insertRes.rowCount > 0) {
        await sendNotification(
          'owner@localshop.com',
          `Low Stock Alert: ${product.name} (${product.sku})`,
          `Product "${product.name}" (SKU: ${product.sku}) dropped to ${product.current_stock} units (reorder level: ${product.reorder_level}).`
        );
      }
    } else {
      await resolveLowStockAlert(product.product_id);
    }
  }
}

export async function resolveLowStockAlert(productId: number): Promise<void> {
  await query(
    `UPDATE low_stock_alerts
     SET status = 'CLOSED', resolved_at = NOW()
     WHERE product_id = $1 AND alert_type = 'LOW_STOCK' AND status = 'OPEN'`,
    [productId]
  );
}

export async function getActiveAlerts(warningDays = 14) {
  const lowStockRes = await query<{
    alert_id: number;
    product_id: number;
    alert_type: string;
    status: string;
    triggered_at: string;
    product_name: string;
    sku: string;
    barcode: string;
    current_stock: number;
    reorder_level: number;
    supplier_id: number | null;
    supplier_name: string | null;
  }>(
    `SELECT
       a.alert_id,
       a.product_id,
       a.alert_type,
       a.status,
       a.triggered_at,
       p.name AS product_name,
       p.sku,
       p.barcode,
       p.current_stock,
       p.reorder_level,
       p.supplier_id,
       s.company_name AS supplier_name
     FROM low_stock_alerts a
     JOIN products p ON p.product_id = a.product_id
     LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id
     WHERE a.status = 'OPEN' AND p.is_active = TRUE
     ORDER BY a.triggered_at DESC`
  );

  const nearExpiryRes = await query<{
    product_id: number;
    name: string;
    sku: string;
    current_stock: number;
    expiry_date: string;
    days_remaining: number;
  }>(
    `SELECT
       product_id,
       name,
       sku,
       current_stock,
       expiry_date::text,
       (expiry_date - CURRENT_DATE)::int AS days_remaining
     FROM products
     WHERE is_active = TRUE
       AND current_stock > 0
       AND expiry_date IS NOT NULL
       AND expiry_date <= CURRENT_DATE + ($1::int * INTERVAL '1 day')
     ORDER BY expiry_date ASC`,
    [warningDays]
  );

  return {
    low_stock: lowStockRes.rows,
    near_expiry: nearExpiryRes.rows,
  };
}

import { NextFunction, Request, Response } from 'express';
import { query, withTransaction } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditSvc.js';
import { receivePurchaseOrder, updatePurchaseOrderStatus } from '../services/stockTxSvc.js';
import { createPOSchema, receivePOSchema, updatePOStatusSchema } from '../validation/schemas.js';

async function fetchPurchaseOrderWithItems(poId: number) {
  const poRes = await query(
    `SELECT
       po.po_id,
       po.po_number,
       po.supplier_id,
       s.company_name AS supplier_name,
       po.created_by,
       u.full_name AS created_by_name,
       po.status,
       po.order_date::text,
       po.received_date::text,
       po.notes,
       po.created_at
     FROM purchase_orders po
     JOIN suppliers s ON s.supplier_id = po.supplier_id
     JOIN users u ON u.user_id = po.created_by
     WHERE po.po_id = $1`,
    [poId]
  );
  const po = poRes.rows[0];
  if (!po) return null;

  const itemsRes = await query(
    `SELECT
       poi.po_item_id,
       poi.po_id,
       poi.product_id,
       p.name AS product_name,
       p.sku,
       p.barcode,
       poi.ordered_qty,
       poi.received_qty,
       poi.damaged_qty,
       poi.unit_cost
     FROM purchase_order_items poi
     JOIN products p ON p.product_id = poi.product_id
     WHERE poi.po_id = $1
     ORDER BY poi.po_item_id ASC`,
    [poId]
  );

  return { ...po, items: itemsRes.rows };
}

export async function listPurchaseOrders(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const posRes = await query<{ po_id: number }>(
      `SELECT po_id FROM purchase_orders ORDER BY created_at DESC, po_id DESC`
    );
    const orders = await Promise.all(posRes.rows.map((r) => fetchPurchaseOrderWithItems(r.po_id)));
    res.json({ purchase_orders: orders.filter(Boolean) });
  } catch (err) {
    next(err);
  }
}

export async function createPurchaseOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = createPOSchema.parse(req.body);

    const poId = await withTransaction(async (client) => {
      const seqRes = await client.query<{ next_num: string }>(
        `SELECT (COALESCE(MAX(po_id), 0) + 1043)::text AS next_num FROM purchase_orders`
      );
      const poNumber = `PO${seqRes.rows[0].next_num}`;

      const poInsert = await client.query<{ po_id: number }>(
        `INSERT INTO purchase_orders (po_number, supplier_id, created_by, status, notes)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING po_id`,
        [poNumber, data.supplier_id, req.user!.user_id, data.status, data.notes ?? null]
      );
      const newPoId = poInsert.rows[0].po_id;

      for (const item of data.items) {
        await client.query(
          `INSERT INTO purchase_order_items (po_id, product_id, ordered_qty, unit_cost)
           VALUES ($1, $2, $3, $4)`,
          [newPoId, item.product_id, item.ordered_qty, item.unit_cost]
        );
      }

      await logAudit(
        {
          user_id: req.user!.user_id,
          action_type: 'PO_CREATED',
          entity_name: 'purchase_orders',
          entity_id: newPoId,
          details: { po_number: poNumber, supplier_id: data.supplier_id, status: data.status },
        },
        client
      );

      return newPoId;
    });

    const po = await fetchPurchaseOrderWithItems(poId);
    res.status(201).json({ purchase_order: po });
  } catch (err) {
    next(err);
  }
}

export async function createPOFromAlert(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const alertId = Number(req.params.alertId);
    if (!Number.isInteger(alertId) || alertId <= 0) {
      throw new AppError(400, 'Invalid alert ID');
    }

    const alertRes = await query<{
      alert_id: number;
      product_id: number;
      product_name: string;
      supplier_id: number | null;
      current_stock: number;
      reorder_level: number;
      cost_price: string;
    }>(
      `SELECT
         a.alert_id,
         p.product_id,
         p.name AS product_name,
         p.supplier_id,
         p.current_stock,
         p.reorder_level,
         p.cost_price::text
       FROM low_stock_alerts a
       JOIN products p ON p.product_id = a.product_id
       WHERE a.alert_id = $1`,
      [alertId]
    );

    const alert = alertRes.rows[0];
    if (!alert) {
      throw new AppError(404, 'Alert not found');
    }
    if (!alert.supplier_id) {
      throw new AppError(
        400,
        `No preferred supplier is linked to "${alert.product_name}". Please assign a supplier to this product or create a PO manually.`
      );
    }

    const suggestedQty = Math.max(alert.reorder_level * 2 - alert.current_stock, 10);

    const poId = await withTransaction(async (client) => {
      const seqRes = await client.query<{ next_num: string }>(
        `SELECT (COALESCE(MAX(po_id), 0) + 1043)::text AS next_num FROM purchase_orders`
      );
      const poNumber = `PO${seqRes.rows[0].next_num}`;

      const poInsert = await client.query<{ po_id: number }>(
        `INSERT INTO purchase_orders (po_number, supplier_id, created_by, status, notes)
         VALUES ($1, $2, $3, 'DRAFT', $4)
         RETURNING po_id`,
        [
          poNumber,
          alert.supplier_id,
          req.user!.user_id,
          `Auto-drafted from Low-Stock Alert #${alert.alert_id} (${alert.product_name})`,
        ]
      );
      const newPoId = poInsert.rows[0].po_id;

      await client.query(
        `INSERT INTO purchase_order_items (po_id, product_id, ordered_qty, unit_cost)
         VALUES ($1, $2, $3, $4)`,
        [newPoId, alert.product_id, suggestedQty, Number(alert.cost_price)]
      );

      return newPoId;
    });

    const po = await fetchPurchaseOrderWithItems(poId);
    res.status(201).json({ purchase_order: po });
  } catch (err) {
    next(err);
  }
}

export async function changePOStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const poId = Number(req.params.id);
    if (!Number.isInteger(poId) || poId <= 0) {
      throw new AppError(400, 'Invalid PO ID');
    }

    const { status } = updatePOStatusSchema.parse(req.body);
    await updatePurchaseOrderStatus({
      po_id: poId,
      user_id: req.user!.user_id,
      status,
    });

    const po = await fetchPurchaseOrderWithItems(poId);
    res.json({ purchase_order: po });
  } catch (err) {
    next(err);
  }
}

export async function receivePO(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const poId = Number(req.params.id);
    if (!Number.isInteger(poId) || poId <= 0) {
      throw new AppError(400, 'Invalid PO ID');
    }

    const data = receivePOSchema.parse(req.body);
    await receivePurchaseOrder({
      po_id: poId,
      user_id: req.user!.user_id,
      items: data.items,
    });

    const po = await fetchPurchaseOrderWithItems(poId);
    res.json({ purchase_order: po });
  } catch (err) {
    next(err);
  }
}

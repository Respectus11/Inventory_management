import { withTransaction, query } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { checkLowStock } from './alertEngine.js';
import { logAudit } from './auditSvc.js';
import { sendNotification } from './notificationSvc.js';

export interface CartLineInput {
  product_id: number;
  quantity: number;
}

export interface PricedCartLine {
  product_id: number;
  name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  subtotal: number;
}

export function calculateCartTotals(
  items: Array<{ unit_price: number; unit_cost: number; quantity: number }>,
  discountAmount = 0
): { subtotal: number; discount_amount: number; total_amount: number; estimated_profit: number } {
  const rawSubtotal = items.reduce((sum, item) => sum + Number(item.unit_price) * item.quantity, 0);
  const rawCost = items.reduce((sum, item) => sum + Number(item.unit_cost) * item.quantity, 0);
  const subtotal = Number(rawSubtotal.toFixed(2));
  const discount = Number(Math.max(0, Math.min(discountAmount, subtotal)).toFixed(2));
  const total_amount = Number((subtotal - discount).toFixed(2));
  const estimated_profit = Number((total_amount - rawCost).toFixed(2));
  return { subtotal, discount_amount: discount, total_amount, estimated_profit };
}

export function generateInternalBarcode(productId: number): string {
  const padded = String(productId).padStart(7, '0');
  let sum = 0;
  for (let i = 0; i < padded.length; i++) {
    sum += Number(padded[i]) * (i + 1);
  }
  const checkDigits = String(sum % 97).padStart(2, '0');
  return `LOC${padded}${checkDigits}`;
}

export function isValidPOStatusTransition(
  currentStatus: string,
  nextStatus: 'SENT' | 'CANCELLED',
  totalReceivedSoFar = 0
): boolean {
  if (currentStatus === 'DRAFT') {
    return nextStatus === 'SENT' || nextStatus === 'CANCELLED';
  }
  if (currentStatus === 'SENT' && nextStatus === 'CANCELLED') {
    return totalReceivedSoFar === 0;
  }
  return false;
}

export async function processSale(params: {
  cashier_id: number;
  cashier_name: string;
  items: CartLineInput[];
  discount_amount: number;
  payment_method: 'CASH' | 'CARD' | 'MOBILE_PAYMENT' | 'BANK_TRANSFER';
}) {
  // Aggregate duplicate product_ids in cart
  const qtyByProduct = new Map<number, number>();
  for (const item of params.items) {
    qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) ?? 0) + item.quantity);
  }

  // Sort product IDs ascending to prevent deadlocks across concurrent transactions
  const sortedProductIds = Array.from(qtyByProduct.keys()).sort((a, b) => a - b);

  const saleResult = await withTransaction(async (client) => {
    const pricedLines: PricedCartLine[] = [];

    for (const productId of sortedProductIds) {
      const requestedQty = qtyByProduct.get(productId)!;
      const prodRes = await client.query<{
        product_id: number;
        name: string;
        sku: string;
        cost_price: string;
        selling_price: string;
        current_stock: number;
        is_active: boolean;
      }>(
        `SELECT product_id, name, sku, cost_price, selling_price, current_stock, is_active
         FROM products
         WHERE product_id = $1
         FOR UPDATE`,
        [productId]
      );

      const product = prodRes.rows[0];
      if (!product || !product.is_active) {
        throw new AppError(404, `Product #${productId} is not available`);
      }

      if (product.current_stock < requestedQty) {
        throw new AppError(
          409,
          `Insufficient stock for "${product.name}": requested ${requestedQty}, remaining ${product.current_stock}`,
          {
            product_id: product.product_id,
            name: product.name,
            requested: requestedQty,
            remaining: product.current_stock,
          }
        );
      }

      const unitPrice = Number(product.selling_price);
      const unitCost = Number(product.cost_price);
      const lineSubtotal = Number((unitPrice * requestedQty).toFixed(2));

      pricedLines.push({
        product_id: product.product_id,
        name: product.name,
        sku: product.sku,
        quantity: requestedQty,
        unit_price: unitPrice,
        unit_cost: unitCost,
        subtotal: lineSubtotal,
      });
    }

    const totals = calculateCartTotals(pricedLines, params.discount_amount);

    const saleInsert = await client.query<{ sale_id: number; created_at: string }>(
      `INSERT INTO sales (cashier_id, payment_method, discount_amount, total_amount)
       VALUES ($1, $2, $3, $4)
       RETURNING sale_id, created_at`,
      [params.cashier_id, params.payment_method, totals.discount_amount, totals.total_amount]
    );
    const sale = saleInsert.rows[0];

    for (const line of pricedLines) {
      await client.query(
        `UPDATE products
         SET current_stock = current_stock - $1, updated_at = NOW()
         WHERE product_id = $2`,
        [line.quantity, line.product_id]
      );

      await client.query(
        `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [sale.sale_id, line.product_id, line.quantity, line.unit_price, line.unit_cost, line.subtotal]
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, qty_change, reason)
         VALUES ($1, $2, 'SALE', $3, $4)`,
        [line.product_id, params.cashier_id, -line.quantity, `POS Sale #${sale.sale_id}`]
      );
    }

    return {
      sale_id: sale.sale_id,
      receipt_number: `RCP-${String(sale.sale_id).padStart(6, '0')}`,
      created_at: sale.created_at,
      cashier_name: params.cashier_name,
      payment_method: params.payment_method,
      subtotal: totals.subtotal,
      discount_amount: totals.discount_amount,
      total_amount: totals.total_amount,
      items: pricedLines.map(({ unit_cost: _omitCost, ...rest }) => rest),
    };
  });

  // Post-commit low-stock check (UC05)
  await checkLowStock(sortedProductIds);

  return saleResult;
}

export async function processStockIn(params: {
  user_id: number;
  product_id: number;
  quantity: number;
  reason: string;
}) {
  const result = await withTransaction(async (client) => {
    const prodRes = await client.query<{
      product_id: number;
      name: string;
      current_stock: number;
      is_active: boolean;
    }>(
      `SELECT product_id, name, current_stock, is_active
       FROM products
       WHERE product_id = $1
       FOR UPDATE`,
      [params.product_id]
    );

    const product = prodRes.rows[0];
    if (!product || !product.is_active) {
      throw new AppError(404, 'Product not found or inactive');
    }

    const updated = await client.query<{ current_stock: number }>(
      `UPDATE products
       SET current_stock = current_stock + $1, updated_at = NOW()
       WHERE product_id = $2
       RETURNING current_stock`,
      [params.quantity, params.product_id]
    );

    await client.query(
      `INSERT INTO stock_movements (product_id, user_id, movement_type, qty_change, reason)
       VALUES ($1, $2, 'STOCK_IN', $3, $4)`,
      [params.product_id, params.user_id, params.quantity, params.reason]
    );

    await logAudit(
      {
        user_id: params.user_id,
        action_type: 'STOCK_IN',
        entity_name: 'products',
        entity_id: params.product_id,
        details: {
          quantity: params.quantity,
          previous_stock: product.current_stock,
          new_stock: updated.rows[0].current_stock,
          reason: params.reason,
        },
      },
      client
    );

    return {
      product_id: params.product_id,
      product_name: product.name,
      previous_stock: product.current_stock,
      new_stock: updated.rows[0].current_stock,
    };
  });

  await checkLowStock([params.product_id]);
  return result;
}

export async function processAdjustment(params: {
  user_id: number;
  product_id: number;
  adjustment_type: 'DAMAGED' | 'EXPIRED' | 'LOST' | 'RETURN';
  quantity: number;
  reason: string;
}) {
  const qtyChange = params.adjustment_type === 'RETURN' ? params.quantity : -params.quantity;
  const movementType = `ADJUSTMENT_${params.adjustment_type}` as const;

  const result = await withTransaction(async (client) => {
    const prodRes = await client.query<{
      product_id: number;
      name: string;
      current_stock: number;
      is_active: boolean;
    }>(
      `SELECT product_id, name, current_stock, is_active
       FROM products
       WHERE product_id = $1
       FOR UPDATE`,
      [params.product_id]
    );

    const product = prodRes.rows[0];
    if (!product) {
      throw new AppError(404, 'Product not found');
    }

    const nextStock = product.current_stock + qtyChange;
    if (nextStock < 0) {
      throw new AppError(
        409,
        `Adjustment would make stock negative for "${product.name}" (current: ${product.current_stock}, change: ${qtyChange})`
      );
    }

    await client.query(
      `UPDATE products
       SET current_stock = $1, updated_at = NOW()
       WHERE product_id = $2`,
      [nextStock, params.product_id]
    );

    await client.query(
      `INSERT INTO stock_movements (product_id, user_id, movement_type, qty_change, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [params.product_id, params.user_id, movementType, qtyChange, params.reason]
    );

    await logAudit(
      {
        user_id: params.user_id,
        action_type: movementType,
        entity_name: 'products',
        entity_id: params.product_id,
        details: {
          previous_stock: product.current_stock,
          new_stock: nextStock,
          qty_change: qtyChange,
          reason: params.reason,
        },
      },
      client
    );

    return {
      product_id: params.product_id,
      product_name: product.name,
      movement_type: movementType,
      previous_stock: product.current_stock,
      new_stock: nextStock,
    };
  });

  await checkLowStock([params.product_id]);
  return result;
}

export async function receivePurchaseOrder(params: {
  po_id: number;
  user_id: number;
  items: Array<{
    po_item_id: number;
    received_now: number;
    damaged_now: number;
    expiry_date?: string | null;
  }>;
}) {
  const affectedProductIds: number[] = [];

  const result = await withTransaction(async (client) => {
    const poRes = await client.query<{
      po_id: number;
      po_number: string;
      status: string;
    }>(
      `SELECT po_id, po_number, status
       FROM purchase_orders
       WHERE po_id = $1
       FOR UPDATE`,
      [params.po_id]
    );

    const po = poRes.rows[0];
    if (!po) {
      throw new AppError(404, 'Purchase order not found');
    }
    if (po.status !== 'SENT' && po.status !== 'PARTIALLY_RECEIVED') {
      throw new AppError(400, `Cannot receive a purchase order in "${po.status}" status`);
    }

    const poItemsRes = await client.query<{
      po_item_id: number;
      product_id: number;
      ordered_qty: number;
      received_qty: number;
      damaged_qty: number;
    }>(
      `SELECT po_item_id, product_id, ordered_qty, received_qty, damaged_qty
       FROM purchase_order_items
       WHERE po_id = $1
       ORDER BY product_id ASC
       FOR UPDATE`,
      [params.po_id]
    );

    const itemMap = new Map(poItemsRes.rows.map((r) => [r.po_item_id, r]));

    for (const line of params.items) {
      const existing = itemMap.get(line.po_item_id);
      if (!existing) {
        throw new AppError(404, `PO item #${line.po_item_id} does not belong to PO #${params.po_id}`);
      }
      if (line.received_now === 0 && line.damaged_now === 0) {
        continue;
      }

      const nextReceived = existing.received_qty + line.received_now;
      const nextDamaged = existing.damaged_qty + line.damaged_now;

      if (nextReceived + nextDamaged > existing.ordered_qty) {
        throw new AppError(
          400,
          `Received + damaged (${nextReceived + nextDamaged}) exceeds ordered quantity (${existing.ordered_qty}) for PO item #${line.po_item_id}`
        );
      }

      await client.query(
        `UPDATE purchase_order_items
         SET received_qty = $1, damaged_qty = $2
         WHERE po_item_id = $3`,
        [nextReceived, nextDamaged, line.po_item_id]
      );
      existing.received_qty = nextReceived;
      existing.damaged_qty = nextDamaged;

      if (line.received_now > 0 || line.expiry_date) {
        await client.query(
          `UPDATE products
           SET current_stock = current_stock + $1,
               expiry_date = COALESCE($2::date, expiry_date),
               updated_at = NOW()
           WHERE product_id = $3`,
          [line.received_now, line.expiry_date ?? null, existing.product_id]
        );
        affectedProductIds.push(existing.product_id);
      }

      if (line.received_now > 0) {
        await client.query(
          `INSERT INTO stock_movements (product_id, user_id, movement_type, qty_change, reason)
           VALUES ($1, $2, 'PO_RECEIPT', $3, $4)`,
          [
            existing.product_id,
            params.user_id,
            line.received_now,
            `PO ${po.po_number} delivery receipt` +
              (line.damaged_now > 0 ? ` (${line.damaged_now} damaged units excluded)` : ''),
          ]
        );
      }
    }

    const allFulfilled = poItemsRes.rows.every((r) => r.received_qty >= r.ordered_qty);
    const nextStatus = allFulfilled ? 'COMPLETED' : 'PARTIALLY_RECEIVED';

    await client.query(
      `UPDATE purchase_orders
       SET status = $1::varchar(30),
           received_date = CASE WHEN $1::text = 'COMPLETED' THEN CURRENT_DATE ELSE received_date END
       WHERE po_id = $2`,
      [nextStatus, params.po_id]
    );

    await logAudit(
      {
        user_id: params.user_id,
        action_type: 'PO_RECEIVED',
        entity_name: 'purchase_orders',
        entity_id: params.po_id,
        details: {
          po_number: po.po_number,
          new_status: nextStatus,
          lines: params.items,
        },
      },
      client
    );

    return {
      po_id: po.po_id,
      po_number: po.po_number,
      status: nextStatus,
      items: poItemsRes.rows,
    };
  });

  await checkLowStock(affectedProductIds);
  return result;
}

export async function updatePurchaseOrderStatus(params: {
  po_id: number;
  user_id: number;
  status: 'SENT' | 'CANCELLED';
}) {
  const updated = await withTransaction(async (client) => {
    const poRes = await client.query<{
      po_id: number;
      po_number: string;
      status: string;
      supplier_id: number;
      supplier_email: string | null;
      supplier_name: string;
    }>(
      `SELECT po.po_id, po.po_number, po.status, po.supplier_id, s.email AS supplier_email, s.company_name AS supplier_name
       FROM purchase_orders po
       JOIN suppliers s ON s.supplier_id = po.supplier_id
       WHERE po.po_id = $1
       FOR UPDATE OF po`,
      [params.po_id]
    );

    const po = poRes.rows[0];
    if (!po) {
      throw new AppError(404, 'Purchase order not found');
    }

    const recvRes = await client.query<{ total_received: string }>(
      `SELECT COALESCE(SUM(received_qty + damaged_qty), 0)::text AS total_received
       FROM purchase_order_items
       WHERE po_id = $1`,
      [params.po_id]
    );
    const totalReceived = Number(recvRes.rows[0]?.total_received ?? 0);

    if (!isValidPOStatusTransition(po.status, params.status, totalReceived)) {
      throw new AppError(
        400,
        `Invalid status transition from "${po.status}" to "${params.status}"`
      );
    }

    await client.query(
      `UPDATE purchase_orders
       SET status = $1::varchar(30),
           order_date = CASE WHEN $1::text = 'SENT' THEN CURRENT_DATE ELSE order_date END
       WHERE po_id = $2`,
      [params.status, params.po_id]
    );

    await logAudit(
      {
        user_id: params.user_id,
        action_type: 'PO_STATUS_UPDATED',
        entity_name: 'purchase_orders',
        entity_id: params.po_id,
        details: { po_number: po.po_number, from: po.status, to: params.status },
      },
      client
    );

    return po;
  });

  if (params.status === 'SENT') {
    await sendNotification(
      updated.supplier_email || 'supplier@localshop.local',
      `Purchase Order ${updated.po_number}`,
      `Purchase Order ${updated.po_number} has been sent to ${updated.supplier_name}.`
    );
  }

  const fresh = await query('SELECT * FROM purchase_orders WHERE po_id = $1', [params.po_id]);
  return fresh.rows[0];
}

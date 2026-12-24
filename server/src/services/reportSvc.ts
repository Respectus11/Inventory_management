import { stringify } from 'csv-stringify/sync';
import PDFDocument from 'pdfkit';
import { query } from '../config/db.js';

export type DateRange = 'today' | 'week' | 'month' | 'custom';

function buildDateFilter(range: DateRange, from?: string, to?: string): { clause: string; params: unknown[] } {
  if (range === 'today') {
    return { clause: `s.created_at >= CURRENT_DATE`, params: [] };
  }
  if (range === 'week') {
    return { clause: `s.created_at >= CURRENT_DATE - INTERVAL '6 days'`, params: [] };
  }
  if (range === 'month') {
    return { clause: `s.created_at >= CURRENT_DATE - INTERVAL '29 days'`, params: [] };
  }
  if (range === 'custom' && from && to) {
    return {
      clause: `s.created_at >= $1::date AND s.created_at < ($2::date + INTERVAL '1 day')`,
      params: [from, to],
    };
  }
  return { clause: `s.created_at >= CURRENT_DATE - INTERVAL '6 days'`, params: [] };
}

export async function getDashboardAnalytics(range: DateRange, from?: string, to?: string) {
  const { clause, params } = buildDateFilter(range, from, to);

  const summaryRes = await query<{
    total_revenue: string;
    transaction_count: string;
    gross_profit: string;
  }>(
    `SELECT
       COALESCE(SUM(s.total_amount), 0)::numeric(12,2)::text AS total_revenue,
       COUNT(DISTINCT s.sale_id)::text AS transaction_count,
       COALESCE(
         (SELECT SUM(si.subtotal - (si.quantity * si.unit_cost)) - COALESCE(SUM(DISTINCT_DISCOUNT.discount_sum), 0)
          FROM sale_items si
          JOIN sales s2 ON s2.sale_id = si.sale_id
          CROSS JOIN (
            SELECT COALESCE(SUM(s3.discount_amount), 0) AS discount_sum
            FROM sales s3
            WHERE ${clause.replaceAll('s.', 's3.')}
          ) DISTINCT_DISCOUNT
          WHERE ${clause.replaceAll('s.', 's2.')}),
         0
       )::numeric(12,2)::text AS gross_profit
     FROM sales s
     WHERE ${clause}`,
    params
  );

  // Simpler & exact gross profit calculation: SUM(si.subtotal - si.quantity * si.unit_cost) - SUM(sales.discount_amount)
  const profitRes = await query<{ gross_profit: string }>(
    `SELECT
       (
         COALESCE((
           SELECT SUM(si.subtotal - si.quantity * si.unit_cost)
           FROM sale_items si
           JOIN sales s ON s.sale_id = si.sale_id
           WHERE ${clause}
         ), 0)
         -
         COALESCE((
           SELECT SUM(s.discount_amount)
           FROM sales s
           WHERE ${clause}
         ), 0)
       )::numeric(12,2)::text AS gross_profit`,
    params
  );

  const invRes = await query<{
    inventory_valuation: string;
    low_stock_count: string;
    near_expiry_count: string;
  }>(
    `SELECT
       COALESCE(SUM(current_stock * cost_price), 0)::numeric(12,2)::text AS inventory_valuation,
       COUNT(*) FILTER (WHERE current_stock <= reorder_level)::text AS low_stock_count,
       COUNT(*) FILTER (
         WHERE current_stock > 0
           AND expiry_date IS NOT NULL
           AND expiry_date <= CURRENT_DATE + INTERVAL '14 days'
       )::text AS near_expiry_count
     FROM products
     WHERE is_active = TRUE`
  );

  const seriesRes = await query<{
    day: string;
    revenue: string;
    transactions: string;
  }>(
    `SELECT
       TO_CHAR(DATE(s.created_at), 'YYYY-MM-DD') AS day,
       COALESCE(SUM(s.total_amount), 0)::numeric(12,2)::text AS revenue,
       COUNT(*)::text AS transactions
     FROM sales s
     WHERE ${clause}
     GROUP BY DATE(s.created_at)
     ORDER BY DATE(s.created_at) ASC`,
    params
  );

  const sRow = summaryRes.rows[0];
  const iRow = invRes.rows[0];

  return {
    total_revenue: Number(sRow?.total_revenue ?? 0),
    transaction_count: Number(sRow?.transaction_count ?? 0),
    gross_profit: Number(profitRes.rows[0]?.gross_profit ?? 0),
    inventory_valuation: Number(iRow?.inventory_valuation ?? 0),
    low_stock_count: Number(iRow?.low_stock_count ?? 0),
    near_expiry_count: Number(iRow?.near_expiry_count ?? 0),
    daily_series: seriesRes.rows.map((r) => ({
      day: r.day,
      revenue: Number(r.revenue),
      transactions: Number(r.transactions),
    })),
  };
}

export async function getProductAnalytics(deadStockDays = 30, expiryDays = 14) {
  const topSellingRes = await query<{
    product_id: number;
    sku: string;
    name: string;
    units_sold: string;
    revenue: string;
  }>(
    `SELECT
       p.product_id,
       p.sku,
       p.name,
       COALESCE(SUM(si.quantity), 0)::text AS units_sold,
       COALESCE(SUM(si.subtotal), 0)::numeric(12,2)::text AS revenue
     FROM products p
     JOIN sale_items si ON si.product_id = p.product_id
     GROUP BY p.product_id, p.sku, p.name
     ORDER BY SUM(si.quantity) DESC
     LIMIT 10`
  );

  const slowMovingRes = await query<{
    product_id: number;
    sku: string;
    name: string;
    current_stock: number;
    cost_price: string;
    stock_value: string;
  }>(
    `SELECT
       p.product_id,
       p.sku,
       p.name,
       p.current_stock,
       p.cost_price::text,
       (p.current_stock * p.cost_price)::numeric(12,2)::text AS stock_value
     FROM products p
     WHERE p.is_active = TRUE
       AND p.current_stock > 0
       AND NOT EXISTS (
         SELECT 1
         FROM sale_items si
         JOIN sales s ON s.sale_id = si.sale_id
         WHERE si.product_id = p.product_id
           AND s.created_at >= NOW() - ($1::int * INTERVAL '1 day')
       )
     ORDER BY (p.current_stock * p.cost_price) DESC`,
    [deadStockDays]
  );

  const nearExpiryRes = await query<{
    product_id: number;
    sku: string;
    name: string;
    current_stock: number;
    expiry_date: string;
    days_remaining: number;
  }>(
    `SELECT
       product_id,
       sku,
       name,
       current_stock,
       expiry_date::text,
       (expiry_date - CURRENT_DATE)::int AS days_remaining
     FROM products
     WHERE is_active = TRUE
       AND current_stock > 0
       AND expiry_date IS NOT NULL
       AND expiry_date <= CURRENT_DATE + ($1::int * INTERVAL '1 day')
     ORDER BY expiry_date ASC`,
    [expiryDays]
  );

  const valuationByCategoryRes = await query<{
    category_id: number;
    category_name: string;
    product_count: string;
    total_units: string;
    total_value: string;
  }>(
    `SELECT
       c.category_id,
       c.name AS category_name,
       COUNT(p.product_id)::text AS product_count,
       COALESCE(SUM(p.current_stock), 0)::text AS total_units,
       COALESCE(SUM(p.current_stock * p.cost_price), 0)::numeric(12,2)::text AS total_value
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.category_id AND p.is_active = TRUE
     GROUP BY c.category_id, c.name
     ORDER BY total_value DESC`
  );

  return {
    top_selling: topSellingRes.rows.map((r) => ({
      ...r,
      units_sold: Number(r.units_sold),
      revenue: Number(r.revenue),
    })),
    slow_moving: slowMovingRes.rows.map((r) => ({
      ...r,
      cost_price: Number(r.cost_price),
      stock_value: Number(r.stock_value),
    })),
    near_expiry: nearExpiryRes.rows,
    valuation_by_category: valuationByCategoryRes.rows.map((r) => ({
      ...r,
      product_count: Number(r.product_count),
      total_units: Number(r.total_units),
      total_value: Number(r.total_value),
    })),
  };
}

export async function generateExportData(
  type: 'sales' | 'inventory' | 'slow_moving',
  from?: string,
  to?: string
): Promise<{ title: string; columns: string[]; rows: Array<Record<string, unknown>> }> {
  if (type === 'sales') {
    const hasDates = Boolean(from && to);
    const res = await query<{
      sale_id: number;
      created_at: string;
      cashier: string;
      payment_method: string;
      discount_amount: string;
      total_amount: string;
    }>(
      `SELECT
         s.sale_id,
         TO_CHAR(s.created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
         u.full_name AS cashier,
         s.payment_method,
         s.discount_amount::text,
         s.total_amount::text
       FROM sales s
       JOIN users u ON u.user_id = s.cashier_id
       ${hasDates ? `WHERE s.created_at >= $1::date AND s.created_at < ($2::date + INTERVAL '1 day')` : ''}
       ORDER BY s.created_at DESC`,
      hasDates ? [from, to] : []
    );
    return {
      title: 'Sales Report',
      columns: ['sale_id', 'created_at', 'cashier', 'payment_method', 'discount_amount', 'total_amount'],
      rows: res.rows,
    };
  }

  if (type === 'slow_moving') {
    const analytics = await getProductAnalytics(30, 14);
    return {
      title: 'Slow-Moving & Dead Stock Report (30+ Days)',
      columns: ['product_id', 'sku', 'name', 'current_stock', 'cost_price', 'stock_value'],
      rows: analytics.slow_moving,
    };
  }

  const invRes = await query<{
    product_id: number;
    sku: string;
    barcode: string;
    name: string;
    category: string;
    current_stock: number;
    reorder_level: number;
    cost_price: string;
    selling_price: string;
  }>(
    `SELECT
       p.product_id,
       p.sku,
       p.barcode,
       p.name,
       c.name AS category,
       p.current_stock,
       p.reorder_level,
       p.cost_price::text,
       p.selling_price::text
     FROM products p
     JOIN categories c ON c.category_id = p.category_id
     WHERE p.is_active = TRUE
     ORDER BY p.name ASC`
  );
  return {
    title: 'Current Inventory Valuation Report',
    columns: [
      'product_id',
      'sku',
      'barcode',
      'name',
      'category',
      'current_stock',
      'reorder_level',
      'cost_price',
      'selling_price',
    ],
    rows: invRes.rows,
  };
}

export function buildCsvBuffer(columns: string[], rows: Array<Record<string, unknown>>): Buffer {
  const csv = stringify(rows, { header: true, columns });
  return Buffer.from(csv, 'utf-8');
}

export async function buildPdfBuffer(
  title: string,
  columns: string[],
  rows: Array<Record<string, unknown>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).fillColor('#143058').text('RetailFlow — ' + title, { align: 'left' });
    doc.fontSize(9).fillColor('#475569').text(`Generated: ${new Date().toISOString()}`);
    doc.moveDown(1);

    const colWidth = Math.floor((doc.page.width - 80) / columns.length);
    const drawRow = (values: string[], isHeader = false) => {
      const startY = doc.y;
      if (startY > doc.page.height - 60) {
        doc.addPage();
      }
      const y = doc.y;
      doc.fontSize(isHeader ? 8.5 : 8).fillColor(isHeader ? '#143058' : '#0F172A');
      values.forEach((val, idx) => {
        doc.text(val, 40 + idx * colWidth, y, {
          width: colWidth - 6,
          ellipsis: true,
          lineBreak: false,
        });
      });
      doc.moveDown(0.75);
    };

    drawRow(
      columns.map((c) => c.toUpperCase()),
      true
    );
    doc
      .moveTo(40, doc.y)
      .lineTo(doc.page.width - 40, doc.y)
      .strokeColor('#CBD5E1')
      .stroke();
    doc.moveDown(0.4);

    for (const row of rows) {
      drawRow(columns.map((c) => String(row[c] ?? '')));
    }

    doc.end();
  });
}

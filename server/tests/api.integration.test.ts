import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { runMigrationsAndSeed } from '../db/runMigrations.js';

const app = createApp();

let cashierToken = '';
let clerkToken = '';
let ownerToken = '';

describe('API Integration Tests (FR01–FR19)', () => {
  beforeAll(async () => {
    await runMigrationsAndSeed({ seed: true });

    const [cRes, kRes, oRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ identifier: 'cashier', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ identifier: 'clerk', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ identifier: 'owner', password: 'Password123!' }),
    ]);

    cashierToken = cRes.body.token;
    clerkToken = kRes.body.token;
    ownerToken = oRes.body.token;
  }, 30000);

  afterAll(async () => {
    await pool.end();
  });

  it('blocks CASHIER from analytics (403) and strips cost_price from product responses', async () => {
    const analyticsRes = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(analyticsRes.status).toBe(403);
    expect(analyticsRes.body.error).toMatch(/Access denied/i);

    const prodRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(prodRes.status).toBe(200);
    expect(prodRes.body.products.length).toBeGreaterThan(0);
    expect(prodRes.body.products[0]).not.toHaveProperty('cost_price');
  });

  it('looks up a product by barcode in under 500ms (NFR01) and returns 404 for unknown codes', async () => {
    const start = Date.now();
    const res = await request(app)
      .get('/api/products/barcode/6001001001015')
      .set('Authorization', `Bearer ${cashierToken}`);
    const elapsed = Date.now() - start;

    expect(res.status).toBe(200);
    expect(res.body.product.name).toBe('Cooking Oil 1L');
    expect(res.body.product).not.toHaveProperty('cost_price');
    expect(elapsed).toBeLessThan(500);

    const notFoundRes = await request(app)
      .get('/api/products/barcode/0000000000000')
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error).toBe('Product not found');
  });

  it('rejects manual stock adjustment with empty reason (400)', async () => {
    const res = await request(app)
      .post('/api/inventory/adjustments')
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        product_id: 1,
        adjustment_type: 'DAMAGED',
        quantity: 1,
        reason: '   ',
      });

    expect(res.status).toBe(400);
  });

  it('creates a draft PO from an active low-stock alert (US07)', async () => {
    const alertsRes = await request(app)
      .get('/api/alerts')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(alertsRes.status).toBe(200);
    expect(alertsRes.body.low_stock.length).toBeGreaterThan(0);

    const alertId = alertsRes.body.low_stock[0].alert_id;
    const poRes = await request(app)
      .post(`/api/alerts/${alertId}/create-po`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(poRes.status).toBe(201);
    expect(poRes.body.purchase_order.status).toBe('DRAFT');
    expect(poRes.body.purchase_order.items.length).toBe(1);
  });

  it('handles partial PO receipt and excludes damaged units from sellable stock (UC07)', async () => {
    // Create a fresh SENT PO for deterministic test
    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        supplier_id: 1,
        status: 'SENT',
        items: [{ product_id: 1, ordered_qty: 10, unit_cost: 2.4 }],
      });
    expect(createRes.status).toBe(201);
    const po = createRes.body.purchase_order;
    const poItemId = po.items[0].po_item_id;

    const beforeProd = await request(app)
      .get('/api/products/barcode/6001001001015')
      .set('Authorization', `Bearer ${clerkToken}`);
    const stockBefore = beforeProd.body.product.current_stock;

    const receiveRes = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/receive`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        items: [{ po_item_id: poItemId, received_now: 6, damaged_now: 2 }],
      });

    expect(receiveRes.status).toBe(200);
    expect(receiveRes.body.purchase_order.status).toBe('PARTIALLY_RECEIVED');
    expect(receiveRes.body.purchase_order.items[0].received_qty).toBe(6);
    expect(receiveRes.body.purchase_order.items[0].damaged_qty).toBe(2);

    const afterProd = await request(app)
      .get('/api/products/barcode/6001001001015')
      .set('Authorization', `Bearer ${clerkToken}`);
    // Only good units (6) added to sellable stock
    expect(afterProd.body.product.current_stock).toBe(stockBefore + 6);
  });

  it('streams valid CSV and PDF export reports with proper headers (FR19)', async () => {
    const csvRes = await request(app)
      .get('/api/analytics/export?type=sales&format=csv')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.headers['content-disposition']).toMatch(/attachment;/);

    const pdfRes = await request(app)
      .get('/api/analytics/export?type=inventory&format=pdf')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/application\/pdf/);
    expect(pdfRes.headers['content-disposition']).toMatch(/attachment;/);
  });
});

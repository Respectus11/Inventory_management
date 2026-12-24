import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/config/db.js';
import { runMigrationsAndSeed } from '../db/runMigrations.js';

const app = createApp();

describe('Atomic Concurrency & Oversell Prevention (NFR05 & UC02)', () => {
  let cashierToken = '';
  let testProductId = 0;

  beforeAll(async () => {
    await runMigrationsAndSeed({ seed: true });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'cashier', password: 'Password123!' });
    cashierToken = loginRes.body.token;

    // Create an isolated product with exactly 1 unit in stock and reorder_level = 5
    const uniqueSuffix = Date.now();
    const insertRes = await query<{ product_id: number }>(
      `INSERT INTO products (
         category_id, supplier_id, sku, barcode, name,
         cost_price, selling_price, current_stock, reorder_level
       )
       VALUES (1, 1, $1, $2, 'Last Unit Race Test Item', 5.00, 8.00, 1, 5)
       RETURNING product_id`,
      [`RACE-${uniqueSuffix}`, `LOCRACE${uniqueSuffix}`]
    );
    testProductId = insertRes.rows[0].product_id;
  }, 30000);

  afterAll(async () => {
    await pool.end();
  });

  it('allows exactly one 201 sale and rejects the simultaneous second with 409 Insufficient Stock', async () => {
    const payload = {
      items: [{ product_id: testProductId, quantity: 1 }],
      discount_amount: 0,
      payment_method: 'CASH',
    };

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send(payload),
      request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send(payload),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    // Verify stock is exactly 0 (never negative)
    const stockRes = await query<{ current_stock: number }>(
      'SELECT current_stock FROM products WHERE product_id = $1',
      [testProductId]
    );
    expect(stockRes.rows[0].current_stock).toBe(0);

    // Verify exactly 1 OPEN LOW_STOCK alert was created without duplicates
    const alertRes = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM low_stock_alerts
       WHERE product_id = $1 AND alert_type = 'LOW_STOCK' AND status = 'OPEN'`,
      [testProductId]
    );
    expect(Number(alertRes.rows[0].count)).toBe(1);
  });
});

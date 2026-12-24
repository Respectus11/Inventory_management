-- demo_shop.sql
-- Seed data for Automated Inventory & Supply Chain Tracking System (Group 03)
-- Password for all 4 demo accounts: Password123!

BEGIN;

-- 1. Users (4 roles)
INSERT INTO users (full_name, username, email, password_hash, role, is_active) VALUES
  ('Selamawit Tadesse', 'owner', 'owner@localshop.com', '__DEMO_PASSWORD_HASH__', 'OWNER', TRUE),
  ('Dawit Bekele', 'clerk', 'clerk@localshop.com', '__DEMO_PASSWORD_HASH__', 'INVENTORY_CLERK', TRUE),
  ('Tigist Alemu', 'cashier', 'cashier@localshop.com', '__DEMO_PASSWORD_HASH__', 'CASHIER', TRUE),
  ('Yohannes Mekonnen', 'admin', 'admin@localshop.com', '__DEMO_PASSWORD_HASH__', 'ADMIN', TRUE)
ON CONFLICT (username) DO NOTHING;

-- 2. Categories (5)
INSERT INTO categories (name, description) VALUES
  ('Cooking Essentials', 'Oils, sugar, flour, rice, pasta, and pantry staples'),
  ('Beverages', 'Bottled water, juices, tea, coffee, and dairy drinks'),
  ('Personal Care', 'Soaps, toothpaste, diapers, and hygiene essentials'),
  ('Snacks', 'Biscuits, crisps, nuts, and confectionery'),
  ('Household', 'Detergents, dishwashing liquid, tissue, and cleaning supplies')
ON CONFLICT (name) DO NOTHING;

-- 3. Suppliers (3)
INSERT INTO suppliers (company_name, contact_name, phone, email, address, is_active) VALUES
  ('Rift Valley Wholesale', 'Peter Njoroge', '+254-712-345678', 'orders@riftvalleywholesale.co.ke', 'Industrial Area, Nakuru Rd, Plot 14', TRUE),
  ('Sunrise Distributors', 'Miriam Chebet', '+254-722-890123', 'supply@sunrisedist.co.ke', 'Mombasa Rd Logistics Park, Bay 7', TRUE),
  ('Metro Foods Supply', 'Joseph Kamau', '+254-733-456789', 'sales@metrofoods.co.ke', 'Westlands Commercial Hub, Block B', TRUE);

-- 4. Products (16 realistic retail items)
-- Note:
--   Low-stock items (current_stock <= reorder_level): SKU-004 (Sugar Pack 1kg), SKU-009 (Baby Diapers M), SKU-014 (Toilet Tissue 4-Pack)
--   Near-expiry items (within 10 days): SKU-005 (Milk Carton 1L, +4 days), SKU-012 (Fresh Yogurt 500ml, +8 days)
--   Slow-moving items (0 sales in last 30 days): SKU-015 (Gourmet Olive Oil 500ml), SKU-016 (Stainless Scrubbing Pads 6pk)
INSERT INTO products (category_id, supplier_id, sku, barcode, name, unit_of_measure, cost_price, selling_price, current_stock, reorder_level, expiry_date, is_active) VALUES
  (1, 1, 'SKU-001', '6001001001015', 'Cooking Oil 1L', 'bottle', 2.40, 3.25, 42, 15, CURRENT_DATE + INTERVAL '240 days', TRUE),
  (3, 2, 'SKU-002', '6001001001022', 'Bar Soap 250g', 'bar', 0.65, 1.10, 68, 20, NULL, TRUE),
  (2, 2, 'SKU-003', '6001001001039', 'Bottled Water 1L', 'bottle', 0.30, 0.65, 95, 25, CURRENT_DATE + INTERVAL '365 days', TRUE),
  (1, 1, 'SKU-004', '6001001001046', 'Sugar Pack 1kg', 'pack', 1.15, 1.65, 6, 15, CURRENT_DATE + INTERVAL '180 days', TRUE),
  (2, 3, 'SKU-005', '6001001001053', 'Milk Carton 1L', 'carton', 0.95, 1.45, 18, 12, CURRENT_DATE + INTERVAL '4 days', TRUE),
  (3, 2, 'SKU-006', '6001001001060', 'Toothpaste Mint 100ml', 'tube', 1.20, 1.95, 34, 10, CURRENT_DATE + INTERVAL '300 days', TRUE),
  (1, 3, 'SKU-007', '6001001001077', 'Pasta Spaghetti 500g', 'pack', 0.85, 1.40, 52, 15, CURRENT_DATE + INTERVAL '210 days', TRUE),
  (5, 1, 'SKU-008', '6001001001084', 'Detergent Powder 1kg', 'pack', 1.80, 2.75, 29, 10, NULL, TRUE),
  (3, 2, 'SKU-009', '6001001001091', 'Baby Diapers M (24s)', 'pack', 4.50, 6.80, 4, 10, NULL, TRUE),
  (1, 1, 'SKU-010', '6001001001107', 'Long Grain Rice 2kg', 'bag', 2.60, 3.80, 38, 12, CURRENT_DATE + INTERVAL '270 days', TRUE),
  (4, 3, 'SKU-011', '6001001001114', 'Salted Potato Crisps 150g', 'bag', 0.70, 1.25, 44, 15, CURRENT_DATE + INTERVAL '90 days', TRUE),
  (2, 3, 'SKU-012', '6001001001121', 'Fresh Yogurt 500ml', 'cup', 0.80, 1.35, 14, 8, CURRENT_DATE + INTERVAL '8 days', TRUE),
  (4, 3, 'SKU-013', '6001001001138', 'Butter Biscuits 200g', 'pack', 0.55, 1.00, 50, 15, CURRENT_DATE + INTERVAL '150 days', TRUE),
  (5, 1, 'SKU-014', '6001001001145', 'Toilet Tissue 4-Pack', 'pack', 1.40, 2.20, 5, 12, NULL, TRUE),
  (1, 3, 'SKU-015', '6001001001152', 'Gourmet Olive Oil 500ml', 'bottle', 6.50, 9.90, 12, 4, CURRENT_DATE + INTERVAL '320 days', TRUE),
  (5, 2, 'SKU-016', '6001001001169', 'Stainless Scrubbing Pads 6pk', 'pack', 1.90, 3.10, 22, 6, NULL, TRUE);

-- 5. Active Low-Stock Alerts (3 items already below reorder_level)
INSERT INTO low_stock_alerts (product_id, alert_type, status, triggered_at)
SELECT product_id, 'LOW_STOCK', 'OPEN', NOW() - INTERVAL '2 hours'
FROM products
WHERE sku IN ('SKU-004', 'SKU-009', 'SKU-014');

-- 6. Purchase Orders: 1 SENT (#PO1042) + 2 COMPLETED historical POs for lead-time calculation
INSERT INTO purchase_orders (po_number, supplier_id, created_by, status, order_date, received_date, notes) VALUES
  ('PO1040', 1, 1, 'COMPLETED', CURRENT_DATE - INTERVAL '18 days', CURRENT_DATE - INTERVAL '15 days', 'Monthly pantry restock'),
  ('PO1041', 2, 1, 'COMPLETED', CURRENT_DATE - INTERVAL '12 days', CURRENT_DATE - INTERVAL '8 days', 'Personal care & beverages'),
  ('PO1042', 1, 2, 'SENT', CURRENT_DATE - INTERVAL '2 days', NULL, 'Urgent sugar, cooking oil & tissue restock');

INSERT INTO purchase_order_items (po_id, product_id, ordered_qty, received_qty, damaged_qty, unit_cost) VALUES
  (1, 1, 40, 40, 0, 2.40),
  (1, 10, 30, 30, 0, 2.60),
  (2, 2, 50, 48, 2, 0.65),
  (2, 3, 60, 60, 0, 0.30),
  -- #PO1042 items ready for UC07 partial delivery & damaged goods demo
  (3, 4, 30, 0, 0, 1.15),
  (3, 14, 25, 0, 0, 1.40),
  (3, 1, 20, 0, 0, 2.40);

-- 7. Historical Sales across the past 7-30 days (22 transactions, zero sales for SKU-015 & SKU-016)
WITH inserted_sales AS (
  INSERT INTO sales (cashier_id, payment_method, discount_amount, total_amount, created_at) VALUES
    (3, 'CASH', 0.00, 13.00, NOW() - INTERVAL '28 days'),
    (3, 'MOBILE_PAYMENT', 0.00, 11.45, NOW() - INTERVAL '25 days'),
    (3, 'CARD', 0.50, 16.05, NOW() - INTERVAL '22 days'),
    (3, 'CASH', 0.00, 9.75, NOW() - INTERVAL '19 days'),
    (3, 'MOBILE_PAYMENT', 0.00, 18.20, NOW() - INTERVAL '16 days'),
    (3, 'CASH', 0.00, 7.80, NOW() - INTERVAL '14 days'),
    (3, 'CARD', 1.00, 21.40, NOW() - INTERVAL '12 days'),
    (3, 'BANK_TRANSFER', 0.00, 15.20, NOW() - INTERVAL '10 days'),
    (3, 'CASH', 0.00, 8.95, NOW() - INTERVAL '8 days'),
    (3, 'MOBILE_PAYMENT', 0.00, 14.30, NOW() - INTERVAL '6 days'),
    (3, 'CASH', 0.00, 10.90, NOW() - INTERVAL '6 days' + INTERVAL '3 hours'),
    (3, 'CARD', 0.00, 19.50, NOW() - INTERVAL '5 days'),
    (3, 'MOBILE_PAYMENT', 0.50, 12.10, NOW() - INTERVAL '5 days' + INTERVAL '4 hours'),
    (3, 'CASH', 0.00, 6.50, NOW() - INTERVAL '4 days'),
    (3, 'MOBILE_PAYMENT', 0.00, 22.80, NOW() - INTERVAL '3 days'),
    (3, 'CARD', 0.00, 16.25, NOW() - INTERVAL '3 days' + INTERVAL '2 hours'),
    (3, 'CASH', 0.00, 11.80, NOW() - INTERVAL '2 days'),
    (3, 'MOBILE_PAYMENT', 0.00, 17.60, NOW() - INTERVAL '2 days' + INTERVAL '5 hours'),
    (3, 'CASH', 0.00, 9.40, NOW() - INTERVAL '1 day'),
    (3, 'CARD', 0.00, 24.15, NOW() - INTERVAL '1 day' + INTERVAL '3 hours'),
    (3, 'MOBILE_PAYMENT', 0.00, 13.70, NOW() - INTERVAL '4 hours'),
    (3, 'CASH', 0.00, 8.35, NOW() - INTERVAL '1 hour')
  RETURNING sale_id, created_at
)
INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost, subtotal)
SELECT
  s.sale_id,
  CASE (s.sale_id % 10)
    WHEN 1 THEN 1
    WHEN 2 THEN 2
    WHEN 3 THEN 3
    WHEN 4 THEN 5
    WHEN 5 THEN 6
    WHEN 6 THEN 7
    WHEN 7 THEN 8
    WHEN 8 THEN 10
    WHEN 9 THEN 11
    ELSE 13
  END AS product_id,
  3 AS quantity,
  p.selling_price,
  p.cost_price,
  ROUND(p.selling_price * 3, 2)
FROM inserted_sales s
JOIN products p ON p.product_id = CASE (s.sale_id % 10)
    WHEN 1 THEN 1
    WHEN 2 THEN 2
    WHEN 3 THEN 3
    WHEN 4 THEN 5
    WHEN 5 THEN 6
    WHEN 6 THEN 7
    WHEN 7 THEN 8
    WHEN 8 THEN 10
    WHEN 9 THEN 11
    ELSE 13
  END;

-- Re-sync sales.total_amount with exact sale_items sums minus discount
UPDATE sales s
SET total_amount = GREATEST(0, COALESCE((
  SELECT SUM(si.subtotal) FROM sale_items si WHERE si.sale_id = s.sale_id
), 0) - s.discount_amount);

-- Seed corresponding stock_movements for historical sales
INSERT INTO stock_movements (product_id, user_id, movement_type, qty_change, reason, created_at)
SELECT si.product_id, s.cashier_id, 'SALE', -si.quantity, 'POS Sale #' || s.sale_id, s.created_at
FROM sale_items si
JOIN sales s ON s.sale_id = si.sale_id;

-- Initial audit log entries
INSERT INTO audit_logs (user_id, action_type, entity_name, entity_id, details) VALUES
  (4, 'SYSTEM_SEED', 'users', NULL, '{"message": "Initial demo retail shop data seeded"}'::jsonb),
  (1, 'PO_CREATED', 'purchase_orders', 3, '{"po_number": "PO1042", "supplier": "Rift Valley Wholesale"}'::jsonb);

COMMIT;

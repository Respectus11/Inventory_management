-- 002_indexes.sql
-- B-Tree and partial unique indexes for NFR01 (<500ms lookup) & UC05 alert uniqueness

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode_unique ON products(barcode);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku_unique ON products(sku);

CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON sale_items(product_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created ON stock_movements(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_low_stock_alerts_open_unique
  ON low_stock_alerts(product_id, alert_type)
  WHERE status = 'OPEN';

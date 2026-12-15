CREATE TABLE IF NOT EXISTS customers (
  customer_id TEXT PRIMARY KEY, customer_unique_id TEXT NOT NULL,
  customer_zip_code_prefix TEXT, customer_city TEXT, customer_state TEXT
);
CREATE TABLE IF NOT EXISTS product_categories (
  product_category_name TEXT PRIMARY KEY, product_category_name_english TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  product_id TEXT PRIMARY KEY, product_category_name TEXT REFERENCES product_categories,
  product_name_lenght INTEGER, product_description_lenght INTEGER, product_photos_qty INTEGER,
  product_weight_g NUMERIC, product_length_cm NUMERIC, product_height_cm NUMERIC, product_width_cm NUMERIC
);
CREATE TABLE IF NOT EXISTS sellers (
  seller_id TEXT PRIMARY KEY, seller_zip_code_prefix TEXT, seller_city TEXT, seller_state TEXT
);
CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers,
  order_status TEXT NOT NULL, order_purchase_timestamp TIMESTAMP NOT NULL,
  order_approved_at TIMESTAMP, order_delivered_carrier_date TIMESTAMP,
  order_delivered_customer_date TIMESTAMP, order_estimated_delivery_date TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders, order_item_id INTEGER NOT NULL,
  product_id TEXT NOT NULL REFERENCES products, seller_id TEXT NOT NULL REFERENCES sellers,
  shipping_limit_date TIMESTAMP, price NUMERIC(14,2) NOT NULL CHECK(price >= 0),
  freight_value NUMERIC(14,2) NOT NULL CHECK(freight_value >= 0), PRIMARY KEY(order_id, order_item_id)
);
CREATE TABLE IF NOT EXISTS payments (
  order_id TEXT NOT NULL REFERENCES orders, payment_sequential INTEGER NOT NULL,
  payment_type TEXT NOT NULL, payment_installments INTEGER, payment_value NUMERIC(14,2) NOT NULL,
  PRIMARY KEY(order_id, payment_sequential)
);
CREATE TABLE IF NOT EXISTS reviews (
  row_id BIGSERIAL PRIMARY KEY, review_id TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES orders,
  review_score INTEGER NOT NULL CHECK(review_score BETWEEN 1 AND 5),
  review_comment_title TEXT, review_comment_message TEXT,
  review_creation_date TIMESTAMP, review_answer_timestamp TIMESTAMP
);
CREATE TABLE IF NOT EXISTS geolocation (
  row_id BIGSERIAL PRIMARY KEY, geolocation_zip_code_prefix TEXT,
  geolocation_lat DOUBLE PRECISION, geolocation_lng DOUBLE PRECISION,
  geolocation_city TEXT, geolocation_state TEXT
);
CREATE TABLE IF NOT EXISTS import_runs (
  id BIGSERIAL PRIMARY KEY, imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL, report JSONB NOT NULL
);
-- These source columns are complete in the Olist files and are required for
-- every child row.  ALTER keeps an already-created local/managed database in
-- sync with the canonical CREATE TABLE definition on the next startup.
ALTER TABLE order_items ALTER COLUMN order_id SET NOT NULL;
ALTER TABLE order_items ALTER COLUMN order_item_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN order_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN payment_sequential SET NOT NULL;
CREATE INDEX IF NOT EXISTS orders_purchase_idx ON orders(order_purchase_timestamp);
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(order_status);
CREATE INDEX IF NOT EXISTS customers_unique_idx ON customers(customer_unique_id);
CREATE INDEX IF NOT EXISTS customers_state_idx ON customers(customer_state);
CREATE INDEX IF NOT EXISTS items_product_idx ON order_items(product_id);
CREATE INDEX IF NOT EXISTS items_seller_idx ON order_items(seller_id);
CREATE INDEX IF NOT EXISTS reviews_order_idx ON reviews(order_id);
CREATE INDEX IF NOT EXISTS payments_type_idx ON payments(payment_type);
CREATE OR REPLACE VIEW order_facts AS
WITH items AS (
  SELECT order_id, SUM(price) AS item_value, SUM(freight_value) AS freight_value,
    COUNT(*) AS item_count FROM order_items GROUP BY order_id
), paid AS (
  SELECT order_id, SUM(payment_value) AS payment_value, COUNT(*) AS payment_count
  FROM payments GROUP BY order_id
), reviewed AS (
  SELECT DISTINCT ON(order_id) order_id, review_score FROM reviews
  ORDER BY order_id, review_creation_date DESC NULLS LAST, review_answer_timestamp DESC NULLS LAST, row_id DESC
)
SELECT o.*, c.customer_unique_id, c.customer_city, c.customer_state,
  COALESCE(i.item_value,0) AS item_value, COALESCE(i.freight_value,0) AS freight_value,
  COALESCE(i.item_count,0) AS item_count, COALESCE(p.payment_value,0) AS payment_value,
  COALESCE(p.payment_count,0) AS payment_count, r.review_score,
  CASE WHEN o.order_status='delivered' THEN COALESCE(i.item_value,0) ELSE 0 END AS revenue,
  CASE WHEN o.order_status='delivered' AND o.order_delivered_customer_date >= o.order_purchase_timestamp
    THEN EXTRACT(EPOCH FROM (o.order_delivered_customer_date-o.order_purchase_timestamp))/86400 END AS delivery_days,
  CASE WHEN o.order_status='delivered' AND o.order_delivered_customer_date IS NOT NULL
      AND o.order_estimated_delivery_date IS NOT NULL
    THEN o.order_delivered_customer_date::date <= o.order_estimated_delivery_date::date END AS on_time
FROM orders o JOIN customers c USING(customer_id)
LEFT JOIN items i USING(order_id) LEFT JOIN paid p USING(order_id) LEFT JOIN reviewed r USING(order_id);
CREATE MATERIALIZED VIEW IF NOT EXISTS analytics_orders AS SELECT * FROM order_facts WITH NO DATA;
CREATE UNIQUE INDEX IF NOT EXISTS analytics_order_id_idx ON analytics_orders(order_id);
CREATE INDEX IF NOT EXISTS analytics_purchase_idx ON analytics_orders(order_purchase_timestamp);
CREATE INDEX IF NOT EXISTS analytics_unique_customer_idx ON analytics_orders(customer_unique_id);

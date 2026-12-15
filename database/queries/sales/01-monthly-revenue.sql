-- Query ID: 01-monthly-revenue
-- Business question: How does delivered revenue trend by purchase month?
-- Objective: Establish the executive sales trend without multiplying orders by item or payment rows.
-- SQL concepts: GROUP BY, date functions, conditional aggregation, NULL handling
-- Metric definitions: Delivered revenue is the sum of item prices for delivered orders and excludes freight. All-order item value includes non-delivered statuses for context.
-- Output columns: month, delivered_orders, delivered_revenue, all_order_item_value, freight_value
-- Interpretation: Use the trend for historical demand context; boundary months are incomplete.
-- Limitations: This is observed marketplace history, not a forecast or current sales feed.
SELECT DATE_TRUNC('month', order_purchase_timestamp)::date AS month,
  COUNT(*) FILTER (WHERE order_status = 'delivered')::int AS delivered_orders,
  COALESCE(SUM(revenue), 0)::float8 AS delivered_revenue,
  COALESCE(SUM(item_value), 0)::float8 AS all_order_item_value,
  COALESCE(SUM(freight_value), 0)::float8 AS freight_value
FROM analytics_orders
GROUP BY 1
ORDER BY 1

-- Query ID: 05-order-status-performance
-- Business question: How do order volume and merchandise revenue vary by status?
-- Objective: Make delivered, canceled, unavailable, and other source statuses visible without relabeling them.
-- SQL concepts: GROUP BY, window aggregate, COALESCE, NULLIF
-- Metric definitions: Order share uses all orders. Delivered revenue is nonzero only for delivered orders; item value is shown for all statuses.
-- Output columns: status, orders, order_share_pct, delivered_revenue, item_value
-- Interpretation: Unavailable is not silently combined with canceled.
-- Limitations: Status is a source lifecycle label and does not explain the operational cause.
SELECT order_status AS status,
  COUNT(*)::int AS orders,
  ROUND(100 * COUNT(*) / NULLIF(SUM(COUNT(*)) OVER (), 0), 2)::float8 AS order_share_pct,
  COALESCE(SUM(revenue), 0)::float8 AS delivered_revenue,
  COALESCE(SUM(item_value), 0)::float8 AS item_value
FROM analytics_orders
GROUP BY order_status
ORDER BY orders DESC, status

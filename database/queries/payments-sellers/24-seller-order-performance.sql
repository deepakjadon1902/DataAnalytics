-- Query ID: 24-seller-order-performance
-- Business question: How do sellers perform across their attributed orders?
-- Objective: Measure seller order outcomes without double-counting sellers that share an order.
-- SQL concepts: CTE, DISTINCT, FILTER, HAVING
-- Metric definitions: An order is attributed once per seller when at least one source order-item row names that seller.
-- Output columns: seller_id, attributed_orders, delivered_orders, canceled_orders, delivered_rate_pct, canceled_rate_pct
-- Interpretation: Use with seller volume and geography; rates alone can mislead.
-- Limitations: Order status does not isolate seller responsibility from platform or carrier events.
WITH seller_orders AS (
  SELECT DISTINCT seller_id, order_id
  FROM order_items
)
SELECT so.seller_id,
  COUNT(*)::int AS attributed_orders,
  COUNT(*) FILTER (WHERE o.order_status = 'delivered')::int AS delivered_orders,
  COUNT(*) FILTER (WHERE o.order_status = 'canceled')::int AS canceled_orders,
  ROUND(100 * COUNT(*) FILTER (WHERE o.order_status = 'delivered') / NULLIF(COUNT(*), 0), 2)::float8 AS delivered_rate_pct,
  ROUND(100 * COUNT(*) FILTER (WHERE o.order_status = 'canceled') / NULLIF(COUNT(*), 0), 2)::float8 AS canceled_rate_pct
FROM seller_orders so
JOIN orders o USING (order_id)
GROUP BY so.seller_id
HAVING COUNT(*) >= 20
ORDER BY delivered_rate_pct DESC, attributed_orders DESC, so.seller_id
LIMIT 25

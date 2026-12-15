-- Query ID: 12-top-products-by-quantity
-- Business question: Which 20 products have the highest delivered unit volume?
-- Objective: Rank products by the number of order-item rows sold.
-- SQL concepts: GROUP BY, RANK, COUNT DISTINCT
-- Metric definitions: Each Olist order-item row represents one purchased unit; units_sold is COUNT(*) at product grain.
-- Output columns: product_id, units_sold, orders, revenue, quantity_rank
-- Interpretation: High unit volume indicates observed demand, not inventory availability.
-- Limitations: No inventory snapshots or product names are available.
SELECT i.product_id,
  COUNT(*)::int AS units_sold,
  COUNT(DISTINCT i.order_id)::int AS orders,
  SUM(i.price)::float8 AS revenue,
  RANK() OVER (ORDER BY COUNT(*) DESC)::int AS quantity_rank
FROM order_items i
JOIN orders o USING (order_id)
WHERE o.order_status = 'delivered'
GROUP BY i.product_id
ORDER BY units_sold DESC, i.product_id
LIMIT 20

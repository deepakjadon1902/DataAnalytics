-- Query ID: 23-top-sellers-by-value
-- Business question: Which 20 sellers lead in delivered merchandise sales value?
-- Objective: Attribute item price to the seller recorded on each order-item row.
-- SQL concepts: GROUP BY, DENSE_RANK, COUNT DISTINCT
-- Metric definitions: Seller sales value is delivered item price attributed to each seller on the source order-item row.
-- Output columns: seller_id, delivered_sales_value, units, orders, sales_rank
-- Interpretation: A seller can appear on multi-seller orders; item attribution avoids assigning the full order to each seller.
-- Limitations: This is merchandise value, not seller payout, commission, profit, or service-adjusted sales.
SELECT i.seller_id,
  SUM(i.price)::float8 AS delivered_sales_value,
  COUNT(*)::int AS units,
  COUNT(DISTINCT i.order_id)::int AS orders,
  DENSE_RANK() OVER (ORDER BY SUM(i.price) DESC)::int AS sales_rank
FROM order_items i
JOIN orders o USING (order_id)
WHERE o.order_status = 'delivered'
GROUP BY i.seller_id
ORDER BY delivered_sales_value DESC, i.seller_id
LIMIT 20

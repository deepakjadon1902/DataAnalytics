-- Query ID: 25-seller-delivery-performance
-- Business question: Which sellers have the strongest delivery performance?
-- Objective: Compare seller-associated delivery outcomes using deduplicated seller/order pairs.
-- SQL concepts: CTE, DISTINCT, FILTER, HAVING, RANK, NULLIF
-- Metric definitions: Seller delivery uses an order once per associated seller; on-time percentage uses eligible delivered orders with both promised and actual dates.
-- Output columns: seller_id, delivered_orders, eligible_deliveries, on_time_pct, average_delivery_days, average_review_score, performance_rank
-- Interpretation: High performance should be reviewed alongside sample size, destination mix, and carrier context.
-- Limitations: Seller delivery performance is associated, not a causal seller scorecard.
WITH seller_orders AS (
  SELECT DISTINCT seller_id, order_id
  FROM order_items
), eligible AS (
  SELECT so.seller_id, f.order_id, f.delivery_days, f.on_time, f.review_score
  FROM seller_orders so
  JOIN analytics_orders f USING (order_id)
  WHERE f.order_status = 'delivered'
)
SELECT seller_id,
  COUNT(*)::int AS delivered_orders,
  COUNT(*) FILTER (WHERE on_time IS NOT NULL)::int AS eligible_deliveries,
  ROUND(100 * COUNT(*) FILTER (WHERE on_time) / NULLIF(COUNT(*) FILTER (WHERE on_time IS NOT NULL), 0), 2)::float8 AS on_time_pct,
  ROUND(AVG(delivery_days), 2)::float8 AS average_delivery_days,
  ROUND(AVG(review_score), 2)::float8 AS average_review_score,
  RANK() OVER (ORDER BY 100 * COUNT(*) FILTER (WHERE on_time) / NULLIF(COUNT(*) FILTER (WHERE on_time IS NOT NULL), 0) DESC NULLS LAST)::int AS performance_rank
FROM eligible
GROUP BY seller_id
HAVING COUNT(*) FILTER (WHERE on_time IS NOT NULL) >= 20
ORDER BY on_time_pct DESC NULLS LAST, average_delivery_days, seller_id
LIMIT 25

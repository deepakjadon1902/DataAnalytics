-- Query ID: 07-repeat-purchase-rate
-- Business question: What percentage of unique customers made repeat delivered purchases?
-- Objective: Measure repeat purchasing without confusing per-order customer_id with customer_unique_id.
-- SQL concepts: CTE, conditional aggregation, NULLIF
-- Metric definitions: Repeat means more than one delivered order for the same customer_unique_id.
-- Output columns: unique_customers, repeat_customers, one_time_customers, repeat_rate_pct
-- Interpretation: Use as an observed retention signal for this marketplace window.
-- Limitations: Customers may have purchased before or after the dataset period.
WITH customer_orders AS (
  SELECT customer_unique_id, COUNT(*) AS delivered_orders
  FROM analytics_orders
  WHERE order_status = 'delivered'
  GROUP BY customer_unique_id
)
SELECT COUNT(*)::int AS unique_customers,
  COUNT(*) FILTER (WHERE delivered_orders > 1)::int AS repeat_customers,
  COUNT(*) FILTER (WHERE delivered_orders = 1)::int AS one_time_customers,
  ROUND(100 * COUNT(*) FILTER (WHERE delivered_orders > 1) / NULLIF(COUNT(*), 0), 2)::float8 AS repeat_rate_pct
FROM customer_orders

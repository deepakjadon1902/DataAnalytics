-- Query ID: 18-delayed-delivery-by-state
-- Business question: Which customer states have the most delayed deliveries?
-- Objective: Compare state-level delivery performance with a minimum eligible sample.
-- SQL concepts: GROUP BY, HAVING, conditional aggregation, NULLIF
-- Metric definitions: Delay percentage is delayed eligible deliveries divided by eligible deliveries; states require at least 50 eligible deliveries.
-- Output columns: state, eligible_deliveries, delayed_deliveries, delay_pct, average_delivery_days
-- Interpretation: High delay rates identify locations for carrier and service-level investigation.
-- Limitations: Geography, carrier, seller mix, and promised-date setting are confounded.
SELECT customer_state AS state,
  COUNT(*) FILTER (WHERE on_time IS NOT NULL)::int AS eligible_deliveries,
  COUNT(*) FILTER (WHERE on_time = false)::int AS delayed_deliveries,
  ROUND(100.0 * COUNT(*) FILTER (WHERE on_time = false)
    / NULLIF(COUNT(*) FILTER (WHERE on_time IS NOT NULL), 0), 2)::float8 AS delay_pct,
  ROUND(AVG(delivery_days), 2)::float8 AS average_delivery_days
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY customer_state
HAVING COUNT(*) FILTER (WHERE on_time IS NOT NULL) >= 50
ORDER BY delay_pct DESC, delayed_deliveries DESC

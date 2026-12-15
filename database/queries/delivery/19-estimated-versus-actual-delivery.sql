-- Query ID: 19-estimated-versus-actual-delivery
-- Business question: How do estimated and actual delivery durations compare?
-- Objective: Compare purchase-to-estimate duration with purchase-to-customer-delivery duration by cohort month.
-- SQL concepts: date functions, conditional aggregation, timestamp arithmetic, NULL handling
-- Metric definitions: Estimated duration is estimated delivery timestamp minus purchase timestamp; actual duration uses the customer delivery timestamp.
-- Output columns: month, eligible_orders, actual_days, estimated_days, actual_minus_estimated_days
-- Interpretation: Positive actual-minus-estimated values indicate delivery later than the original estimate on average.
-- Limitations: The source does not reveal promise revisions or timezone offsets.
SELECT DATE_TRUNC('month', order_purchase_timestamp)::date AS month,
  COUNT(*) FILTER (WHERE delivery_days IS NOT NULL AND order_estimated_delivery_date IS NOT NULL)::int AS eligible_orders,
  ROUND(AVG(delivery_days) FILTER (WHERE delivery_days IS NOT NULL), 2)::float8 AS actual_days,
  ROUND(AVG(EXTRACT(EPOCH FROM (order_estimated_delivery_date - order_purchase_timestamp)) / 86400)
    FILTER (WHERE delivery_days IS NOT NULL AND order_estimated_delivery_date IS NOT NULL), 2)::float8 AS estimated_days,
  ROUND(AVG(delivery_days - EXTRACT(EPOCH FROM (order_estimated_delivery_date - order_purchase_timestamp)) / 86400)
    FILTER (WHERE delivery_days IS NOT NULL AND order_estimated_delivery_date IS NOT NULL), 2)::float8 AS actual_minus_estimated_days
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY 1
ORDER BY 1

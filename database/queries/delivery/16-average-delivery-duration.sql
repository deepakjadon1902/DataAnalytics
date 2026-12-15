-- Query ID: 16-average-delivery-duration
-- Business question: How long does delivery take on average?
-- Objective: Measure actual customer delivery duration and disclose missing or anomalous timestamps.
-- SQL concepts: conditional aggregation, NULL handling, timestamp comparisons
-- Metric definitions: Duration is customer delivery timestamp minus purchase timestamp in fractional days; null durations are excluded from the average.
-- Output columns: valid_deliveries, average_delivery_days, missing_delivery_timestamp, negative_duration_anomalies, carrier_before_purchase_anomalies
-- Interpretation: The average describes delivered orders with valid actual delivery timestamps.
-- Limitations: The source has no timezone offsets and includes incomplete lifecycle records.
SELECT COUNT(*) FILTER (WHERE order_status = 'delivered' AND delivery_days IS NOT NULL)::int AS valid_deliveries,
  ROUND(AVG(delivery_days) FILTER (WHERE order_status = 'delivered'), 2)::float8 AS average_delivery_days,
  COUNT(*) FILTER (WHERE order_status = 'delivered' AND order_delivered_customer_date IS NULL)::int AS missing_delivery_timestamp,
  COUNT(*) FILTER (WHERE order_delivered_customer_date < order_purchase_timestamp)::int AS negative_duration_anomalies,
  COUNT(*) FILTER (WHERE order_delivered_carrier_date < order_purchase_timestamp)::int AS carrier_before_purchase_anomalies
FROM analytics_orders

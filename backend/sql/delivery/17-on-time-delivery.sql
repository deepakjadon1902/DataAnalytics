-- Query ID: 17-on-time-delivery
-- Business question: What percentage of eligible deliveries arrived on time?
-- Objective: Measure promised-date adherence using actual and estimated customer delivery dates.
-- SQL concepts: conditional aggregation, NULLIF, boolean flags
-- Metric definitions: On time means actual customer delivery calendar date is on or before estimated delivery calendar date. Only orders with both dates enter the denominator.
-- Output columns: eligible_deliveries, on_time_deliveries, delayed_deliveries, on_time_pct
-- Interpretation: A delayed delivery is late relative to the source promise, not relative to carrier handoff.
-- Limitations: Estimated dates may be updated operationally before they appear in the source snapshot.
SELECT COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time IS NOT NULL)::int AS eligible_deliveries,
  COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time)::int AS on_time_deliveries,
  COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time = false)::int AS delayed_deliveries,
  ROUND(100.0 * COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time)
    / NULLIF(COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time IS NOT NULL), 0), 2)::float8 AS on_time_pct
FROM analytics_orders

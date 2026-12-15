-- Query ID: 20-delivery-review-relationship
-- Business question: How are delivery outcomes associated with review scores?
-- Objective: Compare order review experience for on-time versus delayed eligible deliveries.
-- SQL concepts: CASE WHEN, GROUP BY, conditional aggregation, NULLIF
-- Metric definitions: Review score is the latest source review selected per order; delivery outcome uses the on_time flag.
-- Output columns: delivery_outcome, reviewed_orders, average_review_score, low_score_orders, low_score_pct
-- Interpretation: Differences are associations and do not prove delivery caused the score.
-- Limitations: Reviews cover order experience and may include product, seller, payment, and support factors.
SELECT CASE WHEN on_time THEN 'On time' ELSE 'Delayed' END AS delivery_outcome,
  COUNT(*)::int AS reviewed_orders,
  ROUND(AVG(review_score), 2)::float8 AS average_review_score,
  COUNT(*) FILTER (WHERE review_score <= 2)::int AS low_score_orders,
  ROUND(100.0 * COUNT(*) FILTER (WHERE review_score <= 2) / NULLIF(COUNT(*), 0), 2)::float8 AS low_score_pct
FROM analytics_orders
WHERE order_status = 'delivered' AND on_time IS NOT NULL AND review_score IS NOT NULL
GROUP BY 1
ORDER BY delivery_outcome

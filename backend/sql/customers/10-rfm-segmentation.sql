-- Query ID: 10-rfm-segmentation
-- Business question: What is the observed RFM customer segmentation?
-- Objective: Summarize recency, frequency, and monetary value using explicit reproducible thresholds.
-- SQL concepts: CTEs, CASE WHEN, NTILE, window function, NULL handling
-- Metric definitions: Reference date is one day after the latest purchase. R uses 30/60/120/240-day thresholds, F uses 1/2/3/4/5+ delivered orders, and M uses five equal-sized monetary buckets.
-- Output columns: segment, customers, average_recency_days, average_frequency, monetary_value, average_rfm_score
-- Interpretation: Segments support prioritization, not causal customer profiling.
-- Limitations: M is based on observed delivered merchandise value and the dataset window only.
WITH snapshot AS (
  SELECT (MAX(order_purchase_timestamp)::date + 1) AS reference_date
  FROM analytics_orders
), customer_metrics AS (
  SELECT f.customer_unique_id,
    (s.reference_date - MAX(f.order_purchase_timestamp)::date)::int AS recency,
    COUNT(*)::int AS frequency,
    SUM(f.revenue) AS monetary
  FROM analytics_orders f CROSS JOIN snapshot s
  WHERE f.order_status = 'delivered'
  GROUP BY f.customer_unique_id, s.reference_date
), scored AS (
  SELECT *,
    CASE WHEN recency <= 30 THEN 5 WHEN recency <= 60 THEN 4 WHEN recency <= 120 THEN 3 WHEN recency <= 240 THEN 2 ELSE 1 END AS r_score,
    CASE WHEN frequency >= 5 THEN 5 WHEN frequency = 4 THEN 4 WHEN frequency = 3 THEN 3 WHEN frequency = 2 THEN 2 ELSE 1 END AS f_score,
    (6 - NTILE(5) OVER (ORDER BY monetary, customer_unique_id))::int AS m_score
  FROM customer_metrics
), segmented AS (
  SELECT *, CASE
    WHEN r_score >= 4 AND f_score >= 3 THEN 'Champions'
    WHEN f_score >= 2 AND r_score >= 3 THEN 'Loyal customers'
    WHEN r_score >= 4 AND f_score = 1 THEN 'New customers'
    WHEN r_score >= 3 THEN 'Potential loyalists'
    WHEN f_score >= 2 AND r_score <= 2 THEN 'At risk'
    ELSE 'Hibernating'
  END AS segment
  FROM scored
)
SELECT segment, COUNT(*)::int AS customers,
  ROUND(AVG(recency), 2)::float8 AS average_recency_days,
  ROUND(AVG(frequency), 2)::float8 AS average_frequency,
  SUM(monetary)::float8 AS monetary_value,
  ROUND(AVG(r_score + f_score + m_score), 2)::float8 AS average_rfm_score
FROM segmented
GROUP BY segment
ORDER BY monetary_value DESC

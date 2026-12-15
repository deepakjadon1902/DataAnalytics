-- Query ID: 02-month-over-month-growth
-- Business question: What is month-over-month delivered revenue growth?
-- Objective: Compare each observed month with its immediately preceding observed month.
-- SQL concepts: CTE, LAG, window function, NULLIF
-- Metric definitions: Growth percentage is (current delivered revenue - previous delivered revenue) / previous delivered revenue.
-- Output columns: month, revenue, previous_revenue, growth_pct
-- Interpretation: A null first month is expected because it has no prior comparison.
-- Limitations: Month length, seasonality, and incomplete boundary months affect comparisons.
WITH monthly AS (
  SELECT DATE_TRUNC('month', order_purchase_timestamp)::date AS month,
    SUM(revenue) AS revenue
  FROM analytics_orders
  GROUP BY 1
), changes AS (
  SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS previous_revenue
  FROM monthly
)
SELECT month, revenue::float8, previous_revenue::float8,
  ROUND(100 * (revenue - previous_revenue) / NULLIF(previous_revenue, 0), 2)::float8 AS growth_pct
FROM changes
ORDER BY month

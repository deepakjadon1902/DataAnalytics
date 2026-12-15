-- Query ID: 08-customer-purchase-frequency
-- Business question: How frequently do unique customers purchase?
-- Objective: Show the distribution of delivered order frequency across unique customers.
-- SQL concepts: CTE, CASE WHEN, window aggregate, NULLIF
-- Metric definitions: Frequency counts delivered orders per customer_unique_id; 5+ is an open-ended bucket.
-- Output columns: purchase_frequency, customers, customer_share_pct
-- Interpretation: The one-order bucket provides a baseline for retention work.
-- Limitations: Frequency is not a forecast of future purchases.
WITH frequency AS (
  SELECT customer_unique_id, COUNT(*) AS delivered_orders
  FROM analytics_orders
  WHERE order_status = 'delivered'
  GROUP BY customer_unique_id
), buckets AS (
  SELECT CASE WHEN delivered_orders >= 5 THEN '5+' ELSE delivered_orders::text END AS purchase_frequency,
    COUNT(*) AS customers
  FROM frequency
  GROUP BY 1
)
SELECT purchase_frequency, customers::int,
  ROUND(100 * customers / NULLIF(SUM(customers) OVER (), 0), 2)::float8 AS customer_share_pct
FROM buckets
ORDER BY CASE WHEN purchase_frequency = '5+' THEN 5 ELSE purchase_frequency::int END

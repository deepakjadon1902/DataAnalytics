-- Query ID: 06-top-customers-by-value
-- Business question: Which 20 unique customers have the highest delivered purchasing value?
-- Objective: Identify high-value observed customers using cross-order customer_unique_id.
-- SQL concepts: GROUP BY, DENSE_RANK, LIMIT
-- Metric definitions: Monetary value is observed delivered merchandise value summed across a customer_unique_id.
-- Output columns: customer_unique_id, delivered_orders, monetary_value, last_purchase, value_rank
-- Interpretation: These are high-value observed marketplace customers, not verified lifetime-value accounts.
-- Limitations: The dataset covers a finite historical window and contains anonymized identities.
SELECT customer_unique_id,
  COUNT(*)::int AS delivered_orders,
  SUM(revenue)::float8 AS monetary_value,
  MAX(order_purchase_timestamp)::date AS last_purchase,
  DENSE_RANK() OVER (ORDER BY SUM(revenue) DESC)::int AS value_rank
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY customer_unique_id
ORDER BY monetary_value DESC, customer_unique_id
LIMIT 20

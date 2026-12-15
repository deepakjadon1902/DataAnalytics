-- Query ID: 21-payment-method-distribution
-- Business question: How is delivered payment value distributed by method?
-- Objective: Describe payment method mix while preserving the distinction between payment value and merchandise revenue.
-- SQL concepts: CTE, GROUP BY, COUNT DISTINCT, window aggregate, NULLIF
-- Metric definitions: Payment value is the source payment allocation total and can include freight or adjustments; it is not delivered item revenue.
-- Output columns: method, payment_value, payment_records, orders, payment_value_share_pct
-- Interpretation: Use payment records and distinct orders together because one order can have multiple payment rows.
-- Limitations: Payment method does not indicate authorization success, fraud, or customer profitability.
WITH method_totals AS (
  SELECT p.payment_type AS method,
    SUM(p.payment_value) AS payment_value,
    COUNT(*) AS payment_records,
    COUNT(DISTINCT p.order_id) AS orders
  FROM payments p
  JOIN orders o USING (order_id)
  WHERE o.order_status = 'delivered'
  GROUP BY p.payment_type
)
SELECT method, payment_value::float8, payment_records::int, orders::int,
  ROUND(100 * payment_value / NULLIF(SUM(payment_value) OVER (), 0), 2)::float8 AS payment_value_share_pct
FROM method_totals
ORDER BY payment_value DESC

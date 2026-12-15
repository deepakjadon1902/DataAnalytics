-- Business question: How do revenue and orders change each month?
-- Explanation: Groups the one-row-per-order fact by purchase month.
-- Interpretation: Compare revenue and order volume without multiplying orders by items or payments.
SELECT TO_CHAR(order_purchase_timestamp,'YYYY-MM') AS month, SUM(revenue)::float8 AS revenue,COUNT(*)::int AS orders FROM analytics_orders GROUP BY 1 ORDER BY 1;

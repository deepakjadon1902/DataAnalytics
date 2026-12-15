-- Business question: How does on-time performance change month to month?
-- Explanation: Groups by purchase month to keep the same cohort convention as sales.
-- Interpretation: Very small boundary-month cohorts may be unrepresentative.
SELECT TO_CHAR(order_purchase_timestamp,'YYYY-MM') AS month,100.0*COUNT(*) FILTER(WHERE on_time)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate,AVG(delivery_days)::float8 AS delivery_days FROM analytics_orders WHERE order_status='delivered' GROUP BY 1 ORDER BY 1;

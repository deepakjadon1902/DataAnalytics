-- Business question: How does the cancellation rate change?
-- Explanation: Counts canceled orders once and divides by all orders in that month.
-- Interpretation: Investigate sustained increases while checking small monthly sample sizes.
SELECT TO_CHAR(order_purchase_timestamp,'YYYY-MM') AS month,COUNT(*) FILTER(WHERE order_status='canceled')::int AS cancelled,ROUND(100.0*COUNT(*) FILTER(WHERE order_status='canceled')/COUNT(*),2)::float8 AS cancellation_rate FROM orders GROUP BY 1 ORDER BY 1;

-- Business question: Which payment methods account for payment value?
-- Explanation: Payment value is aggregated separately from order items.
-- Interpretation: Payment value can include freight and is separate from merchandise revenue.
SELECT payment_type AS method,SUM(payment_value)::float8 AS payment_value,COUNT(DISTINCT p.order_id)::int AS orders FROM payments p JOIN orders o USING(order_id) WHERE o.order_status='delivered' GROUP BY 1 ORDER BY payment_value DESC;

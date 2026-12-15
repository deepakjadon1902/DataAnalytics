-- Business question: How often do orders have multiple payment records?
-- Explanation: Aggregates payment records per order before counting orders.
-- Interpretation: This explains why summing joined raw item and payment rows is unsafe.
WITH counts AS (SELECT order_id,COUNT(*) AS records FROM payments GROUP BY order_id) SELECT CASE WHEN records=1 THEN 'One payment' ELSE 'Multiple payments' END AS label,COUNT(*)::int AS orders FROM counts GROUP BY 1;

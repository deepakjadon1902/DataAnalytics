-- Business question: How are orders distributed across statuses?
-- Explanation: A window total provides each status share.
-- Interpretation: Orders labeled unavailable are separate from canceled orders.
SELECT order_status AS status,COUNT(*)::int AS orders,ROUND(100.0*COUNT(*)/SUM(COUNT(*)) OVER(),2)::float8 AS share FROM orders GROUP BY 1 ORDER BY orders DESC;

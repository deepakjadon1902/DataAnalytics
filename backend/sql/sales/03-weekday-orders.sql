-- Business question: Which weekdays attract the most orders?
-- Explanation: Uses the source purchase timestamp and ISO weekday numbering.
-- Interpretation: Useful for planning customer support coverage.
SELECT TO_CHAR(order_purchase_timestamp,'Day') AS weekday,EXTRACT(ISODOW FROM order_purchase_timestamp)::int AS day,COUNT(*)::int AS orders,SUM(revenue)::float8 AS revenue FROM analytics_orders GROUP BY 1,2 ORDER BY 2;

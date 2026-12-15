-- Business question: What revenue follows each month?
-- Explanation: Demonstrates LEAD over chronologically ordered observed months.
-- Interpretation: The next month is an observed historical value, not a forecast.
WITH monthly AS (SELECT DATE_TRUNC('month',order_purchase_timestamp) AS month,SUM(revenue) AS revenue FROM analytics_orders GROUP BY 1) SELECT TO_CHAR(month,'YYYY-MM') AS month,revenue::float8,LEAD(revenue) OVER(ORDER BY month)::float8 AS next_month_revenue FROM monthly ORDER BY month;

-- Business question: What is month-over-month revenue growth?
-- Explanation: Uses LAG to compare adjacent months, with a null denominator guard.
-- Interpretation: Partial opening and closing months require caution when comparing growth.
WITH monthly AS (SELECT DATE_TRUNC('month',order_purchase_timestamp) AS month,SUM(revenue) AS revenue FROM analytics_orders GROUP BY 1) SELECT TO_CHAR(month,'YYYY-MM') AS month,revenue::float8,LAG(revenue) OVER(ORDER BY month)::float8 AS previous_revenue,ROUND(100*(revenue-LAG(revenue) OVER(ORDER BY month))/NULLIF(LAG(revenue) OVER(ORDER BY month),0),2)::float8 AS growth FROM monthly ORDER BY month;

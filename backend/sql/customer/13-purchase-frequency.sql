-- Business question: How many orders does a typical customer place?
-- Explanation: A CTE computes purchase counts before grouping customers.
-- Interpretation: The first bucket provides the one-time customer baseline.
WITH frequency AS (SELECT customer_unique_id,COUNT(*) AS orders FROM analytics_orders WHERE order_status='delivered' GROUP BY 1) SELECT CASE WHEN orders>=4 THEN '4+' ELSE orders::text END AS purchase_count,COUNT(*)::int AS customers FROM frequency GROUP BY 1 ORDER BY 1;

-- Business question: How many purchasing customers are acquired each month?
-- Explanation: First purchase is the first delivered order observed in this dataset.
-- Interpretation: It may not be the customer’s actual first-ever marketplace purchase.
WITH first_order AS (SELECT customer_unique_id,MIN(order_purchase_timestamp) AS first_purchase FROM analytics_orders WHERE order_status='delivered' GROUP BY 1) SELECT TO_CHAR(first_purchase,'YYYY-MM') AS cohort,COUNT(*)::int AS customers FROM first_order GROUP BY 1 ORDER BY 1;

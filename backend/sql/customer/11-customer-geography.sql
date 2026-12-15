-- Business question: Where do purchasing customers live?
-- Explanation: Uses the customer address attached to each order.
-- Interpretation: Regional performance should be interpreted with regional order volume.
SELECT customer_state AS state,COUNT(DISTINCT customer_unique_id)::int AS customers,COUNT(*)::int AS orders,SUM(revenue)::float8 AS revenue FROM analytics_orders WHERE order_status='delivered' GROUP BY 1 ORDER BY customers DESC;

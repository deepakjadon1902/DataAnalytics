-- Business question: Which customers returned to purchase again?
-- Explanation: Uses the cross-order customer_unique_id, not the per-order customer_id.
-- Interpretation: Repeat purchasing may be low because the dataset covers a limited marketplace observation window.
SELECT customer_unique_id,COUNT(*)::int AS orders,SUM(revenue)::float8 AS revenue FROM analytics_orders WHERE order_status='delivered' GROUP BY customer_unique_id HAVING COUNT(*)>1 ORDER BY orders DESC,revenue DESC LIMIT 25;

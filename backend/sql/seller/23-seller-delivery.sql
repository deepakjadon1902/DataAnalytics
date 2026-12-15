-- Business question: Which sellers have poor delivery performance on at least 20 orders?
-- Explanation: Deduplicates seller/order pairs and applies a minimum sample size.
-- Interpretation: Delivery performance also depends on geography and carrier service.
WITH seller_orders AS (SELECT DISTINCT seller_id,order_id FROM order_items) SELECT seller_id,COUNT(*)::int AS orders,100.0*COUNT(*) FILTER(WHERE on_time)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate,AVG(delivery_days)::float8 AS delivery_days FROM seller_orders JOIN analytics_orders USING(order_id) WHERE order_status='delivered' GROUP BY seller_id HAVING COUNT(*)>=20 ORDER BY on_time_rate ASC NULLS LAST LIMIT 25;

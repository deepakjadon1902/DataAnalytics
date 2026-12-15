-- Business question: Which sellers lead in delivered merchandise value?
-- Explanation: Attributes each item value to its actual seller.
-- Interpretation: Revenue is merchandise value, not the seller’s net proceeds or profit.
SELECT seller_id,SUM(price)::float8 AS revenue,COUNT(DISTINCT i.order_id)::int AS orders,DENSE_RANK() OVER(ORDER BY SUM(price) DESC)::int AS rank FROM order_items i JOIN orders o USING(order_id) WHERE o.order_status='delivered' GROUP BY seller_id ORDER BY rank LIMIT 25;

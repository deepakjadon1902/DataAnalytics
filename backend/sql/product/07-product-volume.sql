-- Business question: Which products have the highest unit volume?
-- Explanation: Each order-item row represents one unit in Olist.
-- Interpretation: Source product identifiers are hashes because product names are not provided.
SELECT product_id,COUNT(*)::int AS quantity,SUM(price)::float8 AS revenue,RANK() OVER(ORDER BY COUNT(*) DESC)::int AS rank FROM order_items JOIN orders USING(order_id) WHERE order_status='delivered' GROUP BY product_id ORDER BY rank,product_id LIMIT 25;

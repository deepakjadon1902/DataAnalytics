-- Business question: Which categories lead in delivered merchandise value?
-- Explanation: Ranks actual item values on delivered orders with DENSE_RANK.
-- Interpretation: Merchandise value excludes freight and is not profit.
SELECT COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized') AS category,SUM(i.price)::float8 AS revenue,DENSE_RANK() OVER(ORDER BY SUM(i.price) DESC)::int AS rank FROM order_items i JOIN orders o USING(order_id) JOIN products p USING(product_id) LEFT JOIN product_categories pc USING(product_category_name) WHERE o.order_status='delivered' GROUP BY 1 ORDER BY rank LIMIT 30;

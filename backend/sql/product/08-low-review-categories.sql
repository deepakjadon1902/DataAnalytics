-- Business question: Which categories have lower reviews on meaningful samples?
-- Explanation: Deduplicates order/category pairs before joining the latest review.
-- Interpretation: Ratings describe the order experience, not a verified individual product review.
WITH category_orders AS (SELECT DISTINCT i.order_id,COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized') AS category FROM order_items i JOIN products p USING(product_id) LEFT JOIN product_categories pc USING(product_category_name)) SELECT category,AVG(f.review_score)::float8 AS review_score,COUNT(*)::int AS orders FROM category_orders c JOIN analytics_orders f USING(order_id) WHERE review_score IS NOT NULL GROUP BY category HAVING COUNT(*)>=100 ORDER BY review_score LIMIT 20;

-- Business question: What is monthly category demand?
-- Explanation: A multiple-table join relates delivered item demand to purchase month.
-- Interpretation: This is observed historical demand, not an inventory forecast.
SELECT TO_CHAR(o.order_purchase_timestamp,'YYYY-MM') AS month,COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized') AS category,COUNT(*)::int AS quantity FROM order_items i JOIN orders o USING(order_id) JOIN products p USING(product_id) LEFT JOIN product_categories pc USING(product_category_name) WHERE o.order_status='delivered' GROUP BY 1,2 ORDER BY quantity DESC LIMIT 100;

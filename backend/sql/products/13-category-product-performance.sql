-- Query ID: 13-category-product-performance
-- Business question: How does each category perform across products, units, revenue, and reviews?
-- Objective: Combine demand, value, breadth, and order-level review experience at category grain.
-- SQL concepts: CTEs, LEFT JOIN, DISTINCT, GROUP BY, NULL handling
-- Metric definitions: Average review is calculated once per order/category pair to prevent item fan-out from weighting multi-item orders.
-- Output columns: category, products, units, orders, revenue, average_review_score
-- Interpretation: Use category breadth and review score together when prioritizing assortments.
-- Limitations: Reviews describe the order experience, not independently verified product ratings.
WITH category_items AS (
  SELECT i.order_id, i.product_id, i.price,
    COALESCE(pc.product_category_name_english, p.product_category_name, 'uncategorized') AS category
  FROM order_items i
  JOIN orders o USING (order_id)
  JOIN products p USING (product_id)
  LEFT JOIN product_categories pc USING (product_category_name)
  WHERE o.order_status = 'delivered'
), category_reviews AS (
  SELECT category, AVG(f.review_score) AS average_review_score
  FROM (SELECT DISTINCT order_id, category FROM category_items) c
  JOIN analytics_orders f USING (order_id)
  WHERE f.review_score IS NOT NULL
  GROUP BY category
)
SELECT c.category, COUNT(DISTINCT c.product_id)::int AS products,
  COUNT(*)::int AS units, COUNT(DISTINCT c.order_id)::int AS orders,
  SUM(c.price)::float8 AS revenue, r.average_review_score::float8
FROM category_items c
LEFT JOIN category_reviews r USING (category)
GROUP BY c.category, r.average_review_score
ORDER BY revenue DESC

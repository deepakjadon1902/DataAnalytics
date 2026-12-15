-- Query ID: 11-top-products-by-revenue
-- Business question: Which 20 products lead in delivered revenue?
-- Objective: Rank products by delivered item value using actual order-item rows.
-- SQL concepts: CTE, JOIN, DENSE_RANK, COUNT DISTINCT
-- Metric definitions: Product revenue is the sum of delivered order-item price, excluding freight and profit.
-- Output columns: product_id, category, revenue, units, orders, revenue_rank
-- Interpretation: Compare units and orders alongside revenue to identify price-mix effects.
-- Limitations: Product names and procurement costs are not provided.
WITH product_sales AS (
  SELECT i.product_id,
    COALESCE(pc.product_category_name_english, p.product_category_name, 'uncategorized') AS category,
    SUM(i.price) AS revenue, COUNT(*) AS units, COUNT(DISTINCT i.order_id) AS orders
  FROM order_items i
  JOIN orders o USING (order_id)
  JOIN products p USING (product_id)
  LEFT JOIN product_categories pc USING (product_category_name)
  WHERE o.order_status = 'delivered'
  GROUP BY i.product_id, category
)
SELECT product_id, category, revenue::float8, units::int, orders::int,
  DENSE_RANK() OVER (ORDER BY revenue DESC)::int AS revenue_rank
FROM product_sales
ORDER BY revenue DESC, product_id
LIMIT 20

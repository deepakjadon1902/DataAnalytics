-- Query ID: 04-category-revenue-contribution
-- Business question: Which product categories contribute the most delivered revenue?
-- Objective: Rank category merchandise value and show each category’s share of delivered merchandise revenue.
-- SQL concepts: CTE, LEFT JOIN, GROUP BY, subquery, NULLIF
-- Metric definitions: Category revenue is delivered item price attributed to the product category; freight is excluded.
-- Output columns: category, revenue, units, orders, revenue_contribution_pct
-- Interpretation: Compare contribution with units and orders to distinguish price mix from demand volume.
-- Limitations: Products without a category are grouped as uncategorized.
WITH category_revenue AS (
  SELECT COALESCE(pc.product_category_name_english, p.product_category_name, 'uncategorized') AS category,
    SUM(i.price) AS revenue,
    COUNT(*) AS units,
    COUNT(DISTINCT i.order_id) AS orders
  FROM order_items i
  JOIN orders o USING (order_id)
  JOIN products p USING (product_id)
  LEFT JOIN product_categories pc USING (product_category_name)
  WHERE o.order_status = 'delivered'
  GROUP BY 1
), totals AS (SELECT SUM(revenue) AS total_revenue FROM category_revenue)
SELECT category, revenue::float8, units::int, orders::int,
  ROUND(100 * revenue / NULLIF(total_revenue, 0), 2)::float8 AS revenue_contribution_pct
FROM category_revenue CROSS JOIN totals
ORDER BY revenue DESC

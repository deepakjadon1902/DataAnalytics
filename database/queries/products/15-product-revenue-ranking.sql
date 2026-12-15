-- Query ID: 15-product-revenue-ranking
-- Business question: What is each product’s revenue contribution and rank?
-- Objective: Show product-level share of delivered merchandise revenue across the entire catalog.
-- SQL concepts: CTE, subquery, RANK, NULLIF
-- Metric definitions: Contribution is a product’s delivered item value divided by delivered item value across all products.
-- Output columns: product_id, revenue, revenue_contribution_pct, revenue_rank
-- Interpretation: A small percentage is expected because the catalog is broad and anonymized.
-- Limitations: This is not margin, profit, inventory share, or market share.
WITH product_revenue AS (
  SELECT i.product_id, SUM(i.price) AS revenue
  FROM order_items i
  JOIN orders o USING (order_id)
  WHERE o.order_status = 'delivered'
  GROUP BY i.product_id
), totals AS (SELECT SUM(revenue) AS total_revenue FROM product_revenue)
SELECT product_id, revenue::float8,
  ROUND(100 * revenue / NULLIF(total_revenue, 0), 4)::float8 AS revenue_contribution_pct,
  RANK() OVER (ORDER BY revenue DESC)::int AS revenue_rank
FROM product_revenue CROSS JOIN totals
ORDER BY revenue DESC, product_id
LIMIT 20

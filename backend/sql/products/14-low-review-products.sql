-- Query ID: 14-low-review-products
-- Business question: Which products have low review scores on meaningful samples?
-- Objective: Find products associated with low order review experience while enforcing a minimum sample.
-- SQL concepts: CTE, DISTINCT, HAVING, RANK
-- Metric definitions: A product is eligible only when at least 20 delivered orders with a latest review are associated with it.
-- Output columns: product_id, average_review_score, reviewed_orders, low_score_rank
-- Interpretation: Investigate low-score products with their seller and delivery context.
-- Limitations: The score is an order-level proxy and does not isolate product quality from service quality.
WITH product_order_reviews AS (
  SELECT DISTINCT i.product_id, i.order_id
  FROM order_items i
  JOIN orders o USING (order_id)
  WHERE o.order_status = 'delivered'
), scored AS (
  SELECT p.product_id, AVG(f.review_score) AS average_review_score,
    COUNT(*) AS reviewed_orders
  FROM product_order_reviews p
  JOIN analytics_orders f USING (order_id)
  WHERE f.review_score IS NOT NULL
  GROUP BY p.product_id
  HAVING COUNT(*) >= 20
)
SELECT product_id, average_review_score::float8, reviewed_orders::int,
  RANK() OVER (ORDER BY average_review_score)::int AS low_score_rank
FROM scored
ORDER BY average_review_score, reviewed_orders DESC, product_id
LIMIT 20

-- Query ID: 09-state-customer-revenue-distribution
-- Business question: How are unique customers, orders, and revenue distributed by state?
-- Objective: Compare geographic customer reach and delivered merchandise value.
-- SQL concepts: GROUP BY, COUNT DISTINCT, window aggregate, NULLIF
-- Metric definitions: State is the customer state attached to the order; revenue is delivered merchandise value.
-- Output columns: state, unique_customers, delivered_orders, delivered_revenue, revenue_share_pct
-- Interpretation: Use both customer count and revenue to avoid equating market size with order value.
-- Limitations: A customer can appear in multiple states across source customer records.
SELECT customer_state AS state,
  COUNT(DISTINCT customer_unique_id)::int AS unique_customers,
  COUNT(*)::int AS delivered_orders,
  SUM(revenue)::float8 AS delivered_revenue,
  ROUND(100 * SUM(revenue) / NULLIF(SUM(SUM(revenue)) OVER (), 0), 2)::float8 AS revenue_share_pct
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY customer_state
ORDER BY delivered_revenue DESC, state

-- Query ID: 03-average-order-value
-- Business question: What is the average delivered order value?
-- Objective: Provide an order-grain AOV that cannot be inflated by multiple items or payments.
-- SQL concepts: conditional aggregation, NULLIF, order-grain facts
-- Metric definitions: AOV is delivered merchandise value divided by delivered order count. Freight and payment value are excluded.
-- Output columns: delivered_orders, delivered_revenue, average_order_value, average_items_per_order
-- Interpretation: Use with order volume; a higher AOV does not imply higher profit.
-- Limitations: Product cost, discounts, refunds, and profit are unavailable in the source.
SELECT COUNT(*) FILTER (WHERE order_status = 'delivered')::int AS delivered_orders,
  COALESCE(SUM(revenue) FILTER (WHERE order_status = 'delivered'), 0)::float8 AS delivered_revenue,
  COALESCE(
    SUM(revenue) FILTER (WHERE order_status = 'delivered') /
      NULLIF(COUNT(*) FILTER (WHERE order_status = 'delivered'), 0), 0
  )::float8 AS average_order_value,
  COALESCE(AVG(item_count) FILTER (WHERE order_status = 'delivered'), 0)::float8 AS average_items_per_order
FROM analytics_orders

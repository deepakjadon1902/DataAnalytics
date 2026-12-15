-- Query ID: 22-payment-installments
-- Business question: How do credit-card installment plans distribute payment value?
-- Objective: Show installment frequency and value without treating payment records as orders.
-- SQL concepts: GROUP BY, COUNT DISTINCT, aggregate functions
-- Metric definitions: The grain is one credit-card payment record; orders are counted distinctly by order_id.
-- Output columns: installments, payment_records, orders, payment_value, average_payment_value
-- Interpretation: Installment mix describes payment behavior, not credit risk or repayment performance.
-- Limitations: No customer credit, authorization, or repayment data is present.
SELECT payment_installments AS installments,
  COUNT(*)::int AS payment_records,
  COUNT(DISTINCT order_id)::int AS orders,
  SUM(payment_value)::float8 AS payment_value,
  AVG(payment_value)::float8 AS average_payment_value
FROM payments
WHERE payment_type = 'credit_card'
GROUP BY payment_installments
ORDER BY payment_installments

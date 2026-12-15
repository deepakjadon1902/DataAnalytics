-- Business question: How do card installment plans vary?
-- Explanation: Counts payment records explicitly, rather than presenting them as orders.
-- Interpretation: Installments are not a measure of credit risk.
SELECT payment_installments AS installments,COUNT(*)::int AS payment_records,AVG(payment_value)::float8 AS average_payment FROM payments WHERE payment_type='credit_card' GROUP BY 1 ORDER BY 1;

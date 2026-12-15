-- Business question: What are the recency, frequency, and monetary values?
-- Explanation: Uses one day after the dataset maximum as the historical snapshot.
-- Interpretation: Monetary value is observed delivered merchandise value, not lifetime value.
SELECT customer_unique_id,EXTRACT(DAY FROM ((SELECT MAX(order_purchase_timestamp) FROM orders)+INTERVAL '1 day'-MAX(order_purchase_timestamp)))::int AS recency,COUNT(*)::int AS frequency,SUM(revenue)::float8 AS monetary FROM analytics_orders WHERE order_status='delivered' GROUP BY customer_unique_id ORDER BY monetary DESC LIMIT 100;

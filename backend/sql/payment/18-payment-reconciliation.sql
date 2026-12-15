-- Business question: How closely do payments reconcile to merchandise and freight?
-- Explanation: Uses independent order-level aggregates and a BRL 0.05 rounding tolerance.
-- Interpretation: Differences are disclosed and retained, not silently adjusted.
SELECT order_id,item_value::float8 AS merchandise,freight_value::float8 AS freight,payment_value::float8 AS paid,ROUND(payment_value-item_value-freight_value,2)::float8 AS difference FROM analytics_orders WHERE ABS(payment_value-item_value-freight_value)>0.05 AND order_status='delivered' ORDER BY ABS(payment_value-item_value-freight_value) DESC LIMIT 50;

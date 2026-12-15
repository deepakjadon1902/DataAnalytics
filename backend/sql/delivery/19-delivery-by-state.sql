-- Business question: Which regions have slower delivery?
-- Explanation: Only deliveries with a valid actual and estimated date enter the on-time denominator.
-- Interpretation: Delay compares calendar dates, so any time on the promised date is on time.
SELECT customer_state AS state,COUNT(*)::int AS delivered,AVG(delivery_days)::float8 AS delivery_days,100.0*COUNT(*) FILTER(WHERE on_time)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate FROM analytics_orders WHERE order_status='delivered' GROUP BY 1 ORDER BY delivery_days DESC;

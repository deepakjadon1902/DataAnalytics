-- Business question: How are delivery delays associated with reviews?
-- Explanation: Uses each order’s latest review and an eligible delivery flag.
-- Interpretation: Association does not establish that delivery delay caused a review score.
SELECT CASE WHEN on_time THEN 'On time' ELSE 'Delayed' END AS delivery_status,AVG(review_score)::float8 AS review_score,COUNT(*)::int AS orders FROM analytics_orders WHERE on_time IS NOT NULL AND review_score IS NOT NULL GROUP BY 1;

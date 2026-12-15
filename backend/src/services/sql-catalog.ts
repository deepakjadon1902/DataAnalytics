export type SqlCatalogEntry = {
  id: string;
  group: 'Sales' | 'Customers' | 'Products' | 'Delivery' | 'Payments & Sellers';
  folder: 'sales' | 'customers' | 'products' | 'delivery' | 'payments-sellers';
  question: string;
  objective: string;
  sql: string;
  concepts: string[];
  metricDefinitions: string;
  outputColumns: string[];
  explanation: string;
  interpretation: string;
  limitations: string;
};

export const sqlCatalog: readonly SqlCatalogEntry[] = [
  {
    id: '01-monthly-revenue', group: 'Sales', folder: 'sales',
    question: 'How does delivered revenue trend by purchase month?',
    objective: 'Establish the executive sales trend without multiplying orders by item or payment rows.',
    sql: `SELECT DATE_TRUNC('month', order_purchase_timestamp)::date AS month,
  COUNT(*) FILTER (WHERE order_status = 'delivered')::int AS delivered_orders,
  COALESCE(SUM(revenue), 0)::float8 AS delivered_revenue,
  COALESCE(SUM(item_value), 0)::float8 AS all_order_item_value,
  COALESCE(SUM(freight_value), 0)::float8 AS freight_value
FROM analytics_orders
GROUP BY 1
ORDER BY 1`,
    concepts: ['GROUP BY', 'date functions', 'conditional aggregation', 'NULL handling'],
    metricDefinitions: 'Delivered revenue is the sum of item prices for delivered orders and excludes freight. All-order item value includes non-delivered statuses for context.',
    outputColumns: ['month', 'delivered_orders', 'delivered_revenue', 'all_order_item_value', 'freight_value'],
    explanation: 'Aggregates the one-row-per-order analytical view by purchase month.',
    interpretation: 'Use the trend for historical demand context; boundary months are incomplete.',
    limitations: 'This is observed marketplace history, not a forecast or current sales feed.',
  },
  {
    id: '02-month-over-month-growth', group: 'Sales', folder: 'sales',
    question: 'What is month-over-month delivered revenue growth?',
    objective: 'Compare each observed month with its immediately preceding observed month.',
    sql: `WITH monthly AS (
  SELECT DATE_TRUNC('month', order_purchase_timestamp)::date AS month,
    SUM(revenue) AS revenue
  FROM analytics_orders
  GROUP BY 1
), changes AS (
  SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS previous_revenue
  FROM monthly
)
SELECT month, revenue::float8, previous_revenue::float8,
  ROUND(100 * (revenue - previous_revenue) / NULLIF(previous_revenue, 0), 2)::float8 AS growth_pct
FROM changes
ORDER BY month`,
    concepts: ['CTE', 'LAG', 'window function', 'NULLIF'],
    metricDefinitions: 'Growth percentage is (current delivered revenue - previous delivered revenue) / previous delivered revenue.',
    outputColumns: ['month', 'revenue', 'previous_revenue', 'growth_pct'],
    explanation: 'Uses a monthly CTE and LAG with a zero-denominator guard.',
    interpretation: 'A null first month is expected because it has no prior comparison.',
    limitations: 'Month length, seasonality, and incomplete boundary months affect comparisons.',
  },
  {
    id: '03-average-order-value', group: 'Sales', folder: 'sales',
    question: 'What is the average delivered order value?',
    objective: 'Provide an order-grain AOV that cannot be inflated by multiple items or payments.',
    sql: `SELECT COUNT(*) FILTER (WHERE order_status = 'delivered')::int AS delivered_orders,
  COALESCE(SUM(revenue) FILTER (WHERE order_status = 'delivered'), 0)::float8 AS delivered_revenue,
  COALESCE(
    SUM(revenue) FILTER (WHERE order_status = 'delivered') /
      NULLIF(COUNT(*) FILTER (WHERE order_status = 'delivered'), 0), 0
  )::float8 AS average_order_value,
  COALESCE(AVG(item_count) FILTER (WHERE order_status = 'delivered'), 0)::float8 AS average_items_per_order
FROM analytics_orders`,
    concepts: ['conditional aggregation', 'NULLIF', 'order-grain facts'],
    metricDefinitions: 'AOV is delivered merchandise value divided by delivered order count. Freight and payment value are excluded.',
    outputColumns: ['delivered_orders', 'delivered_revenue', 'average_order_value', 'average_items_per_order'],
    explanation: 'Calculates AOV directly from one row per order.',
    interpretation: 'Use with order volume; a higher AOV does not imply higher profit.',
    limitations: 'Product cost, discounts, refunds, and profit are unavailable in the source.',
  },
  {
    id: '04-category-revenue-contribution', group: 'Sales', folder: 'sales',
    question: 'Which product categories contribute the most delivered revenue?',
    objective: 'Rank category merchandise value and show each category’s share of delivered merchandise revenue.',
    sql: `WITH category_revenue AS (
  SELECT COALESCE(pc.product_category_name_english, p.product_category_name, 'uncategorized') AS category,
    SUM(i.price) AS revenue,
    COUNT(*) AS units,
    COUNT(DISTINCT i.order_id) AS orders
  FROM order_items i
  JOIN orders o USING (order_id)
  JOIN products p USING (product_id)
  LEFT JOIN product_categories pc USING (product_category_name)
  WHERE o.order_status = 'delivered'
  GROUP BY 1
), totals AS (SELECT SUM(revenue) AS total_revenue FROM category_revenue)
SELECT category, revenue::float8, units::int, orders::int,
  ROUND(100 * revenue / NULLIF(total_revenue, 0), 2)::float8 AS revenue_contribution_pct
FROM category_revenue CROSS JOIN totals
ORDER BY revenue DESC`,
    concepts: ['CTE', 'LEFT JOIN', 'GROUP BY', 'subquery', 'NULLIF'],
    metricDefinitions: 'Category revenue is delivered item price attributed to the product category; freight is excluded.',
    outputColumns: ['category', 'revenue', 'units', 'orders', 'revenue_contribution_pct'],
    explanation: 'Builds category totals, then divides by the total of those same category totals.',
    interpretation: 'Compare contribution with units and orders to distinguish price mix from demand volume.',
    limitations: 'Products without a category are grouped as uncategorized.',
  },
  {
    id: '05-order-status-performance', group: 'Sales', folder: 'sales',
    question: 'How do order volume and merchandise revenue vary by status?',
    objective: 'Make delivered, canceled, unavailable, and other source statuses visible without relabeling them.',
    sql: `SELECT order_status AS status,
  COUNT(*)::int AS orders,
  ROUND(100 * COUNT(*) / NULLIF(SUM(COUNT(*)) OVER (), 0), 2)::float8 AS order_share_pct,
  COALESCE(SUM(revenue), 0)::float8 AS delivered_revenue,
  COALESCE(SUM(item_value), 0)::float8 AS item_value
FROM analytics_orders
GROUP BY order_status
ORDER BY orders DESC, status`,
    concepts: ['GROUP BY', 'window aggregate', 'COALESCE', 'NULLIF'],
    metricDefinitions: 'Order share uses all orders. Delivered revenue is nonzero only for delivered orders; item value is shown for all statuses.',
    outputColumns: ['status', 'orders', 'order_share_pct', 'delivered_revenue', 'item_value'],
    explanation: 'Uses source order_status values and a window total for the distribution.',
    interpretation: 'Unavailable is not silently combined with canceled.',
    limitations: 'Status is a source lifecycle label and does not explain the operational cause.',
  },
  {
    id: '06-top-customers-by-value', group: 'Customers', folder: 'customers',
    question: 'Which 20 unique customers have the highest delivered purchasing value?',
    objective: 'Identify high-value observed customers using cross-order customer_unique_id.',
    sql: `SELECT customer_unique_id,
  COUNT(*)::int AS delivered_orders,
  SUM(revenue)::float8 AS monetary_value,
  MAX(order_purchase_timestamp)::date AS last_purchase,
  DENSE_RANK() OVER (ORDER BY SUM(revenue) DESC)::int AS value_rank
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY customer_unique_id
ORDER BY monetary_value DESC, customer_unique_id
LIMIT 20`,
    concepts: ['GROUP BY', 'DENSE_RANK', 'LIMIT'],
    metricDefinitions: 'Monetary value is observed delivered merchandise value summed across a customer_unique_id.',
    outputColumns: ['customer_unique_id', 'delivered_orders', 'monetary_value', 'last_purchase', 'value_rank'],
    explanation: 'Aggregates delivered order facts by the unique cross-order customer identity.',
    interpretation: 'These are high-value observed marketplace customers, not verified lifetime-value accounts.',
    limitations: 'The dataset covers a finite historical window and contains anonymized identities.',
  },
  {
    id: '07-repeat-purchase-rate', group: 'Customers', folder: 'customers',
    question: 'What percentage of unique customers made repeat delivered purchases?',
    objective: 'Measure repeat purchasing without confusing per-order customer_id with customer_unique_id.',
    sql: `WITH customer_orders AS (
  SELECT customer_unique_id, COUNT(*) AS delivered_orders
  FROM analytics_orders
  WHERE order_status = 'delivered'
  GROUP BY customer_unique_id
)
SELECT COUNT(*)::int AS unique_customers,
  COUNT(*) FILTER (WHERE delivered_orders > 1)::int AS repeat_customers,
  COUNT(*) FILTER (WHERE delivered_orders = 1)::int AS one_time_customers,
  ROUND(100 * COUNT(*) FILTER (WHERE delivered_orders > 1) / NULLIF(COUNT(*), 0), 2)::float8 AS repeat_rate_pct
FROM customer_orders`,
    concepts: ['CTE', 'conditional aggregation', 'NULLIF'],
    metricDefinitions: 'Repeat means more than one delivered order for the same customer_unique_id.',
    outputColumns: ['unique_customers', 'repeat_customers', 'one_time_customers', 'repeat_rate_pct'],
    explanation: 'Counts orders per unique customer first, then calculates the repeat share.',
    interpretation: 'Use as an observed retention signal for this marketplace window.',
    limitations: 'Customers may have purchased before or after the dataset period.',
  },
  {
    id: '08-customer-purchase-frequency', group: 'Customers', folder: 'customers',
    question: 'How frequently do unique customers purchase?',
    objective: 'Show the distribution of delivered order frequency across unique customers.',
    sql: `WITH frequency AS (
  SELECT customer_unique_id, COUNT(*) AS delivered_orders
  FROM analytics_orders
  WHERE order_status = 'delivered'
  GROUP BY customer_unique_id
), buckets AS (
  SELECT CASE WHEN delivered_orders >= 5 THEN '5+' ELSE delivered_orders::text END AS purchase_frequency,
    COUNT(*) AS customers
  FROM frequency
  GROUP BY 1
)
SELECT purchase_frequency, customers::int,
  ROUND(100 * customers / NULLIF(SUM(customers) OVER (), 0), 2)::float8 AS customer_share_pct
FROM buckets
ORDER BY CASE WHEN purchase_frequency = '5+' THEN 5 ELSE purchase_frequency::int END`,
    concepts: ['CTE', 'CASE WHEN', 'window aggregate', 'NULLIF'],
    metricDefinitions: 'Frequency counts delivered orders per customer_unique_id; 5+ is an open-ended bucket.',
    outputColumns: ['purchase_frequency', 'customers', 'customer_share_pct'],
    explanation: 'Creates customer-level frequencies before bucketing the distribution.',
    interpretation: 'The one-order bucket provides a baseline for retention work.',
    limitations: 'Frequency is not a forecast of future purchases.',
  },
  {
    id: '09-state-customer-revenue-distribution', group: 'Customers', folder: 'customers',
    question: 'How are unique customers, orders, and revenue distributed by state?',
    objective: 'Compare geographic customer reach and delivered merchandise value.',
    sql: `SELECT customer_state AS state,
  COUNT(DISTINCT customer_unique_id)::int AS unique_customers,
  COUNT(*)::int AS delivered_orders,
  SUM(revenue)::float8 AS delivered_revenue,
  ROUND(100 * SUM(revenue) / NULLIF(SUM(SUM(revenue)) OVER (), 0), 2)::float8 AS revenue_share_pct
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY customer_state
ORDER BY delivered_revenue DESC, state`,
    concepts: ['GROUP BY', 'COUNT DISTINCT', 'window aggregate', 'NULLIF'],
    metricDefinitions: 'State is the customer state attached to the order; revenue is delivered merchandise value.',
    outputColumns: ['state', 'unique_customers', 'delivered_orders', 'delivered_revenue', 'revenue_share_pct'],
    explanation: 'Aggregates delivered orders by customer state and calculates revenue contribution.',
    interpretation: 'Use both customer count and revenue to avoid equating market size with order value.',
    limitations: 'A customer can appear in multiple states across source customer records.',
  },
  {
    id: '10-rfm-segmentation', group: 'Customers', folder: 'customers',
    question: 'What is the observed RFM customer segmentation?',
    objective: 'Summarize recency, frequency, and monetary value using explicit reproducible thresholds.',
    sql: `WITH snapshot AS (
  SELECT (MAX(order_purchase_timestamp)::date + 1) AS reference_date
  FROM analytics_orders
), customer_metrics AS (
  SELECT f.customer_unique_id,
    (s.reference_date - MAX(f.order_purchase_timestamp)::date)::int AS recency,
    COUNT(*)::int AS frequency,
    SUM(f.revenue) AS monetary
  FROM analytics_orders f CROSS JOIN snapshot s
  WHERE f.order_status = 'delivered'
  GROUP BY f.customer_unique_id, s.reference_date
), scored AS (
  SELECT *,
    CASE WHEN recency <= 30 THEN 5 WHEN recency <= 60 THEN 4 WHEN recency <= 120 THEN 3 WHEN recency <= 240 THEN 2 ELSE 1 END AS r_score,
    CASE WHEN frequency >= 5 THEN 5 WHEN frequency = 4 THEN 4 WHEN frequency = 3 THEN 3 WHEN frequency = 2 THEN 2 ELSE 1 END AS f_score,
    (6 - NTILE(5) OVER (ORDER BY monetary, customer_unique_id))::int AS m_score
  FROM customer_metrics
), segmented AS (
  SELECT *, CASE
    WHEN r_score >= 4 AND f_score >= 3 THEN 'Champions'
    WHEN f_score >= 2 AND r_score >= 3 THEN 'Loyal customers'
    WHEN r_score >= 4 AND f_score = 1 THEN 'New customers'
    WHEN r_score >= 3 THEN 'Potential loyalists'
    WHEN f_score >= 2 AND r_score <= 2 THEN 'At risk'
    ELSE 'Hibernating'
  END AS segment
  FROM scored
)
SELECT segment, COUNT(*)::int AS customers,
  ROUND(AVG(recency), 2)::float8 AS average_recency_days,
  ROUND(AVG(frequency), 2)::float8 AS average_frequency,
  SUM(monetary)::float8 AS monetary_value,
  ROUND(AVG(r_score + f_score + m_score), 2)::float8 AS average_rfm_score
FROM segmented
GROUP BY segment
ORDER BY monetary_value DESC`,
    concepts: ['CTEs', 'CASE WHEN', 'NTILE', 'window function', 'NULL handling'],
    metricDefinitions: 'Reference date is one day after the latest purchase. R uses 30/60/120/240-day thresholds, F uses 1/2/3/4/5+ delivered orders, and M uses five equal-sized monetary buckets.',
    outputColumns: ['segment', 'customers', 'average_recency_days', 'average_frequency', 'monetary_value', 'average_rfm_score'],
    explanation: 'Scores delivered-order customer metrics and assigns deterministic RFM segments.',
    interpretation: 'Segments support prioritization, not causal customer profiling.',
    limitations: 'M is based on observed delivered merchandise value and the dataset window only.',
  },
  {
    id: '11-top-products-by-revenue', group: 'Products', folder: 'products',
    question: 'Which 20 products lead in delivered revenue?',
    objective: 'Rank products by delivered item value using actual order-item rows.',
    sql: `WITH product_sales AS (
  SELECT i.product_id,
    COALESCE(pc.product_category_name_english, p.product_category_name, 'uncategorized') AS category,
    SUM(i.price) AS revenue, COUNT(*) AS units, COUNT(DISTINCT i.order_id) AS orders
  FROM order_items i
  JOIN orders o USING (order_id)
  JOIN products p USING (product_id)
  LEFT JOIN product_categories pc USING (product_category_name)
  WHERE o.order_status = 'delivered'
  GROUP BY i.product_id, category
)
SELECT product_id, category, revenue::float8, units::int, orders::int,
  DENSE_RANK() OVER (ORDER BY revenue DESC)::int AS revenue_rank
FROM product_sales
ORDER BY revenue DESC, product_id
LIMIT 20`,
    concepts: ['CTE', 'JOIN', 'DENSE_RANK', 'COUNT DISTINCT'],
    metricDefinitions: 'Product revenue is the sum of delivered order-item price, excluding freight and profit.',
    outputColumns: ['product_id', 'category', 'revenue', 'units', 'orders', 'revenue_rank'],
    explanation: 'Aggregates item-level product sales before ranking the result.',
    interpretation: 'Compare units and orders alongside revenue to identify price-mix effects.',
    limitations: 'Product names and procurement costs are not provided.',
  },
  {
    id: '12-top-products-by-quantity', group: 'Products', folder: 'products',
    question: 'Which 20 products have the highest delivered unit volume?',
    objective: 'Rank products by the number of order-item rows sold.',
    sql: `SELECT i.product_id,
  COUNT(*)::int AS units_sold,
  COUNT(DISTINCT i.order_id)::int AS orders,
  SUM(i.price)::float8 AS revenue,
  RANK() OVER (ORDER BY COUNT(*) DESC)::int AS quantity_rank
FROM order_items i
JOIN orders o USING (order_id)
WHERE o.order_status = 'delivered'
GROUP BY i.product_id
ORDER BY units_sold DESC, i.product_id
LIMIT 20`,
    concepts: ['GROUP BY', 'RANK', 'COUNT DISTINCT'],
    metricDefinitions: 'Each Olist order-item row represents one purchased unit; units_sold is COUNT(*) at product grain.',
    outputColumns: ['product_id', 'units_sold', 'orders', 'revenue', 'quantity_rank'],
    explanation: 'Counts delivered item rows and ranks tied quantities with RANK.',
    interpretation: 'High unit volume indicates observed demand, not inventory availability.',
    limitations: 'No inventory snapshots or product names are available.',
  },
  {
    id: '13-category-product-performance', group: 'Products', folder: 'products',
    question: 'How does each category perform across products, units, revenue, and reviews?',
    objective: 'Combine demand, value, breadth, and order-level review experience at category grain.',
    sql: `WITH category_items AS (
  SELECT i.order_id, i.product_id, i.price,
    COALESCE(pc.product_category_name_english, p.product_category_name, 'uncategorized') AS category
  FROM order_items i
  JOIN orders o USING (order_id)
  JOIN products p USING (product_id)
  LEFT JOIN product_categories pc USING (product_category_name)
  WHERE o.order_status = 'delivered'
), category_reviews AS (
  SELECT category, AVG(f.review_score) AS average_review_score
  FROM (SELECT DISTINCT order_id, category FROM category_items) c
  JOIN analytics_orders f USING (order_id)
  WHERE f.review_score IS NOT NULL
  GROUP BY category
)
SELECT c.category, COUNT(DISTINCT c.product_id)::int AS products,
  COUNT(*)::int AS units, COUNT(DISTINCT c.order_id)::int AS orders,
  SUM(c.price)::float8 AS revenue, r.average_review_score::float8
FROM category_items c
LEFT JOIN category_reviews r USING (category)
GROUP BY c.category, r.average_review_score
ORDER BY revenue DESC`,
    concepts: ['CTEs', 'LEFT JOIN', 'DISTINCT', 'GROUP BY', 'NULL handling'],
    metricDefinitions: 'Average review is calculated once per order/category pair to prevent item fan-out from weighting multi-item orders.',
    outputColumns: ['category', 'products', 'units', 'orders', 'revenue', 'average_review_score'],
    explanation: 'Separates item performance from deduplicated order/category review experience.',
    interpretation: 'Use category breadth and review score together when prioritizing assortments.',
    limitations: 'Reviews describe the order experience, not independently verified product ratings.',
  },
  {
    id: '14-low-review-products', group: 'Products', folder: 'products',
    question: 'Which products have low review scores on meaningful samples?',
    objective: 'Find products associated with low order review experience while enforcing a minimum sample.',
    sql: `WITH product_order_reviews AS (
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
LIMIT 20`,
    concepts: ['CTE', 'DISTINCT', 'HAVING', 'RANK'],
    metricDefinitions: 'A product is eligible only when at least 20 delivered orders with a latest review are associated with it.',
    outputColumns: ['product_id', 'average_review_score', 'reviewed_orders', 'low_score_rank'],
    explanation: 'Deduplicates product/order pairs and uses HAVING to reduce small-sample noise.',
    interpretation: 'Investigate low-score products with their seller and delivery context.',
    limitations: 'The score is an order-level proxy and does not isolate product quality from service quality.',
  },
  {
    id: '15-product-revenue-ranking', group: 'Products', folder: 'products',
    question: 'What is each product’s revenue contribution and rank?',
    objective: 'Show product-level share of delivered merchandise revenue across the entire catalog.',
    sql: `WITH product_revenue AS (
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
LIMIT 20`,
    concepts: ['CTE', 'subquery', 'RANK', 'NULLIF'],
    metricDefinitions: 'Contribution is a product’s delivered item value divided by delivered item value across all products.',
    outputColumns: ['product_id', 'revenue', 'revenue_contribution_pct', 'revenue_rank'],
    explanation: 'Calculates the denominator from the same product-level delivered revenue population.',
    interpretation: 'A small percentage is expected because the catalog is broad and anonymized.',
    limitations: 'This is not margin, profit, inventory share, or market share.',
  },
  {
    id: '16-average-delivery-duration', group: 'Delivery', folder: 'delivery',
    question: 'How long does delivery take on average?',
    objective: 'Measure actual customer delivery duration and disclose missing or anomalous timestamps.',
    sql: `SELECT COUNT(*) FILTER (WHERE order_status = 'delivered' AND delivery_days IS NOT NULL)::int AS valid_deliveries,
  ROUND(AVG(delivery_days) FILTER (WHERE order_status = 'delivered'), 2)::float8 AS average_delivery_days,
  COUNT(*) FILTER (WHERE order_status = 'delivered' AND order_delivered_customer_date IS NULL)::int AS missing_delivery_timestamp,
  COUNT(*) FILTER (WHERE order_delivered_customer_date < order_purchase_timestamp)::int AS negative_duration_anomalies,
  COUNT(*) FILTER (WHERE order_delivered_carrier_date < order_purchase_timestamp)::int AS carrier_before_purchase_anomalies
FROM analytics_orders`,
    concepts: ['conditional aggregation', 'NULL handling', 'timestamp comparisons'],
    metricDefinitions: 'Duration is customer delivery timestamp minus purchase timestamp in fractional days; null durations are excluded from the average.',
    outputColumns: ['valid_deliveries', 'average_delivery_days', 'missing_delivery_timestamp', 'negative_duration_anomalies', 'carrier_before_purchase_anomalies'],
    explanation: 'Uses the final customer delivery timestamp, not carrier handoff, and reports source anomalies separately.',
    interpretation: 'The average describes delivered orders with valid actual delivery timestamps.',
    limitations: 'The source has no timezone offsets and includes incomplete lifecycle records.',
  },
  {
    id: '17-on-time-delivery', group: 'Delivery', folder: 'delivery',
    question: 'What percentage of eligible deliveries arrived on time?',
    objective: 'Measure promised-date adherence using actual and estimated customer delivery dates.',
    sql: `SELECT COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time IS NOT NULL)::int AS eligible_deliveries,
  COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time)::int AS on_time_deliveries,
  COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time = false)::int AS delayed_deliveries,
  ROUND(100.0 * COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time)
    / NULLIF(COUNT(*) FILTER (WHERE order_status = 'delivered' AND on_time IS NOT NULL), 0), 2)::float8 AS on_time_pct
FROM analytics_orders`,
    concepts: ['conditional aggregation', 'NULLIF', 'boolean flags'],
    metricDefinitions: 'On time means actual customer delivery calendar date is on or before estimated delivery calendar date. Only orders with both dates enter the denominator.',
    outputColumns: ['eligible_deliveries', 'on_time_deliveries', 'delayed_deliveries', 'on_time_pct'],
    explanation: 'Uses the reusable on_time flag from the order-grain analytical view.',
    interpretation: 'A delayed delivery is late relative to the source promise, not relative to carrier handoff.',
    limitations: 'Estimated dates may be updated operationally before they appear in the source snapshot.',
  },
  {
    id: '18-delayed-delivery-by-state', group: 'Delivery', folder: 'delivery',
    question: 'Which customer states have the most delayed deliveries?',
    objective: 'Compare state-level delivery performance with a minimum eligible sample.',
    sql: `SELECT customer_state AS state,
  COUNT(*) FILTER (WHERE on_time IS NOT NULL)::int AS eligible_deliveries,
  COUNT(*) FILTER (WHERE on_time = false)::int AS delayed_deliveries,
  ROUND(100.0 * COUNT(*) FILTER (WHERE on_time = false)
    / NULLIF(COUNT(*) FILTER (WHERE on_time IS NOT NULL), 0), 2)::float8 AS delay_pct,
  ROUND(AVG(delivery_days), 2)::float8 AS average_delivery_days
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY customer_state
HAVING COUNT(*) FILTER (WHERE on_time IS NOT NULL) >= 50
ORDER BY delay_pct DESC, delayed_deliveries DESC`,
    concepts: ['GROUP BY', 'HAVING', 'conditional aggregation', 'NULLIF'],
    metricDefinitions: 'Delay percentage is delayed eligible deliveries divided by eligible deliveries; states require at least 50 eligible deliveries.',
    outputColumns: ['state', 'eligible_deliveries', 'delayed_deliveries', 'delay_pct', 'average_delivery_days'],
    explanation: 'Uses customer state, promised-date eligibility, and a sample-size guard.',
    interpretation: 'High delay rates identify locations for carrier and service-level investigation.',
    limitations: 'Geography, carrier, seller mix, and promised-date setting are confounded.',
  },
  {
    id: '19-estimated-versus-actual-delivery', group: 'Delivery', folder: 'delivery',
    question: 'How do estimated and actual delivery durations compare?',
    objective: 'Compare purchase-to-estimate duration with purchase-to-customer-delivery duration by cohort month.',
    sql: `SELECT DATE_TRUNC('month', order_purchase_timestamp)::date AS month,
  COUNT(*) FILTER (WHERE delivery_days IS NOT NULL AND order_estimated_delivery_date IS NOT NULL)::int AS eligible_orders,
  ROUND(AVG(delivery_days) FILTER (WHERE delivery_days IS NOT NULL), 2)::float8 AS actual_days,
  ROUND(AVG(EXTRACT(EPOCH FROM (order_estimated_delivery_date - order_purchase_timestamp)) / 86400)
    FILTER (WHERE delivery_days IS NOT NULL AND order_estimated_delivery_date IS NOT NULL), 2)::float8 AS estimated_days,
  ROUND(AVG(delivery_days - EXTRACT(EPOCH FROM (order_estimated_delivery_date - order_purchase_timestamp)) / 86400)
    FILTER (WHERE delivery_days IS NOT NULL AND order_estimated_delivery_date IS NOT NULL), 2)::float8 AS actual_minus_estimated_days
FROM analytics_orders
WHERE order_status = 'delivered'
GROUP BY 1
ORDER BY 1`,
    concepts: ['date functions', 'conditional aggregation', 'timestamp arithmetic', 'NULL handling'],
    metricDefinitions: 'Estimated duration is estimated delivery timestamp minus purchase timestamp; actual duration uses the customer delivery timestamp.',
    outputColumns: ['month', 'eligible_orders', 'actual_days', 'estimated_days', 'actual_minus_estimated_days'],
    explanation: 'Keeps estimated and actual durations on the same delivered-order cohort.',
    interpretation: 'Positive actual-minus-estimated values indicate delivery later than the original estimate on average.',
    limitations: 'The source does not reveal promise revisions or timezone offsets.',
  },
  {
    id: '20-delivery-review-relationship', group: 'Delivery', folder: 'delivery',
    question: 'How are delivery outcomes associated with review scores?',
    objective: 'Compare order review experience for on-time versus delayed eligible deliveries.',
    sql: `SELECT CASE WHEN on_time THEN 'On time' ELSE 'Delayed' END AS delivery_outcome,
  COUNT(*)::int AS reviewed_orders,
  ROUND(AVG(review_score), 2)::float8 AS average_review_score,
  COUNT(*) FILTER (WHERE review_score <= 2)::int AS low_score_orders,
  ROUND(100.0 * COUNT(*) FILTER (WHERE review_score <= 2) / NULLIF(COUNT(*), 0), 2)::float8 AS low_score_pct
FROM analytics_orders
WHERE order_status = 'delivered' AND on_time IS NOT NULL AND review_score IS NOT NULL
GROUP BY 1
ORDER BY delivery_outcome`,
    concepts: ['CASE WHEN', 'GROUP BY', 'conditional aggregation', 'NULLIF'],
    metricDefinitions: 'Review score is the latest source review selected per order; delivery outcome uses the on_time flag.',
    outputColumns: ['delivery_outcome', 'reviewed_orders', 'average_review_score', 'low_score_orders', 'low_score_pct'],
    explanation: 'Compares review distributions without joining reviews directly to item rows.',
    interpretation: 'Differences are associations and do not prove delivery caused the score.',
    limitations: 'Reviews cover order experience and may include product, seller, payment, and support factors.',
  },
  {
    id: '21-payment-method-distribution', group: 'Payments & Sellers', folder: 'payments-sellers',
    question: 'How is delivered payment value distributed by method?',
    objective: 'Describe payment method mix while preserving the distinction between payment value and merchandise revenue.',
    sql: `WITH method_totals AS (
  SELECT p.payment_type AS method,
    SUM(p.payment_value) AS payment_value,
    COUNT(*) AS payment_records,
    COUNT(DISTINCT p.order_id) AS orders
  FROM payments p
  JOIN orders o USING (order_id)
  WHERE o.order_status = 'delivered'
  GROUP BY p.payment_type
)
SELECT method, payment_value::float8, payment_records::int, orders::int,
  ROUND(100 * payment_value / NULLIF(SUM(payment_value) OVER (), 0), 2)::float8 AS payment_value_share_pct
FROM method_totals
ORDER BY payment_value DESC`,
    concepts: ['CTE', 'GROUP BY', 'COUNT DISTINCT', 'window aggregate', 'NULLIF'],
    metricDefinitions: 'Payment value is the source payment allocation total and can include freight or adjustments; it is not delivered item revenue.',
    outputColumns: ['method', 'payment_value', 'payment_records', 'orders', 'payment_value_share_pct'],
    explanation: 'Aggregates payment records separately from order items and calculates value share.',
    interpretation: 'Use payment records and distinct orders together because one order can have multiple payment rows.',
    limitations: 'Payment method does not indicate authorization success, fraud, or customer profitability.',
  },
  {
    id: '22-payment-installments', group: 'Payments & Sellers', folder: 'payments-sellers',
    question: 'How do credit-card installment plans distribute payment value?',
    objective: 'Show installment frequency and value without treating payment records as orders.',
    sql: `SELECT payment_installments AS installments,
  COUNT(*)::int AS payment_records,
  COUNT(DISTINCT order_id)::int AS orders,
  SUM(payment_value)::float8 AS payment_value,
  AVG(payment_value)::float8 AS average_payment_value
FROM payments
WHERE payment_type = 'credit_card'
GROUP BY payment_installments
ORDER BY payment_installments`,
    concepts: ['GROUP BY', 'COUNT DISTINCT', 'aggregate functions'],
    metricDefinitions: 'The grain is one credit-card payment record; orders are counted distinctly by order_id.',
    outputColumns: ['installments', 'payment_records', 'orders', 'payment_value', 'average_payment_value'],
    explanation: 'Separates payment-record volume from order volume.',
    interpretation: 'Installment mix describes payment behavior, not credit risk or repayment performance.',
    limitations: 'No customer credit, authorization, or repayment data is present.',
  },
  {
    id: '23-top-sellers-by-value', group: 'Payments & Sellers', folder: 'payments-sellers',
    question: 'Which 20 sellers lead in delivered merchandise sales value?',
    objective: 'Attribute item price to the seller recorded on each order-item row.',
    sql: `SELECT i.seller_id,
  SUM(i.price)::float8 AS delivered_sales_value,
  COUNT(*)::int AS units,
  COUNT(DISTINCT i.order_id)::int AS orders,
  DENSE_RANK() OVER (ORDER BY SUM(i.price) DESC)::int AS sales_rank
FROM order_items i
JOIN orders o USING (order_id)
WHERE o.order_status = 'delivered'
GROUP BY i.seller_id
ORDER BY delivered_sales_value DESC, i.seller_id
LIMIT 20`,
    concepts: ['GROUP BY', 'DENSE_RANK', 'COUNT DISTINCT'],
    metricDefinitions: 'Seller sales value is delivered item price attributed to each seller on the source order-item row.',
    outputColumns: ['seller_id', 'delivered_sales_value', 'units', 'orders', 'sales_rank'],
    explanation: 'Attributes each unit to its recorded seller and counts orders distinctly.',
    interpretation: 'A seller can appear on multi-seller orders; item attribution avoids assigning the full order to each seller.',
    limitations: 'This is merchandise value, not seller payout, commission, profit, or service-adjusted sales.',
  },
  {
    id: '24-seller-order-performance', group: 'Payments & Sellers', folder: 'payments-sellers',
    question: 'How do sellers perform across their attributed orders?',
    objective: 'Measure seller order outcomes without double-counting sellers that share an order.',
    sql: `WITH seller_orders AS (
  SELECT DISTINCT seller_id, order_id
  FROM order_items
)
SELECT so.seller_id,
  COUNT(*)::int AS attributed_orders,
  COUNT(*) FILTER (WHERE o.order_status = 'delivered')::int AS delivered_orders,
  COUNT(*) FILTER (WHERE o.order_status = 'canceled')::int AS canceled_orders,
  ROUND(100 * COUNT(*) FILTER (WHERE o.order_status = 'delivered') / NULLIF(COUNT(*), 0), 2)::float8 AS delivered_rate_pct,
  ROUND(100 * COUNT(*) FILTER (WHERE o.order_status = 'canceled') / NULLIF(COUNT(*), 0), 2)::float8 AS canceled_rate_pct
FROM seller_orders so
JOIN orders o USING (order_id)
GROUP BY so.seller_id
HAVING COUNT(*) >= 20
ORDER BY delivered_rate_pct DESC, attributed_orders DESC, so.seller_id
LIMIT 25`,
    concepts: ['CTE', 'DISTINCT', 'FILTER', 'HAVING'],
    metricDefinitions: 'An order is attributed once per seller when at least one source order-item row names that seller.',
    outputColumns: ['seller_id', 'attributed_orders', 'delivered_orders', 'canceled_orders', 'delivered_rate_pct', 'canceled_rate_pct'],
    explanation: 'Deduplicates seller/order pairs before computing lifecycle rates.',
    interpretation: 'Use with seller volume and geography; rates alone can mislead.',
    limitations: 'Order status does not isolate seller responsibility from platform or carrier events.',
  },
  {
    id: '25-seller-delivery-performance', group: 'Payments & Sellers', folder: 'payments-sellers',
    question: 'Which sellers have the strongest delivery performance?',
    objective: 'Compare seller-associated delivery outcomes using deduplicated seller/order pairs.',
    sql: `WITH seller_orders AS (
  SELECT DISTINCT seller_id, order_id
  FROM order_items
), eligible AS (
  SELECT so.seller_id, f.order_id, f.delivery_days, f.on_time, f.review_score
  FROM seller_orders so
  JOIN analytics_orders f USING (order_id)
  WHERE f.order_status = 'delivered'
)
SELECT seller_id,
  COUNT(*)::int AS delivered_orders,
  COUNT(*) FILTER (WHERE on_time IS NOT NULL)::int AS eligible_deliveries,
  ROUND(100 * COUNT(*) FILTER (WHERE on_time) / NULLIF(COUNT(*) FILTER (WHERE on_time IS NOT NULL), 0), 2)::float8 AS on_time_pct,
  ROUND(AVG(delivery_days), 2)::float8 AS average_delivery_days,
  ROUND(AVG(review_score), 2)::float8 AS average_review_score,
  RANK() OVER (ORDER BY 100 * COUNT(*) FILTER (WHERE on_time) / NULLIF(COUNT(*) FILTER (WHERE on_time IS NOT NULL), 0) DESC NULLS LAST)::int AS performance_rank
FROM eligible
GROUP BY seller_id
HAVING COUNT(*) FILTER (WHERE on_time IS NOT NULL) >= 20
ORDER BY on_time_pct DESC NULLS LAST, average_delivery_days, seller_id
LIMIT 25`,
    concepts: ['CTE', 'DISTINCT', 'FILTER', 'HAVING', 'RANK', 'NULLIF'],
    metricDefinitions: 'Seller delivery uses an order once per associated seller; on-time percentage uses eligible delivered orders with both promised and actual dates.',
    outputColumns: ['seller_id', 'delivered_orders', 'eligible_deliveries', 'on_time_pct', 'average_delivery_days', 'average_review_score', 'performance_rank'],
    explanation: 'Combines seller/order deduplication with the reusable order-level delivery and review metrics.',
    interpretation: 'High performance should be reviewed alongside sample size, destination mix, and carrier context.',
    limitations: 'Seller delivery performance is associated, not a causal seller scorecard.',
  },
] as const;

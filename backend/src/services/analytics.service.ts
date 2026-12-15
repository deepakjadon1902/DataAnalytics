import { getDatabase, databaseMode } from '../database/client.js';
import { filterSql, type Filters } from '../validators/filters.js';
import { importState } from './import.service.js';

export type DataRow = Record<string, string | number | null>;
const numberKeys = /^(revenue|orders|customers|count|value|aov|delivered|cancelled|cancellation_rate|delivery_days|on_time_rate|delay_rate|review_score|repeat_customers|repeat_rate|orders_per_customer|quantity|freight|paid|share|estimated_days|actual_days|recency|frequency|monetary|monetary_value|score|rank|value_rank|growth|total|avg_review|payment_value|late_orders|on_time|delayed|eligible_deliveries|on_time_deliveries|delayed_deliveries|first_orders|previous_revenue|missing_delivery_timestamps|carrier_before_purchase)$/;
export function numericRows(rows: Record<string, unknown>[]): DataRow[] {
  return rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key,
    value === null || value === undefined ? null : numberKeys.test(key) ? Number(value) : value instanceof Date ? value.toISOString() : value,
  ])) as DataRow);
}

async function query(sql: string, filters: Filters) {
  const { cte, params } = filterSql(filters);
  const db = await getDatabase();
  return numericRows((await db.query(`${cte} ${sql}`, params)).rows);
}

export async function kpis(filters: Filters) {
  const [current] = await query(`SELECT COALESCE(SUM(revenue),0) AS revenue, COUNT(*) AS orders,
    COUNT(*) FILTER(WHERE order_status='delivered') AS delivered,
    COUNT(*) FILTER(WHERE order_status='canceled') AS cancelled,
    COALESCE(SUM(revenue)/NULLIF(COUNT(*) FILTER(WHERE order_status='delivered'),0),0) AS aov,
    COALESCE(100.0*COUNT(*) FILTER(WHERE order_status='canceled')/NULLIF(COUNT(*),0),0) AS cancellation_rate,
    AVG(delivery_days) AS delivery_days, AVG(review_score) AS review_score,
    COUNT(DISTINCT customer_unique_id) AS customers,
    COUNT(*) FILTER(WHERE on_time IS NOT NULL) AS eligible_deliveries,
    COUNT(*) FILTER(WHERE on_time) AS on_time_deliveries,
    COUNT(*) FILTER(WHERE on_time=false) AS delayed_deliveries,
    100.0*COUNT(*) FILTER(WHERE on_time)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate,
    100.0*COUNT(*) FILTER(WHERE on_time=false)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS delay_rate
    FROM filtered`, filters);
  let previous = null;
  if (filters.from && filters.to) {
    const span = Math.round((Date.parse(filters.to) - Date.parse(filters.from)) / 86400000) + 1;
    const end = new Date(Date.parse(filters.from) - 86400000).toISOString().slice(0, 10);
    const start = new Date(Date.parse(filters.from) - span * 86400000).toISOString().slice(0, 10);
    [previous] = await query(`SELECT COALESCE(SUM(revenue),0) AS revenue,COUNT(*) AS orders,
      COUNT(*) FILTER(WHERE order_status='delivered') AS delivered,
      COALESCE(100.0*COUNT(*) FILTER(WHERE order_status='canceled')/NULLIF(COUNT(*),0),0) AS cancellation_rate,
      COALESCE(SUM(revenue)/NULLIF(COUNT(*) FILTER(WHERE order_status='delivered'),0),0) AS aov FROM filtered`, { ...filters, from: start, to: end });
  }
  return { current, previous };
}

export const trends = (filters: Filters) => query(`SELECT TO_CHAR(order_purchase_timestamp,'YYYY-MM') AS month,
  SUM(revenue) AS revenue,COUNT(*) AS orders,COUNT(*) FILTER(WHERE order_status='delivered') AS delivered,
  COUNT(*) FILTER(WHERE order_status='canceled') AS cancelled
  FROM filtered GROUP BY 1 ORDER BY 1`, filters);

export const categories = (filters: Filters) => query(`SELECT COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized') AS category,
  SUM(oi.price) AS revenue,COUNT(*) AS quantity,COUNT(DISTINCT oi.order_id) AS orders,
  AVG(f.review_score) AS review_score
  FROM filtered f JOIN order_items oi USING(order_id) JOIN products p USING(product_id)
  LEFT JOIN product_categories pc USING(product_category_name)
  WHERE f.order_status='delivered' GROUP BY 1 ORDER BY revenue DESC`, filters);

export const payments = (filters: Filters) => query(`SELECT pm.payment_type AS method,
  SUM(pm.payment_value) AS value,COUNT(DISTINCT pm.order_id) AS orders
  FROM payments pm JOIN filtered f USING(order_id) WHERE f.order_status='delivered'
  GROUP BY 1 ORDER BY value DESC`, filters);

export const statusDistribution = (filters: Filters) => query(`SELECT order_status AS status,
  COUNT(*) AS orders,100.0*COUNT(*)/NULLIF(SUM(COUNT(*)) OVER(),0) AS share
  FROM filtered GROUP BY 1 ORDER BY orders DESC`, filters);

const customerCte = `, customer_metrics AS (
  SELECT customer_unique_id, MAX(customer_state) AS state, COUNT(*) AS frequency,
    SUM(revenue) AS monetary, EXTRACT(DAY FROM
    ((SELECT MAX(order_purchase_timestamp) FROM filtered)+INTERVAL '1 day'-MAX(order_purchase_timestamp)))::int AS recency
  FROM filtered WHERE order_status='delivered' GROUP BY customer_unique_id
), scored AS (
  SELECT *, CASE WHEN recency<=30 THEN 5 WHEN recency<=60 THEN 4 WHEN recency<=120 THEN 3 WHEN recency<=240 THEN 2 ELSE 1 END AS r,
    CASE WHEN frequency>=5 THEN 5 WHEN frequency>=4 THEN 4 WHEN frequency>=3 THEN 3 WHEN frequency>=2 THEN 2 ELSE 1 END AS f,
    NTILE(5) OVER(ORDER BY monetary,customer_unique_id) AS m FROM customer_metrics
), segmented AS (
  SELECT *, CASE WHEN r>=4 AND f>=3 THEN 'Champions' WHEN f>=2 AND r>=3 THEN 'Loyal customers'
    WHEN r>=4 AND f=1 THEN 'New customers' WHEN r>=3 THEN 'Potential loyalists'
    WHEN f>=2 AND r<=2 THEN 'At risk' ELSE 'Hibernating' END AS segment FROM scored
)`;

export async function customerMetrics(filters: Filters) {
  const { cte, params } = filterSql(filters), db = await getDatabase();
  const metrics = numericRows((await db.query(`${cte}${customerCte} SELECT COUNT(*) AS customers,
    COUNT(*) FILTER(WHERE frequency>1) AS repeat_customers,
    100.0*COUNT(*) FILTER(WHERE frequency>1)/NULLIF(COUNT(*),0) AS repeat_rate,
    AVG(frequency) AS orders_per_customer,
    SUM(monetary) AS revenue FROM customer_metrics`, params)).rows)[0];
  const frequency = numericRows((await db.query(`${cte}${customerCte} SELECT
    CASE WHEN frequency>=4 THEN '4+ orders' ELSE frequency::text || CASE WHEN frequency=1 THEN ' order' ELSE ' orders' END END AS label,
    COUNT(*) AS customers FROM customer_metrics GROUP BY 1 ORDER BY 1`, params)).rows);
  const geography = await query(`SELECT customer_state AS state,COUNT(DISTINCT customer_unique_id) AS customers,
    SUM(revenue) AS revenue,COUNT(*) AS orders FROM filtered WHERE order_status='delivered'
    GROUP BY 1 ORDER BY customers DESC`, filters);
  return { metrics, frequency, geography };
}

export const topCustomers = (filters: Filters) => query(`SELECT customer_unique_id,
  MAX(customer_state) AS state,COUNT(*) AS delivered_orders,SUM(revenue) AS monetary_value,
  MAX(order_purchase_timestamp)::date::text AS last_purchase,
  RANK() OVER(ORDER BY SUM(revenue) DESC,customer_unique_id) AS value_rank
  FROM filtered WHERE order_status='delivered'
  GROUP BY customer_unique_id ORDER BY monetary_value DESC,customer_unique_id LIMIT 20`, filters);

export async function customerSegments(filters: Filters) {
  const { cte, params } = filterSql(filters), db = await getDatabase();
  return numericRows((await db.query(`${cte}${customerCte} SELECT segment,COUNT(*) AS customers,
    SUM(monetary) AS revenue,AVG(recency) AS recency,AVG(frequency) AS frequency
    FROM segmented GROUP BY 1 ORDER BY customers DESC`, params)).rows);
}

export async function products(filters: Filters) {
  const offset = (filters.page - 1) * filters.limit;
  const ordering = filters.productSort === 'quantity'
    ? 'quantity DESC,revenue DESC,p.product_id'
    : 'revenue DESC,quantity DESC,p.product_id';
  const rows = await query(`SELECT p.product_id AS product,
    COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized') AS category,
    SUM(oi.price) AS revenue,COUNT(*) AS quantity,AVG(f.review_score) AS review_score,
    COUNT(*) OVER() AS total
    FROM filtered f JOIN order_items oi USING(order_id) JOIN products p USING(product_id)
    LEFT JOIN product_categories pc USING(product_category_name) WHERE f.order_status='delivered'
    GROUP BY p.product_id,pc.product_category_name_english,p.product_category_name
    ORDER BY ${ordering} LIMIT ${filters.limit} OFFSET ${offset}`, filters);
  return { rows, total: Number(rows[0]?.total || 0), page: filters.page, limit: filters.limit };
}

export async function delivery(filters: Filters) {
  const monthly = await query(`SELECT TO_CHAR(order_purchase_timestamp,'YYYY-MM') AS month,
    COUNT(*) FILTER(WHERE on_time) AS on_time,COUNT(*) FILTER(WHERE on_time=false) AS late_orders,
    AVG(delivery_days) AS actual_days,
    AVG(EXTRACT(EPOCH FROM(order_estimated_delivery_date-order_purchase_timestamp))/86400)
      FILTER(WHERE on_time IS NOT NULL) AS estimated_days
    FROM filtered WHERE order_status='delivered' GROUP BY 1 ORDER BY 1`, filters);
  const regions = await query(`SELECT customer_state AS state,COUNT(*) AS delivered,
    AVG(delivery_days) AS delivery_days,
    COUNT(*) FILTER(WHERE on_time IS NOT NULL) AS eligible_deliveries,
    100.0*COUNT(*) FILTER(WHERE on_time)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate,
    AVG(review_score) AS review_score FROM filtered WHERE order_status='delivered'
    GROUP BY 1 ORDER BY delivered DESC`, filters);
  const statuses = await query(`SELECT order_status AS status,COUNT(*) AS orders FROM filtered GROUP BY 1 ORDER BY orders DESC`, filters);
  const sellers = await query(`SELECT oi.seller_id AS seller,s.seller_state AS state,
    COUNT(DISTINCT f.order_id) AS orders,AVG(f.delivery_days) AS delivery_days,
    100.0*COUNT(DISTINCT f.order_id) FILTER(WHERE on_time)/NULLIF(COUNT(DISTINCT f.order_id) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate,
    AVG(f.review_score) AS review_score
    FROM filtered f JOIN (SELECT DISTINCT order_id,seller_id FROM order_items) oi USING(order_id)
    JOIN sellers s USING(seller_id) WHERE f.order_status='delivered'
    GROUP BY 1,2 HAVING COUNT(*)>=10 ORDER BY on_time_rate ASC NULLS LAST,orders DESC LIMIT 10`, filters);
  const quality = await deliveryQuality(filters);
  return { monthly, regions, statuses, sellers, quality };
}

async function deliveryQuality(filters: Filters) {
  const [quality] = await query(`SELECT
    COUNT(*) FILTER(WHERE f.order_status='delivered' AND
      (o.order_delivered_customer_date IS NULL OR o.order_estimated_delivery_date IS NULL)) AS missing_delivery_timestamps,
    COUNT(*) FILTER(WHERE o.order_delivered_carrier_date < o.order_purchase_timestamp) AS carrier_before_purchase
    FROM filtered f JOIN orders o USING(order_id)`, filters);
  return quality || { missing_delivery_timestamps: 0, carrier_before_purchase: 0 };
}

export const regionPerformance = (filters: Filters) => query(`SELECT customer_state AS state,
  COUNT(*) AS delivered,AVG(delivery_days) AS delivery_days,
    COUNT(*) FILTER(WHERE on_time IS NOT NULL) AS eligible_deliveries,
    COUNT(*) FILTER(WHERE on_time) AS on_time_deliveries,
    COUNT(*) FILTER(WHERE on_time=false) AS delayed_deliveries,
    COUNT(*) FILTER(WHERE on_time) AS on_time,
  COUNT(*) FILTER(WHERE on_time=false) AS delayed,
  100.0*COUNT(*) FILTER(WHERE on_time)/NULLIF(COUNT(*) FILTER(WHERE on_time IS NOT NULL),0) AS on_time_rate,
  AVG(review_score) AS review_score
  FROM filtered WHERE order_status='delivered' GROUP BY 1 ORDER BY delivered DESC`, filters);

export const sellerPerformance = (filters: Filters) => query(`SELECT oi.seller_id AS seller,
  MAX(s.seller_state) AS state,COUNT(DISTINCT f.order_id) AS orders,
  AVG(f.delivery_days) AS delivery_days,
  100.0*COUNT(DISTINCT f.order_id) FILTER(WHERE f.on_time)/NULLIF(COUNT(DISTINCT f.order_id) FILTER(WHERE f.on_time IS NOT NULL),0) AS on_time_rate,
  AVG(f.review_score) AS review_score
  FROM filtered f JOIN (SELECT DISTINCT order_id,seller_id FROM order_items) oi USING(order_id)
  JOIN sellers s USING(seller_id) WHERE f.order_status='delivered'
  GROUP BY oi.seller_id HAVING COUNT(DISTINCT f.order_id)>=10
  ORDER BY on_time_rate ASC NULLS LAST,orders DESC LIMIT 25`, filters);

export async function reviews(filters: Filters) {
  const distribution = await query(`SELECT review_score AS score,COUNT(*) AS orders FROM filtered
    WHERE review_score IS NOT NULL GROUP BY 1 ORDER BY 1`, filters);
  const experience = await query(`SELECT CASE WHEN on_time THEN 'On time' ELSE 'Delayed' END AS label,
    AVG(review_score) AS review_score,COUNT(*) AS orders FROM filtered
    WHERE on_time IS NOT NULL AND review_score IS NOT NULL GROUP BY 1`, filters);
  return { distribution, experience };
}

export async function metadata() {
  const db = await getDatabase();
  const range = (await db.query(`SELECT MIN(order_purchase_timestamp)::date::text AS min,
    MAX(order_purchase_timestamp)::date::text AS max,COUNT(*)::int AS orders FROM orders`)).rows[0];
  const category = (await db.query(`SELECT DISTINCT COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized') AS value
    FROM products p LEFT JOIN product_categories pc USING(product_category_name) ORDER BY 1`)).rows;
  const statuses = (await db.query('SELECT DISTINCT order_status AS value FROM orders ORDER BY 1')).rows;
  const methods = (await db.query('SELECT DISTINCT payment_type AS value FROM payments ORDER BY 1')).rows;
  const regions = (await db.query('SELECT DISTINCT customer_state AS value FROM customers ORDER BY 1')).rows;
  return { range, categories: category.map(r => r.value), statuses: statuses.map(r => r.value),
    payments: methods.map(r => r.value), regions: regions.map(r => r.value), currency: 'BRL', source: 'Olist public dataset', database: databaseMode() };
}

export async function dataStatus() {
  const db = await getDatabase();
  const tables = numericRows((await db.query(`SELECT 'customers' AS name,COUNT(*) AS count FROM customers
    UNION ALL SELECT 'orders',COUNT(*) FROM orders UNION ALL SELECT 'order_items',COUNT(*) FROM order_items
    UNION ALL SELECT 'products',COUNT(*) FROM products UNION ALL SELECT 'sellers',COUNT(*) FROM sellers
    UNION ALL SELECT 'payments',COUNT(*) FROM payments UNION ALL SELECT 'reviews',COUNT(*) FROM reviews
    UNION ALL SELECT 'geolocation',COUNT(*) FROM geolocation UNION ALL SELECT 'product_categories',COUNT(*) FROM product_categories`)).rows);
  const importRun = (await db.query<{ imported_at: Date | string; source: string; report: Record<string, unknown> }>(
    'SELECT imported_at,source,report FROM import_runs ORDER BY id DESC LIMIT 1',
  )).rows[0];
  let lastImport = importRun || null;
  if (importRun && importRun.report && typeof importRun.report === 'object') {
    const { sourceDirectory: _sourceDirectory, ...publicReport } = importRun.report;
    lastImport = { ...importRun, report: publicReport };
  }
  const timestampQuality = await deliveryQuality({ page: 1, limit: 10, productSort: 'revenue' });
  return { tables, lastImport, timestampQuality, importState, database: databaseMode(), importsEnabled: process.env.NODE_ENV !== 'production' };
}

export async function insights(filters: Filters) {
  const [metrics, category, operations] = await Promise.all([kpis(filters), categories(filters), delivery(filters)]);
  const top = category[0], slow = operations.regions.filter(r => r.on_time_rate !== null).sort((a,b) => Number(a.on_time_rate)-Number(b.on_time_rate))[0];
  return [
    { title: 'Leading category', value: top?.category || 'No data', detail: top ? `${Number(top.revenue).toFixed(2)} BRL in delivered merchandise value.` : 'Choose a date range with delivered orders.' },
    { title: 'Delivery opportunity', value: slow?.state || 'No data', detail: slow ? `${Number(slow.on_time_rate).toFixed(1)}% on-time deliveries in this state.` : 'No eligible deliveries in this selection.' },
    { title: 'Cancellation rate', value: `${Number(metrics.current?.cancellation_rate || 0).toFixed(2)}%`, detail: 'Canceled orders divided by all selected orders.' },
  ];
}

export async function exportOrders(filters: Filters) {
  return query(`SELECT order_id,order_purchase_timestamp::date::text AS purchased,order_status AS status,
    customer_state AS state,item_value::float8 AS merchandise,freight_value::float8 AS freight,
    revenue::float8 AS revenue,delivery_days::float8 AS delivery_days,review_score
    FROM filtered ORDER BY order_purchase_timestamp,order_id LIMIT 100000`, filters);
}

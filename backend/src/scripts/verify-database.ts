import 'dotenv/config';
import { closeDatabase, databaseMode, getDatabase } from '../database/client.js';

type CountRow = { table: string; count: string };
type StateRow = { state: string | null; orders: string; revenue: string };

const countSql = `
  SELECT 'customers' AS table, COUNT(*)::text AS count FROM customers
  UNION ALL SELECT 'orders', COUNT(*)::text FROM orders
  UNION ALL SELECT 'order_items', COUNT(*)::text FROM order_items
  UNION ALL SELECT 'products', COUNT(*)::text FROM products
  UNION ALL SELECT 'sellers', COUNT(*)::text FROM sellers
  UNION ALL SELECT 'payments', COUNT(*)::text FROM payments
  UNION ALL SELECT 'reviews', COUNT(*)::text FROM reviews
  UNION ALL SELECT 'geolocation', COUNT(*)::text FROM geolocation
  UNION ALL SELECT 'product_categories', COUNT(*)::text FROM product_categories
`;

try {
  const db = await getDatabase();
  const counts = await db.query<CountRow>(countSql);
  const join = await db.query<{ rows: string }>(`
    SELECT COUNT(*)::text AS rows
    FROM order_items oi
    JOIN orders o ON o.order_id = oi.order_id
    JOIN products p ON p.product_id = oi.product_id
    JOIN sellers s ON s.seller_id = oi.seller_id
  `);
  const revenue = await db.query<{ revenue: string }>(`
    SELECT COALESCE(SUM(revenue), 0)::text AS revenue FROM analytics_orders
  `);
  const states = await db.query<StateRow>(`
    SELECT customer_state AS state, COUNT(*)::text AS orders,
      COALESCE(SUM(revenue), 0)::text AS revenue
    FROM analytics_orders
    GROUP BY customer_state
    ORDER BY SUM(revenue) DESC NULLS LAST
    LIMIT 5
  `);

  const orderCount = Number(counts.rows.find(row => row.table === 'orders')?.count ?? 0);
  if (!orderCount) throw new Error('Database verification failed: orders table is empty.');

  console.log(JSON.stringify({
    database: databaseMode(),
    tableCounts: Object.fromEntries(counts.rows.map(row => [row.table, Number(row.count)])),
    sampleQueries: {
      normalizedJoinRows: Number(join.rows[0]?.rows ?? 0),
      topCustomerStates: states.rows.map(row => ({ state: row.state, orders: Number(row.orders), revenue: row.revenue })),
      analyticsRevenue: revenue.rows[0]?.revenue ?? '0',
    },
  }, null, 2));
} finally {
  await closeDatabase();
}

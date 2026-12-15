import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { parse } from 'csv-parse/sync';
import type { PoolClient } from 'pg';
import { getDatabase, getEmbeddedDatabase, type SqlClient } from '../database/client.js';

export const sourceFiles = [
  { table: 'customers', file: 'olist_customers_dataset.csv' },
  { table: 'product_categories', file: 'product_category_name_translation.csv' },
  { table: 'products', file: 'olist_products_dataset.csv' },
  { table: 'sellers', file: 'olist_sellers_dataset.csv' },
  { table: 'orders', file: 'olist_orders_dataset.csv' },
  { table: 'order_items', file: 'olist_order_items_dataset.csv' },
  { table: 'payments', file: 'olist_order_payments_dataset.csv' },
  { table: 'reviews', file: 'olist_order_reviews_dataset.csv' },
  { table: 'geolocation', file: 'olist_geolocation_dataset.csv' },
] as const;

export const importState: { status: 'idle' | 'running' | 'complete' | 'error'; step: string; error?: string } = {
  status: 'idle', step: 'Ready',
};
export let dataRevision = 0;

export function assertSafeSourceColumns(headers: string[], filename: string) {
  if (!headers.length || new Set(headers).size !== headers.length || headers.some(header => !/^[a-z_][a-z0-9_]*$/.test(header))) {
    throw new Error(`${filename} has invalid column names.`);
  }
}

function encodeCsv(value: unknown): string {
  if (value === '' || value === null || value === undefined) return '';
  return `"${String(value).replaceAll('"', '""')}"`;
}

export async function importOlist(directory = resolve('./data/raw')) {
  if (importState.status === 'running') throw new Error('An import is already running.');
  importState.status = 'running'; importState.step = 'Checking source files'; delete importState.error;
  const report: Record<string, unknown> = { source: 'Olist / Kaggle', currency: 'BRL', tables: [] };
  try {
    for (const source of sourceFiles) await access(join(directory, source.file));
    await getDatabase();
    const embedded = await getEmbeddedDatabase();
    if (!embedded) {
      throw new Error('The replace-based Node importer is restricted to local PGlite. Use the guarded, insert-only Python ETL for managed PostgreSQL.');
    }
    // One transaction keeps the currently loaded dataset intact if any table fails validation.
    const run = async (tx: SqlClient, copy?: (sql: string, blob: Blob) => Promise<unknown>) => {
      await tx.query('TRUNCATE geolocation, reviews, payments, order_items, orders, products, sellers, product_categories, customers RESTART IDENTITY CASCADE');
      for (const source of sourceFiles) {
        importState.step = `Loading ${source.table}`;
        console.info(importState.step);
        const raw = await readFile(join(directory, source.file), 'utf8');
        const records: Record<string, string>[] = parse(raw, { columns: true, skip_empty_lines: true, bom: true });
        if (!records.length) throw new Error(`${source.file} is empty.`);
        const headers = Object.keys(records[0]!);
        assertSafeSourceColumns(headers, source.file);
        if (source.table === 'products') {
          const missing = [...new Set(records.map(r => r.product_category_name).filter(Boolean))];
          await tx.query(`INSERT INTO product_categories SELECT x, x FROM unnest($1::text[]) AS x ON CONFLICT DO NOTHING`, [missing]);
        }
        const csv = [headers.join(','), ...records.map(row => headers.map(h => encodeCsv(row[h]?.trim())).join(','))].join('\n');
        if (copy) {
          await copy(`COPY ${source.table} (${headers.join(',')}) FROM '/dev/blob' WITH (FORMAT csv, HEADER true)`, new Blob([csv]));
        } else {
          for (let i = 0; i < records.length; i += 500) {
            const batch = records.slice(i, i + 500), values: unknown[] = [];
            const rows = batch.map(row => '(' + headers.map(h => { values.push(row[h]?.trim() || null); return '$' + values.length; }).join(',') + ')');
            await tx.query(`INSERT INTO ${source.table} (${headers.join(',')}) VALUES ${rows.join(',')}`, values);
          }
        }
        const [{ count }] = (await tx.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM ${source.table}`)).rows;
        const loaded = Number(count);
        if (source.table !== 'product_categories' && loaded !== records.length) throw new Error(`Row-count mismatch for ${source.table}.`);
        (report.tables as unknown[]).push({ table: source.table, file: source.file, sourceRows: records.length, loadedRows: loaded, passed: true });
      }
      const checks = (await tx.query(`SELECT
        (SELECT COUNT(*) FROM orders) AS orders,
        (SELECT COUNT(*) FROM order_facts) AS fact_rows,
        (SELECT SUM(price) FROM order_items JOIN orders USING(order_id) WHERE order_status='delivered') AS source_revenue,
        (SELECT SUM(revenue) FROM order_facts) AS fact_revenue,
        (SELECT COUNT(*) FROM orders WHERE order_delivered_customer_date < order_purchase_timestamp) AS invalid_delivery_dates,
        (SELECT COUNT(*) FROM orders WHERE order_delivered_carrier_date < order_purchase_timestamp) AS carrier_before_purchase,
        (SELECT COUNT(*) FROM (SELECT review_id,order_id,COUNT(*) FROM reviews GROUP BY review_id,order_id HAVING COUNT(*)>1) d) AS repeated_review_keys
      `)).rows[0]!;
      report.validation = checks;
      if (Number(checks.orders) !== Number(checks.fact_rows) || Number(checks.source_revenue) !== Number(checks.fact_revenue)) {
        throw new Error('Order or revenue reconciliation failed.');
      }
      report.notes = [
        'All source rows retained. Raw files are unchanged.',
        'Missing category translations fall back to the source category name; missing categories display as Uncategorized.',
        'Negative delivery durations are retained in source tables and excluded from duration averages.',
        'Carrier-before-purchase timestamps are counted in validation.carrier_before_purchase and retained; delivery duration and on-time status use the final customer delivery timestamp.',
        'Multiple reviews per order are retained; dashboards use the most recently created/answered review.',
        'Geolocation observations are retained; customer state is used for regional aggregation.',
      ];
      await tx.query('INSERT INTO import_runs(source,report) VALUES($1,$2::jsonb)', ['Olist / Kaggle', JSON.stringify(report)]);
      await tx.query('REFRESH MATERIALIZED VIEW analytics_orders');
      await tx.query('ANALYZE');
    };
    if (embedded) {
      await embedded.transaction(async tx => run(tx as SqlClient, (sql, blob) => tx.query(sql, [], { blob })));
    } else {
      // A dedicated connection is required for a multi-table transaction on managed PostgreSQL.
      const { Pool } = await import('pg');
      const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
      let connection: PoolClient | undefined;
      try {
        connection = await pool.connect();
        await connection.query('BEGIN');
        await run(connection as SqlClient);
        await connection.query('COMMIT');
      } catch (error) {
        if (connection) await connection.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        connection?.release();
        await pool.end();
      }
    }
    await mkdir('./data/reports', { recursive: true });
    await writeFile('./data/reports/cleaning-report.json', JSON.stringify(report, null, 2));
    importState.status = 'complete'; importState.step = 'All tables loaded and reconciled';
    dataRevision++;
    console.info('Olist import complete.');
    return report;
  } catch (error) {
    importState.status = 'error'; importState.error = error instanceof Error ? error.message : 'Import failed';
    importState.step = 'Import failed; previous data retained';
    throw error;
  }
}

export async function ensureData() {
  const db = await getDatabase();
  const result = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM orders');
  if (Number(result.rows[0]!.count) === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production database is empty. Import the Olist dataset before starting the API.');
    }
    try { await access('./data/raw/olist_orders_dataset.csv'); await importOlist(); }
    catch (error) { console.error('Data import unavailable:', error instanceof Error ? error.message : error); }
  }
  const view = await db.query<{ ispopulated: boolean }>(
    "SELECT ispopulated FROM pg_matviews WHERE schemaname = current_schema() AND matviewname = 'analytics_orders'",
  );
  if (!view.rows[0]?.ispopulated) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Production analytics view is not populated. Complete the controlled import before starting the API.');
    }
    await db.query('REFRESH MATERIALIZED VIEW analytics_orders');
    await db.query('ANALYZE analytics_orders');
  }
}

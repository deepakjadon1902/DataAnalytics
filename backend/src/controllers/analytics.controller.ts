import type { RequestHandler } from 'express';
import { filtersSchema, type Filters } from '../validators/filters.js';
import * as service from '../services/analytics.service.js';
import { sqlCatalog } from '../services/sql-catalog.js';
import { getDatabase } from '../database/client.js';
import { importOlist, importState, dataRevision } from '../services/import.service.js';
import { escapeCsvCell } from '../utils/csv.js';

// Share expensive concurrent requests (including development remounts) and cache
// immutable historical aggregates. A completed import changes the revision key.
const responseCache = new Map<string, { expires: number; promise: Promise<unknown> }>();

export function analytics(action: (filters: Filters) => Promise<unknown>): RequestHandler {
  return async (request, response, next) => {
    const parsed = filtersSchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ success: false, error: { code: 'INVALID_FILTERS', message: parsed.error.issues.map(i => i.message).join(' ') } });
      return;
    }
    try {
      if (request.path.startsWith('/data/')) { response.json({success:true,data:await action(parsed.data)}); return; }
      const key = `${dataRevision}:${request.path}:${JSON.stringify(parsed.data)}`;
      let entry = responseCache.get(key);
      if (!entry || entry.expires < Date.now()) {
        if (responseCache.size > 100) responseCache.clear();
        entry = { expires: Infinity, promise: action(parsed.data) };
        responseCache.set(key, entry);
        const ownedEntry = entry;
        entry.promise.then(() => { ownedEntry.expires = Date.now()+300000; }).catch(() => responseCache.delete(key));
      }
      response.json({ success: true, data: await entry.promise });
    }
    catch (error) { next(error); }
  };
}

export const salesDashboard = analytics(async filters => {
  const [kpis, trends, categories, payments, statuses] = await Promise.all([
    service.kpis(filters), service.trends(filters), service.categories(filters), service.payments(filters), service.statusDistribution(filters),
  ]);
  return { kpis, trends, categories, payments, statuses };
});

export const customersDashboard = analytics(async filters => {
  const [metrics, segments, products, categories, top] = await Promise.all([
    service.customerMetrics(filters), service.customerSegments(filters), service.products(filters), service.categories(filters), service.topCustomers(filters),
  ]);
  return { ...metrics, segments, products, categories, top };
});

export const operationsDashboard = analytics(async filters => {
  const [kpis, delivery, reviews] = await Promise.all([service.kpis(filters), service.delivery(filters), service.reviews(filters)]);
  return { kpis, ...delivery, reviews };
});

export const exportCsv: RequestHandler = async (request, response, next) => {
  const parsed = filtersSchema.safeParse(request.query);
  if (!parsed.success) { response.status(400).json({ success: false, error: { code: 'INVALID_FILTERS', message: 'Invalid export filters.' } }); return; }
  try {
    const rows = await service.exportOrders(parsed.data);
    const keys = ['order_id','purchased','status','state','merchandise','freight','revenue','delivery_days','review_score'];
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="ecommerce-orders.csv"');
    response.send('\uFEFF' + [keys.join(','), ...rows.map(row => keys.map(key => escapeCsvCell(row[key])).join(','))].join('\r\n'));
  } catch (error) { next(error); }
};

export const queries: RequestHandler = (_request, response) => { response.json({ success: true, data: sqlCatalog }); };
export const runQuery: RequestHandler = async (request, response, next) => {
  const entry = sqlCatalog.find(q => q.id === request.params.id);
  if (!entry) { response.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Unknown SQL analysis.' } }); return; }
  try {
    const db = await getDatabase(), start = performance.now();
    const result = await db.query(entry.sql);
    response.json({ success: true, data: { rows: service.numericRows(result.rows), durationMs: Math.round(performance.now()-start), count: result.rows.length } });
  } catch (error) { next(error); }
};

export const reimport: RequestHandler = (_request, response) => {
  if (process.env.NODE_ENV === 'production') {
    response.status(403).json({ success: false, error: { code: 'IMPORT_DISABLED', message: 'Imports are controlled deployment jobs in production.' } }); return;
  }
  if (importState.status === 'running') {
    response.status(409).json({ success: false, error: { code: 'IMPORT_RUNNING', message: 'An import is already running.' } }); return;
  }
  void importOlist().catch(error => console.error('Import failed:', error));
  response.status(202).json({ success: true, data: { message: 'Dataset import started.' } });
};

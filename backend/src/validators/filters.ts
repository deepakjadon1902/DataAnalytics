import { z } from 'zod';

export const filtersSchema = z.object({
  from: z.iso.date().optional(), to: z.iso.date().optional(),
  category: z.string().max(100).optional(), status: z.string().max(30).optional(),
  payment: z.string().max(30).optional(),
  productSort: z.enum(['revenue', 'quantity']).default('revenue'),
  // `region` is retained for backwards-compatible URLs; new clients should use `state`.
  state: z.string().regex(/^[A-Z]{2}$/).optional(), region: z.string().regex(/^[A-Z]{2}$/).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
}).refine(v => !v.from || !v.to || v.from <= v.to, { message: 'Start date must be on or before end date.', path: ['to'] });

export type Filters = z.infer<typeof filtersSchema>;

export function filterSql(filters: Filters) {
  const params: unknown[] = [];
  const conditions: string[] = [];
  const bind = (value: unknown) => { params.push(value); return `$${params.length}`; };
  if (filters.from) conditions.push(`f.order_purchase_timestamp >= ${bind(filters.from)}::date`);
  if (filters.to) conditions.push(`f.order_purchase_timestamp < ${bind(filters.to)}::date + INTERVAL '1 day'`);
  if (filters.status) conditions.push(`f.order_status = ${bind(filters.status)}`);
  const state = filters.state || filters.region;
  if (state) conditions.push(`f.customer_state = ${bind(state)}`);
  if (filters.category) conditions.push(`EXISTS(SELECT 1 FROM order_items oi JOIN products p USING(product_id)
    LEFT JOIN product_categories pc USING(product_category_name) WHERE oi.order_id=f.order_id
    AND COALESCE(pc.product_category_name_english,p.product_category_name,'uncategorized')=${bind(filters.category)})`);
  if (filters.payment) conditions.push(`EXISTS(SELECT 1 FROM payments pm WHERE pm.order_id=f.order_id AND pm.payment_type=${bind(filters.payment)})`);
  return { cte: `WITH filtered AS (SELECT f.* FROM analytics_orders f ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''})`, params };
}

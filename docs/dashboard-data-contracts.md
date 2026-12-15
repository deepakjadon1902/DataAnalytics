# Dashboard data contracts

The React application consumes the Express API using JSON envelopes of the
form `{ success: true, data: ... }`. All dashboard metrics are derived from
`analytics_orders` or from independently aggregated child tables.

## Executive Sales Analytics

| Contract | Source logic | Required fields |
|---|---|---|
| KPI cards | order-grain `analytics_orders` | `revenue`, `orders`, `delivered`, `cancelled`, `aov`, `cancellation_rate`, `delivery_days`, `review_score`, `customers`, `on_time_rate`, `delay_rate` |
| Revenue trend | group by purchase month | `month`, `revenue`, `orders`, `delivered`, `cancelled` |
| Category table/chart | item aggregation joined to filtered order cohort | `category`, `revenue`, `quantity`, `orders`, `review_score` |
| Payment mix | payments aggregated before joining order cohort | `method`, `value`, `orders` |
| Order status | order-grain filtered facts | `status`, `orders`, `share` |

Revenue is delivered merchandise value excluding freight. Payment values are
not substituted for revenue.

## Customer & Product Intelligence

| Contract | Source logic | Required fields |
|---|---|---|
| Customer metrics | unique-customer delivered order CTE | `customers`, `repeat_customers`, `repeat_rate`, `orders_per_customer`, `revenue` |
| Frequency distribution | group customer-level frequencies | `label`, `customers` |
| Customer geography | delivered order facts by state | `state`, `customers`, `orders`, `revenue` |
| RFM segments | scored delivered customer CTE | `segment`, `customers`, `revenue`, `recency`, `frequency` |
| Product performance | item rows grouped by product/category | `product`, `category`, `revenue`, `quantity`, `review_score`, `total` |
| Top customers | delivered orders grouped by customer identity | `customer_unique_id`, `state`, `delivered_orders`, `monetary_value`, `last_purchase`, `value_rank` |

Customer counts use `customer_unique_id`. Product quantity counts source
order-item rows; no inventory metric is implied.

`GET /api/products/performance` accepts the validated `productSort` option
(`revenue` or `quantity`). Product ranking is performed by the server over the
complete filtered product cohort before pagination. The customer dashboard
loads its other aggregates once; changing product rank requests only this
paginated product result.

## Operations & Delivery Analytics

| Contract | Source logic | Required fields |
|---|---|---|
| Delivery trend | delivered order facts by purchase month | `month`, `on_time`, `late_orders`, `actual_days`, `estimated_days` |
| Regional delivery | delivered order facts by customer state | `state`, `delivered`, `delivery_days`, `on_time_rate`, `review_score` |
| Status distribution | all filtered order facts | `status`, `orders` |
| Seller performance | deduplicated seller/order pairs | `seller`, `state`, `orders`, `delivery_days`, `on_time_rate`, `review_score` |
| Review experience | latest review per order | `score`, `orders`, `label`, `review_score` |
| Delivery source quality | filtered orders joined to source timestamps | `missing_delivery_timestamps`, `carrier_before_purchase` |

On-time denominators require both actual and estimated delivery timestamps.
Seller/order pairs are deduplicated before seller-level aggregation.
Delivered orders missing either actual or estimated delivery timestamps remain
in the source population and are excluded from the on-time denominator. Carrier
handoff-before-purchase records remain in the source data; they are counted
explicitly and do not redefine final customer delivery duration or on-time
status.

## SQL Insights contract

`GET /api/insights/queries` returns 25 catalog entries. Each entry includes an
ID, group, folder, business question, objective, SQL, demonstrated concepts,
metric definitions, output columns, interpretation, and limitations.

`GET /api/insights/queries/:id` executes only a catalog ID and returns:

```json
{
  "success": true,
  "data": {
    "rows": [],
    "durationMs": 123,
    "count": 0
  }
}
```

The endpoint is read-only. Unknown IDs return 404. SQL analyses use the full
historical dataset and do not inherit dashboard URL filters.

## Refresh and consistency

Imports refresh `analytics_orders` and invalidate API response caches after the
transaction commits. The local PGlite store must not be opened concurrently by
multiple standalone processes; use the running API for re-imports. Managed
PostgreSQL uses the same schema and refresh semantics.

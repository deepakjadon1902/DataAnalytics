# SQL business intelligence library

The Phase 2 catalog contains 25 executable PostgreSQL analyses. The canonical
catalog is `backend/src/services/sql-catalog.ts`; generated SQL files are
written to both `database/queries/` (the documented library) and `backend/sql/`
(backend-local compatibility) with `npm run sql:generate`.

## Query map

| IDs | Category | Analyses |
|---|---|---|
| 01–05 | Sales | Monthly revenue, month-over-month growth, AOV, category contribution, status performance |
| 06–10 | Customers | Top customers, repeat rate, purchase frequency, state distribution, RFM segmentation |
| 11–15 | Products | Top revenue, top quantity, category performance, low-review products, product revenue ranking |
| 16–20 | Delivery | Average duration, on-time rate, delayed states, estimated vs actual, delivery/review relationship |
| 21–25 | Payments & Sellers | Payment methods, installments, top sellers, seller order performance, seller delivery performance |

Each catalog entry contains the query ID, business question, objective, SQL,
concepts demonstrated, metric definition, output columns, interpretation, and
limitations. The SQL Insights API executes only known catalog IDs and returns
actual rows plus execution time.

## Correctness conventions

- Delivered revenue is item price for delivered orders, excluding freight.
- Payment value is kept separate because payment rows can include freight,
  vouchers, or adjustments.
- `analytics_orders` is one row per order and aggregates items and payments
  independently, preventing fan-out inflation.
- Customer retention uses `customer_unique_id`; `customer_id` remains the
  per-order source record.
- Seller order metrics deduplicate `(seller_id, order_id)` pairs.
- Product/category review metrics deduplicate order/product or order/category
  pairs before averaging order-level latest reviews.
- Delivery duration uses final customer delivery, not carrier handoff.
- On-time delivery requires actual and estimated dates and compares calendar
  dates; missing timestamps remain outside the denominator.
- Canceled and unavailable orders remain separate statuses.

The complete definitions are in [Metric definitions](metric-definitions.md),
and API response shapes are in [Dashboard data contracts](dashboard-data-contracts.md).

## SQL concepts demonstrated

The library deliberately demonstrates INNER JOIN, LEFT JOIN, GROUP BY, HAVING,
CASE, CTEs, subqueries, conditional aggregation, NULLIF/COALESCE, date
functions, `COUNT(DISTINCT ...)`, and the window functions `RANK`,
`DENSE_RANK`, `LAG`, `LEAD`, and `NTILE`. The order-grain views and
deduplication CTEs are part of the correctness design, not just presentation
helpers.

## Execution and validation

The full catalog was executed through the running API against the local
PGlite database: **25/25 passed**. Representative results and timings are
recorded in [SQL validation report](sql-validation-report.md). Backend tests
also reject unknown IDs and execute the catalog against an isolated PostgreSQL
engine.

## Dashboard mapping

- Executive Sales Analytics uses 01, 02, 03, 04, 05, 21.
- Customer & Product Intelligence uses 06, 07, 08, 09, 10, 11, 12, 13, 14,
  15.
- Operations & Delivery Analytics uses 16, 17, 18, 19, 20, 23, 24, 25.

These mappings are conceptual: the existing dashboard endpoints use the same
order-grain logic with URL filters, while the SQL Insights page intentionally
runs the full historical population for reproducibility.

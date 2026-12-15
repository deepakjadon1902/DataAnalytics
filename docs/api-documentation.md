# REST API

Base URL: `http://localhost:5001/api`. Success: `{ "success": true, "data": ... }`. Errors: `{ "success": false, "error": { "code": "...", "message": "..." } }`.

| Method / path | Result |
|---|---|
| GET /health | Database readiness probe (`SELECT 1`); returns a safe 503 when the database cannot be queried |
| GET /health/live | Process liveness only; used by Render's frequent health probes |
| GET /dashboard/sales | Sales KPIs, monthly trends, categories, payments, and order statuses |
| GET /dashboard/customers | Customer metrics, repeat rate, RFM, geography, frequency, top customers, categories, and paginated products |
| GET /dashboard/operations | Delivery KPIs, monthly performance, regions, sellers, reviews |
| GET /overview/kpis | Current and optional preceding-period KPIs |
| GET /sales/trends | Purchase-month revenue and order counts |
| GET /sales/categories | Category performance |
| GET /sales/payments | Delivered-order payment composition |
| GET /customers/metrics | Unique purchasing identities and repeat behavior |
| GET /customers/segments | RFM segments |
| GET /customers/top | Top customers by delivered purchase value |
| GET /products/performance | Paginated product results |
| GET /operations/delivery | Delivery trends, regions, statuses, sellers |
| GET /operations/regions | State-level delivery performance |
| GET /operations/sellers | Seller delivery performance |
| GET /operations/reviews | Review distribution and delivery association |
| GET /metadata/filters | Dataset date limits and actual filter values |
| GET /data/status | Source inventory, latest import, cleaning report |
| GET /data/import-progress | Current in-memory import job status |
| POST /data/import | Re-import local source files; disabled in production |
| GET /insights/summary | Computed business observations |
| GET /insights/queries | 25 pre-defined SQL analyses |
| GET /insights/queries/:id | Execute a known read-only analysis |
| GET /export/orders | Filtered CSV export, at most 100,000 orders |

Dashboard and analytical endpoints accept `from` / `to` (valid YYYY-MM-DD; inclusive end date), `category`, `status`, `payment`, and `state` (Brazilian two-letter state). `region` remains accepted as a backwards-compatible alias. Product results accept `page` (1+) and `limit` (1–100; default 10).

Category and payment filters select complete orders containing that category or payment method. SQL catalog queries intentionally use the full historical dataset and do not accept dashboard filters. User-provided arbitrary SQL is never executed. Invalid filters return 400; unknown endpoints/analyses return 404; duplicate imports return 409; production imports return 403.

CORS permits the configured frontend origin and its local 127.0.0.1 alias. Production startup validates database connectivity, imported data, and the populated analytics view before listening. `/health` performs a database readiness query and never returns connection details; `/health/live` is a database-independent liveness check. Imports are asynchronous controlled jobs and are not triggered by dashboard requests. CSV export quotes cells and neutralizes formula-leading text for spreadsheet safety. API routes use a configurable in-memory per-client rate limit; the health routes are exempt.

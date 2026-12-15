# Phase 3.2 application audit

**Audit date:** 2026-12-09  
**Scope:** Existing frontend, backend, SQL catalog, analytical contracts, ETL reports, tests, and dashboard screenshots. This is the pre-change audit; follow-up changes and verification are recorded in the project handoff.

## Existing foundation

- React 19 and TypeScript frontend with React Router, TanStack Query, Inter, and ECharts.
- Express 5 and TypeScript API over normalized PostgreSQL tables and the order-grain `analytics_orders` materialized view.
- Persistent local PGlite with a FIFO query queue; managed PostgreSQL support uses a connection pool.
- Nine source datasets, Python cleaning and reconciliation, 25 catalogued SQL analyses, metric definitions, API contracts, and data-management documentation.
- Lazy-loaded routes for Overview, Sales, Customers & Products, Operations & Delivery, Data Management, SQL Insights, and Documentation.
- Shared URL-backed date/category/state/status/payment filters; aggregate API responses are cached for five minutes with in-flight request sharing and import revision invalidation.
- Server-side aggregations, customer and product pagination, CSV export, loading/error/empty states, responsive navigation, and existing unit/API/E2E tests.

## Dashboard and interaction findings

| Area | Working today | Gaps to address |
|---|---|---|
| Overview and Sales | Real delivered revenue, delivered orders, AOV, cancellation rate, customer count, delivery duration, monthly sales/orders, category revenue, payment value mix, order status, category ranking, export | The executive insights are generic summaries. They do not yet show best revenue month, payment method usage leader, observed month-over-month movement, or cancellation performance context. |
| Customers & Products | Unique and repeat customer metrics, observed purchase frequency/value, RFM, geography, top customers, category metrics, and paginated product results | Product results are fixed to revenue rank, so the dashboard cannot answer “top products by quantity.” The five KPI cards wrap as four plus one at the desktop screenshot width. |
| Operations | Delivered, eligible, on-time, delayed, and duration KPIs; monthly on-time/delayed counts; estimated versus actual duration; state/seller performance; status and review views | The data-quality exception counts are not shown beside the delivery measures. The Python report records 166 carrier-before-purchase timestamps, but the app’s import report/API does not expose that count. The eight delivered orders outside the full-data on-time denominator also need a visible explanation. |
| Filters | Date range, category, customer state, status, payment; filters combine as an order cohort and are URL-backed; impossible ISO dates and reversed ranges are rejected by the API | “Reset” omits the date range and is hidden when only a date filter is active, so it is not a true clear-all action. Date inputs do not advertise the source range. |
| Data, SQL, Documentation | Import status and table counts, downloadable cleaning report, all 25 catalog entries, metric/RFM explanations, and dataset limitations | The downloadable Node import report lacks the carrier timestamp exception count already present in the Python report. |

## Visual and accessibility findings

- The screenshots show a coherent navy/blue BI layout, consistent navigation, Inter typography, white chart panels, and desktop/mobile layout rules. The existing design is a useful base to preserve.
- The main content max width is 1,620px rather than the 1,440px target. The six KPI views use three columns at common desktop sizes, which is consistent, but the five-card customer view produces an uneven final row.
- Many supporting labels, filters, table headings, and panel subtitles are 8–11px, below the requested readable 12–13px supporting-text scale. Several muted labels also use `#98A2B3`, which is low contrast on white.
- Charts expose accessible text alternatives and use canvas rendering; focus styles and a skip link exist. Small chart/table text and tooltip-only KPI definitions remain the main accessibility concerns.
- The desktop captures show clear chart layouts without 3D or truncated data tables. The order-status donut legend is paginated by ECharts at the screenshot width, which is functional but makes all status labels less immediately visible.

## Analytical and architecture findings

- The full-load reference metrics are supported by the checked-in reconciliation report: 99,441 orders; fact rows equal orders; delivered source revenue and fact revenue both equal BRL 13,221,498.11. At audit time, Operations showed 96,478 delivered, 96,470 eligible, 89,936 on time, and 6,534 delayed, matching the documented denominator (93.23%, then displayed to one decimal).
- Revenue is derived from delivered merchandise item price and excludes freight. Payment amounts are independent and may include freight. Customer identity uses `customer_unique_id`. Product and seller IDs remain anonymized; no cost, inventory, profit, or lifetime-value estimate is fabricated.
- Dashboard filters are implemented in parameterized SQL against complete order cohorts. The SQL catalog is intentionally unfiltered and read-only. Existing tests execute every catalog entry and verify fan-out-safe revenue, filter behavior, customer identity, export, and date validation.
- Dashboard services use `Promise.all`, but PGlite operations are serialized by the FIFO queue. This preserves database safety; each dashboard still performs several server-side aggregates. Browser query cache freshness was not aligned with the API’s five-minute historical-data cache, so navigation could refetch already cached aggregates.
- No database schema change is needed for the identified improvements. The serialized query client, existing routes, real dataset, and metric definitions can be preserved.

## Pre-change assessment

The application already covers most requested dashboard scope and the primary metric foundation is sound. Work should focus on evidence-based executive insights, product quantity ranking, transparent delivery-source exceptions, complete filter reset behavior, and legible spacing/type. Existing APIs and SQL should remain the source of dashboard values.

## Post-audit changes and verification

The targeted improvements are complete. The dashboard continues to use the existing React/Express/PGlite architecture, normalized Olist data, and established order-grain metrics. No schema changes or new dependencies were introduced.

- **Executive view:** added five data-derived insights for the best positive-revenue month, leading category and revenue share, most-used payment type by distinct orders, latest observed month movement, and cancellation rate with a comparable prior interval when available. Split payments can make payment-type order counts overlap; partial first/last months are identified as observed periods.
- **Customer and product view:** added server-side product ranking by quantity, alongside revenue ranking, and made the five KPI cards fit a consistent desktop row.
- **Operations and data quality:** exposed missing delivered-order timestamp counts and carrier-before-purchase source-record counts, with a note that anomalies are retained and the established on-time denominator is unchanged. On-time percentage is shown to two decimal places.
- **Filters and presentation:** Clear all now includes the date range and every cohort filter; date controls expose the source range and clamp presets to available dates. Increased supporting type size and contrast, tightened the desktop content width to 1,440px, improved chart update behavior, and made KPI help keyboard accessible.
- **Documentation:** updated the metric definitions, data contracts, business insights, README, and this audit report. Captured refreshed screenshots for the Overview, Sales, Customers, and Operations pages.

### Reconciled full-data reference values

The live application API and existing source reconciliation were checked against one another. Full-data values include BRL 13,221,498.11 delivered merchandise revenue, 99,441 orders, 96,478 delivered orders, 625 cancelled orders, and BRL 137.04 average delivered order value. Delivery counts are 96,470 eligible orders, 89,936 on time, and 6,534 delayed; this gives 93.23% on time. Eight delivered orders lack a required delivery timestamp and are outside that denominator. The exposed source-quality count is 166 carrier-before-purchase records. Customer measures use `customer_unique_id`; the delivered cohort contains 93,358 customers and 2,801 repeat customers (3.00%).

The catalog's AOV analysis reconciles to BRL 13,221,498.11 revenue across 96,478 delivered orders, and its on-time analysis reconciles to the same 96,470-order eligible denominator. Product quantity sorting is performed by the API before pagination. All values above are full-data reference checks; active filters change cohort-level values.

### Verification completed

- Backend TypeScript typecheck and production build passed.
- Backend tests passed: 17 tests across 2 files, including all 25 SQL catalog entries, timestamp-quality counts, combined filters, and server-side product ordering.
- Frontend production build passed. It emitted non-blocking Rollup annotation warnings from the existing Zod dependency. The main bundle is approximately 399 KB (124 KB gzip); ECharts remains in lazy-loaded chart chunks.
- Frontend unit tests passed: 5 tests.
- Playwright dashboard E2E passed: 6 tests, including route loading, filter and CSV behavior, Clear all, quantity ranking, mobile navigation/layout, and capture of all four screenshots.
- Python analytics tests passed: 6 tests.
- Screenshots: [Overview](screenshots/overview.png), [Sales](screenshots/sales.png), [Customers](screenshots/customers.png), [Operations](screenshots/operations.png).

### Remaining limits

PGlite still serializes database work through its existing FIFO queue. Dashboard queries are server-side and aggregate responses are cached for five minutes; TanStack Query freshness now matches that interval. Cold-cache aggregation latency remains the main performance constraint, while lazy-loaded routes/charts and paginated product/customer data bound client work. The review covered responsive behavior, keyboard access for KPI definitions, chart text alternatives, and contrast/type improvements; it was not a formal WCAG conformance audit. Tables remain horizontally scrollable on narrow layouts, and the ECharts order-status legend may paginate at narrower widths.

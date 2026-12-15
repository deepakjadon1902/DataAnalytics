# E-Commerce Intelligence Dashboard — Case Study

## Project summary

This project turns the Brazilian E-Commerce Public Dataset by Olist into an interactive analytics application. It combines a Python data-preparation pipeline, normalized PostgreSQL schema, 25 SQL analyses, and four React dashboards for sales, customers/products, and delivery operations.

**Deployment state:** The Olist dataset is imported into the existing Neon PostgreSQL production database and reconciled against the source counts and business metrics. All 25 SQL analyses and API analysis routes were verified against Neon through the restricted `app_runtime` role. Render and Vercel deployment and independent backup/restore verification are still pending; there are no verified live URLs. The captures below show local dashboard behavior, not production deployment screenshots.

## Problem and objectives

E-commerce teams need to understand revenue, customer activity, product demand, and delivery quality without mixing incompatible data grains. The project provides a consistent order-level analytical model and lets a reader explore the historical cohort using date, category, order-status, payment, and state filters.

The implementation objectives were to:

- Preserve source identifiers, row-level records, nulls, and timestamp anomalies.
- Avoid revenue inflation when orders contain multiple items, payments, or reviews.
- Define business measures once and apply those definitions across the API and SQL library.
- Present useful results through clear, filterable dashboards and explainable SQL.
- Keep the local PGlite development mode while preparing managed PostgreSQL support.

## Dataset

The [Olist public dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) covers Brazilian marketplace orders from September 2016 through October 2018. The source has 99,441 orders and nine CSV inputs covering customers, orders, order items, products, sellers, payments, reviews, geolocation, and product-category translations.

The period is historical and includes incomplete opening/closing months and orders in multiple statuses. Product and seller identifiers are anonymized. The repository does not include the source CSVs.

## Data preparation and quality

The Python pipeline uses Pandas and NumPy to normalize columns, preserve identifiers and ZIP prefixes as strings, validate numeric and timestamp fields, report duplicates and missing values, and reconcile source relationships. Decimal money values remain exact text through cleaning and are loaded as PostgreSQL `NUMERIC`, avoiding a float conversion. Source file hashes and an ETL format version create a reproducible dataset fingerprint.

The production-safe load path is separate from schema migration. It requires an initialized schema and an empty first-load target, uses a transaction and advisory lock, records the import report, refreshes the analytical materialized view, and checks counts and reference metrics. The guarded initial import completed against the authorized Neon production database. A retry with the same committed fingerprint validates the database and makes no row changes. The nine table counts and established reference metrics reconcile; detailed execution evidence is in the [Phase 4 final deployment report](phase-4-final-deployment-report.md).

## Analytical model and SQL

The canonical PostgreSQL schema stores source data in normalized tables with keys, relationships, numeric constraints, and indexes. `order_facts` aggregates items and payments independently before joining to the order grain. `analytics_orders` is an indexed materialized view for dashboard analysis. The migration runner stores SHA-256 checksums in `schema_migrations`; Prisma is descriptive and is not used to apply schema changes.

The 25-query SQL catalog covers:

- **Sales:** monthly revenue, month-over-month movement, average order value, category contribution, and order-status performance.
- **Customers:** top customer value, observed repeat purchasing, purchase frequency, customer geography, and RFM segmentation.
- **Products:** revenue and unit rankings, category/product performance, and low-review items.
- **Delivery:** duration, on-time performance, delayed delivery by state, expected-versus-actual timing, and delivery/review association.
- **Payments and sellers:** payment method mix, installments, seller sales, seller order performance, and seller delivery.

The dashboard filter behavior applies to complete order cohorts. The SQL library uses the full historical population so results are reproducible and comparable.

## Dashboard design

The four views are:

1. **Executive overview** — KPI cards, revenue/order trends, category and payment breakdowns, and data-derived business highlights.
2. **Sales analytics** — period trends, status distributions, payment values, and category contribution.
3. **Customers and products** — observed repeat purchasing, RFM segments, geography, category contribution, and paginated product rankings.
4. **Operations and delivery** — eligible/on-time/delayed counts, timestamp-quality notes, regional performance, seller comparisons, and review patterns.

Filters persist in the URL; clear-all restores the full selection. The application includes chart tooltips, CSV export, loading and empty states, responsive layouts, and a separate SQL insights page.

### Existing local validation captures

These captures show the real local dataset and dashboard output. They are not production deployment screenshots.

![Executive overview local capture](screenshots/overview.png)

![Sales analytics local capture](screenshots/sales.png)

![Customer and product local capture](screenshots/customers.png)

![Operations and delivery local capture](screenshots/operations.png)

## Findings

The verified full-data references are:

| Finding | Result |
|---|---:|
| Total orders | 99,441 |
| Delivered orders | 96,478 |
| Delivered merchandise revenue | BRL 13,221,498.11 |
| Average delivered order value | BRL 137.04 |
| Delivered unique customers | 93,358 |
| Repeat delivered customers | 2,801 (3.00%) |
| Eligible deliveries | 96,470 |
| On-time deliveries | 89,936 (93.23%) |
| Delayed deliveries | 6,534 |

Delivered revenue sums item prices and excludes freight. Repeat purchasing uses `customer_unique_id` and counts more than one delivered order in the observed window; it is not a lifetime-retention measure. On-time status compares calendar dates for delivered orders with both required timestamps.

Eight delivered orders without a required delivery timestamp remain outside the on-time denominator. The source has 166 carrier-before-purchase timestamp anomalies, which are retained and disclosed. Delivery/review differences show association and do not establish causality.

## Technical architecture

- **Frontend:** React, TypeScript, Vite, React Router, TanStack Query, ECharts.
- **API:** Node.js, Express, TypeScript, Zod, `pg` connection pool.
- **ETL:** Python, Pandas, NumPy, exact decimal reconciliation.
- **Local database:** persistent PGlite with a FIFO query queue.
- **Target hosting:** Neon PostgreSQL Free, Render Free in Singapore, and Vercel Hobby.

Production data and analytics have been verified on Neon. Hosting targets remain Neon PostgreSQL Free, Render Free in Singapore, and Vercel Hobby, but the Render service and Vercel site have not been deployed or independently verified. See the [Phase 4 final deployment report](phase-4-final-deployment-report.md) for current release status.

## Limitations and future work

- Public historical data only; no authentication or live commerce integration.
- No profit, inventory, stockout, procurement-cost, or actual lifetime-value calculation because the dataset does not provide the necessary inputs.
- Filtered dashboards and full-population SQL catalog have deliberately different population scope.
- Monthly boundary periods may be incomplete.
- Product names are not present and IDs are anonymized.
- Free hosting has cold-start, quota, support, and availability limitations; this is a public portfolio demonstration, not an availability-guaranteed service.
- Remaining work includes deploying the backend and frontend, verifying all dashboard flows against the live URLs, capturing actual production screenshots, creating an independent logical backup, and testing restoration into a separate disposable PostgreSQL database.

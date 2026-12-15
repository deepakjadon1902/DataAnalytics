# E-Commerce Intelligence Dashboard

A full-stack analytics portfolio project built around the Brazilian E-Commerce Public Dataset by Olist. It turns historical order, customer, product, payment, review, seller, and delivery data into four interactive dashboards and a catalog of 25 SQL business analyses.

**Live demo:** Pending production deployment and independent verification.  
**Dataset period:** September 2016–October 2018.  
**Current state:** The validated Olist schema and full dataset are loaded in the existing Neon production database. Counts and established metrics reconcile, and the built API passed a local production-mode smoke test through the restricted runtime role. Render and Vercel are not deployed; no live URL is available yet.

## Business problem and objectives

The project explores how an e-commerce operator can track merchandise sales, understand observed customer purchasing patterns, compare product/category performance, and identify delivery-service differences from transactional data. The analysis keeps each measure at its appropriate grain so multiple items, payments, and reviews do not inflate order-level results.

The application is designed to help a reader answer questions such as:

- How did delivered merchandise revenue and order volume change over the observed period?
- Which product categories contributed the most delivered merchandise value?
- How often did identified customers make more than one delivered purchase?
- How did delivery timing vary by month, customer state, and seller?
- What payment methods and installment patterns appear in the source records?

## Dataset and source

The project uses the [Brazilian E-Commerce Public Dataset by Olist on Kaggle](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce). The local source contains 99,441 orders across an 18-month historical window. The source files are not committed to this repository; use Kaggle's source and review its current terms before redistributing data.

The dataset includes customers, orders, order items, products, sellers, payments, reviews, geolocation observations, and a product-category translation file. Product and seller identifiers are anonymized, and the records describe a historical snapshot rather than live commerce activity.

## Verified analytical findings

These are full-dataset reference values recorded in the final quality audit and source reconciliation. Active dashboard filters can change cohort-level values.

| Measure | Result | Definition |
|---|---:|---|
| Orders | 99,441 | All source orders, including incomplete statuses |
| Delivered orders | 96,478 | Source status is `delivered` |
| Delivered merchandise revenue | BRL 13,221,498.11 | Delivered order item prices; freight excluded |
| Average delivered order value | BRL 137.04 | Delivered merchandise revenue divided by delivered orders |
| Delivered unique customers | 93,358 | Distinct `customer_unique_id` in the delivered cohort |
| Repeat customers | 2,801 (3.00%) | Delivered customers with more than one delivered order |
| Eligible deliveries | 96,470 | Delivered orders with actual and estimated timestamps |
| On-time deliveries | 89,936 (93.23%) | Actual delivery calendar date on or before estimate |
| Delayed deliveries | 6,534 | Eligible deliveries after the estimated calendar date |

Eight delivered orders are excluded from the on-time denominator because a required timestamp is missing. The source also contains 166 carrier-before-purchase timestamp anomalies; these records are retained and reported. Delivery/review comparisons are associations and do not establish causation. Revenue excludes freight and is not profit.

## Dashboards and analysis

- **Executive overview:** delivered revenue, delivered orders, average order value, cancellations, payment composition, category rankings, and data-derived highlights.
- **Sales analytics:** monthly trends, order status, category contribution, payment data, and period comparisons.
- **Customers and products:** unique and repeat purchasing, customer segments, geography, category performance, and paginated product rankings.
- **Operations and delivery:** delivery eligibility and timing, timestamp coverage, state and seller comparisons, order status, and review patterns.
- **Filters and export:** date, category, status, payment, and state filters persist in the URL; users can clear the full selection and export the selected order cohort.
- **SQL insights:** 25 executable analyses with explanations and results, spanning sales, customers, products, delivery, payments, and sellers.

The dashboard compares actual and estimated delivery using calendar dates. SQL analyses use the complete historical dataset so their results remain reproducible across dashboard filter selections.

## Technology and architecture

- **Frontend:** React, TypeScript, Vite, React Router, TanStack Query, and ECharts.
- **Backend:** Node.js, Express, TypeScript, Zod, and `pg`.
- **Analytics and ETL:** Python, Pandas, NumPy, and Decimal-safe revenue checks.
- **Local database:** persistent PGlite, preserving the serialized FIFO query queue used by local dashboard reads.
- **Production target:** Neon PostgreSQL Free, Render Free in Singapore, and Vercel Hobby. This target is not live yet.

```mermaid
flowchart LR
  Browser[React + Vite] -->|local /api proxy| Express[Express API]
  Express -->|local development| PGlite[(Persistent PGlite)]
  CSV[Original Olist CSV files] --> ETL[Python ETL]
  ETL --> PGlite
  Vercel[Vercel static site, planned] -. HTTPS API .-> Render[Render API, planned]
  Render -. TLS pooled connection .-> Neon[(Neon PostgreSQL, planned)]
  Operator[Controlled operator run] -. direct TLS .-> Neon
```

The canonical schema is `backend/src/database/schema.sql`. It defines the normalized source tables, constraints and indexes, an order-grain `order_facts` view, and an indexed `analytics_orders` materialized view. The SQL migration runner records checksums; Prisma is not the migration authority.

## ETL and data quality

The Python pipeline reads the nine source CSV files, normalizes types, retains source identifiers and source rows, validates primary and foreign-key relationships, and reconciles business metrics. Decimal values remain decimal text until PostgreSQL `NUMERIC` receives them. Input file hashes and an ETL format version form a source fingerprint.

The managed PostgreSQL load path is separate from schema migration. It requires a migrated, empty target for a first import, copies data in one transaction, records an import audit, refreshes the analytical materialized view, and checks counts and reference metrics. A matching fingerprint is verified and becomes a no-op on retry. It does not use truncate-and-replace against managed PostgreSQL.

Data-quality disclosures include missing delivery timestamps, negative delivery durations, the 166 carrier timestamp anomalies, incomplete boundary months, absent product names, and anonymized IDs. No profit, inventory, stockout, procurement cost, live transaction, or actual lifetime-value metric is inferred from fields the source does not contain.

## Screenshots

The images below are existing local validation captures of the real Olist-backed dashboard. They are useful previews and are not screenshots from a deployed site. Production captures will be added after the deployed application is verified.

![Executive overview — local validation capture](docs/screenshots/overview.png)

![Sales analytics — local validation capture](docs/screenshots/sales.png)

![Customer and product analytics — local validation capture](docs/screenshots/customers.png)

![Operations and delivery — local validation capture](docs/screenshots/operations.png)

## Run locally

Use Node.js 24 (or 22.12+) and Python 3.11+. The checked-in `.env.example` files contain variable names and local defaults only. Keep actual credentials in ignored local environment files.

Start the backend:

```powershell
cd backend
npm.cmd ci
npm.cmd run dev
```

Start the frontend in a second terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open <http://localhost:8081>. The API health endpoint is <http://localhost:5001/api/health>. With `DATABASE_URL` unset, the backend uses the existing persistent PGlite database. For a fresh local setup, place the nine source CSVs in `backend/data/raw/`; local startup can import them into PGlite.

To prepare and validate the source with Python:

```powershell
cd backend/analytics
uv sync --group dev
uv run python pipeline.py --api-url http://localhost:5001
uv run pytest
```

See [the ETL guide](docs/etl-pipeline.md), [database design](docs/database-design.md), [metric definitions](docs/metric-definitions.md), and [API contracts](docs/dashboard-data-contracts.md) for implementation details.

## Verification

Latest local checks during this deployment-preparation work (run 2026-12-10):

- Backend: 32 tests passed; TypeScript check and production build passed; npm audit found 0 vulnerabilities.
- Frontend: 5 unit tests passed; TypeScript check and Vercel production build passed. The asset scan used a non-production placeholder HTTPS API URL and found no localhost or database URLs; npm audit found 0 vulnerabilities.
- Python ETL: 10 tests passed. Pytest reported a cache-directory permission warning after the test run.
- Playwright: 9/9 local browser tests passed against the local app, including routes, filters, CSV export, chart tooltip, and mobile navigation. The PGlite counts were independently verified; the deployed browser smoke test has not run.
- Local PGlite verification: all nine established source counts and BRL 13,221,498.11 analytics revenue matched.
- Neon PostgreSQL migration and full dataset import: passed on 2026-12-14; the separate disposable standard PostgreSQL rehearsal was skipped as directed.
- Production-mode backend API smoke against Neon: passed; this was not a deployed Render or browser test.
- Deployed Playwright/browser verification, full deployed 25-analysis sweep, and backup/restore drill: not run.

Use `npm.cmd run test:e2e` from `frontend/` with the local app available to rerun browser coverage. The production Vercel build requires `VITE_API_BASE_URL` to be an absolute public HTTPS `/api` URL and scans generated assets for local hosts and database URLs.

## Deployment status and limitations

The selected target is Neon PostgreSQL Free in Singapore, Render Free in Singapore, and Vercel Hobby. Stages D1–D3 are complete: the canonical schema and full Olist dataset are loaded in Neon, all nine table counts and reference metrics reconcile, restricted role permissions passed, and the local production-mode API smoke passed. The ignored connection file contains the role URLs; no secrets are documented here. Render and Vercel are not deployed. This workspace has no Git metadata, and provider project/service state is not verified. No live URL is published. See the [Stage D3 report](docs/phase-4-stage-d3-import-report.md) and [Phase 4 deployment report](docs/phase-4-final-deployment-report.md) for evidence and remaining repository, provider, live verification, and backup gates.

Render Free can sleep after inactivity and has limited compute; the API may have a cold start. Vercel Hobby is intended for personal, non-commercial use. Neon Free has bounded storage, compute, and transfer. Check the current provider limits before launch and treat this as a portfolio demonstration rather than an availability-guaranteed service. See the [deployment architecture](docs/phase-4-deployment-architecture.md), [Stage B capacity assessment](docs/phase-4-stage-b-free-tier-readiness.md), and [current deployment report](docs/phase-4-final-deployment-report.md).

## Portfolio documentation

- [Project case study](docs/portfolio-case-study.md)
- [Resume project description](docs/resume-project-description.md)
- [Deployment runbook](docs/deployment/production-runbook.md)
- [Phase 4 Stage D3 database and import report](docs/phase-4-stage-d3-import-report.md)
- [Phase 4 final deployment report](docs/phase-4-final-deployment-report.md)
- [Phase 5 portfolio launch report](docs/phase-5-portfolio-launch-report.md)
- [Historical quality audit](docs/phase-3.3-final-quality-report.md)
#   D a t a A n a l y t i c s  
 
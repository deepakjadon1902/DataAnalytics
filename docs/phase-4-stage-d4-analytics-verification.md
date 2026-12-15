# Phase 4 Stage D4 — Production analytics verification

**Date:** 2026-12-15
**Target:** Neon project lively-firefly-15100031, production branch br-spring-dream-bik9bf4j, database neondb, Singapore, PostgreSQL 18.7
**Verdict:** **STAGE D4 COMPLETE WITH DOCUMENTED DISCREPANCIES**

## Scope and connection verification

The existing private backend/.env.neon configuration was read by the audit process without printing values. The SQL audit and production-mode API used only the pooled DATABASE_URL configured for app_runtime. The connection identified database neondb, role app_runtime, PostgreSQL 18.7, and the Singapore Neon pooler endpoint. The linked Neon project metadata and read-only CLI branch listing confirmed project lively-firefly-15100031 and the current production branch br-spring-dream-bik9bf4j.

The URL requires sslmode=require and channel_binding=require. The audit used the same TLS behavior as the backend: certificate verification enabled and node-postgres channel binding enabled. The Node TLS socket was encrypted and certificate-authorized. Neon’s server-side pg_stat_ssl view reported ssl=false after proxy termination; that view is not treated as evidence of client-side transport security.

All analytics SQL was executed inside a PostgreSQL READ ONLY transaction. The 25 files under database/queries were compared with the backend SQL catalog; IDs, normalized SQL definitions, and declared output-column lists matched. Every query returned rows, actual columns matched its declared columns, and numeric outputs were finite. No query file was changed.

## Individual analysis results

| ID | Analysis | Rows | Execution | Discrepancy |
|---|---|---:|---|---|
| 01 | Monthly revenue | 25 | Passed | — |
| 02 | Month-over-month growth | 25 | Passed | — |
| 03 | Average order value | 1 | Passed | — |
| 04 | Category revenue contribution | 74 | Passed | — |
| 05 | Order status performance | 8 | Passed | — |
| 06 | Top customers by value | 20 | Passed | — |
| 07 | Repeat purchase rate | 1 | Passed | — |
| 08 | Customer purchase frequency | 5 | Passed | — |
| 09 | State customer/revenue distribution | 27 | Passed | — |
| 10 | RFM segmentation | 6 | Passed | — |
| 11 | Top products by revenue | 20 | Passed | — |
| 12 | Top products by quantity | 20 | Passed | — |
| 13 | Category/product performance | 74 | Passed | — |
| 14 | Low-review products | 20 | Passed | — |
| 15 | Product revenue ranking | 20 | Passed | — |
| 16 | Average delivery duration | 1 | Passed | — |
| 17 | On-time delivery | 1 | Discrepancy | on_time_pct is 93; count ratio is 93.23% |
| 18 | Delayed delivery by state | 26 | Discrepancy | delay_pct differs from the count ratio in all 26 state rows; maximum absolute difference 0.99 percentage points |
| 19 | Estimated versus actual delivery | 23 | Passed | — |
| 20 | Delivery/review relationship | 2 | Discrepancy | low_score_pct differs from the low-score ratio in both outcome rows; maximum absolute difference 0.40 percentage points |
| 21 | Payment method distribution | 4 | Passed | — |
| 22 | Payment installments | 24 | Passed | — |
| 23 | Top sellers by value | 20 | Passed | — |
| 24 | Seller order performance | 25 | Passed | — |
| 25 | Seller delivery performance | 25 | Passed | — |

Execution, expected output columns, result shape, and nonempty result checks passed for all 25. Three analyses have semantic percentage discrepancies. Their SQL divides integer counts before converting the result to float, so the final cast cannot recover the fractional percentage. Query 17’s established denominator and delivery counts reconcile; its displayed percentage is truncated. Query 18 and Query 20 have the row-level ratio differences listed above. Other tested share/rate columns, including Query 7, Query 24, and Query 25, matched independently recomputed ratios for their returned rows.

No SQL was changed during D4. These findings should be handled in a separate reviewed SQL correction and regression stage before presenting the three affected percentages as precise values.

## Baseline reconciliation

The direct SQL results matched these established production figures:

| Check | Result |
|---|---:|
| Sum of monthly delivered revenue | BRL 13,221,498.11 |
| Delivered orders | 96,478 |
| Average delivered order value | BRL 137.0416 (displays as BRL 137.04) |
| Total orders across statuses | 99,441 |
| Delivered unique customers | 93,358 |
| Repeat customers / repeat purchase rate | 2,801 / 3.00% |
| Eligible deliveries | 96,470 |
| On-time deliveries | 89,936 |
| Delayed deliveries | 6,534 |
| On-time percentage in Query 17 | 93 returned; expected 93.23% from the validated counts |
| Orders missing customer delivery timestamp | 8 |
| Carrier-before-purchase anomalies | 166 |

Category and customer-frequency shares, state revenue share, and payment-value share totals matched 100% within expected rounding.

## Dashboard API verification

The backend production build was started locally with only the restricted pooled app_runtime connection. It reported Managed PostgreSQL and returned successful responses for:

- Process liveness and database readiness.
- Executive overview with 99,441 total orders and 96,478 delivered orders.
- Sales, customer, and operations dashboards.
- Product performance with quantity sorting and page/limit pagination.
- Date range, category, status, payment, and state filters individually.
- Combined date, category, delivered-status, credit-card-payment, and SP-state filters.
- Filtered customer and operations dashboards.
- Filter metadata, all nine production table counts, and the preserved import audit.
- The analysis catalog and all 25 individual analysis API routes. For each, HTTP status was successful and API row count/column names matched the direct SQL-file result.

The no-filter sales request returned the full order count, serving as the API clear-all/default comparison. The filter requests returned valid filtered results. No frontend code changed, so no frontend tests were needed for this stage. This was not a Render deployment or browser test.

## Integrity and permissions

The direct SQL audit compared table counts before and after the read-only workload; every count remained unchanged:

| Table | Before and after |
|---|---:|
| customers | 99,441 |
| orders | 99,441 |
| order_items | 112,650 |
| products | 32,951 |
| sellers | 3,095 |
| payments | 103,886 |
| reviews | 99,224 |
| geolocation | 1,000,163 |
| product_categories | 73 |

The import audit stayed at one run with latest ID 1. Runtime permission introspection confirmed app_runtime cannot create in the public schema or database, has no membership in schema_migrator or etl_loader, owns no application relations, and has no INSERT/UPDATE/DELETE/TRUNCATE privilege on any application relation or USAGE/UPDATE privilege on any application sequence. The queries ran under a read-only transaction and the API verification used GET requests only. No database objects or data were changed.

The local PGlite database, its FIFO query queue, source CSVs, and environment configuration were not changed.

## Regression checks

Run on 2026-12-15:

- Backend tests: 32/32 passed.
- Backend TypeScript check: passed.
- Backend production build: passed.
- SQL file/catalog normalization and column metadata comparison: all 25 matched.
- Direct production SQL query executions: 25/25 completed; three percentage discrepancies documented.
- Production API routes: all 25 SQL analysis routes plus dashboard and filter smoke checks passed.

Frontend tests/build were not rerun because frontend files were not changed. Playwright, Render/Vercel deployment checks, browser screenshots, and backup/restore tests were not run in this stage.

## Operational note and remaining work

Neon’s server-side TLS status view shows false behind its proxy for this connection. The client TLS socket was encrypted and certificate-authorized, and the production database URL required TLS and channel binding. The server-side view limitation is recorded rather than used to weaken TLS.

The disposable standard PostgreSQL rehearsal remains skipped as directed in the earlier stage. No Render or Vercel deployment occurred. The final deployed 25-query and browser verification, backup/export and restore drill, and provider monitoring remain Phase 4 work.

The only D4 discrepancies are the three SQL percentage calculations listed above. No values were altered to force agreement.

## D5 correction follow-up

Stage D5 corrected the integer-division calculations in analyses 17, 18, and 20 by using numeric arithmetic before rounding. The old values above are retained as the accurate D4 findings; they are superseded by the verified D5 results: analysis 17 is 89,936 / 96,470 = 93.23%, all 26 analysis 18 state percentages now equal their delayed/eligible ratios, and both analysis 20 outcome percentages now equal their low-score/reviewed ratios (Delayed 62.40%; On time 9.27%).

All 25 SQL analyses and their 25 API routes were rerun against Neon as `app_runtime`; row counts and import audit remained unchanged. See the [D5 correction and deployment-readiness report](phase-4-stage-d5-sql-percentage-fixes.md) for exact results, state percentages, test/build outcomes, Git verification, and the remaining deployment limitations.

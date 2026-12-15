# Phase 4 Stage D5 — SQL percentage fixes and deployment readiness

**Date:** 2026-12-15
**Target:** Neon project `lively-firefly-15100031`, production branch `br-spring-dream-bik9bf4j`, database `neondb`, Singapore, PostgreSQL 18.7
**Verdict:** **STAGE D5 COMPLETE WITH DOCUMENTED LIMITATIONS**

## Scope

Stage D5 corrected only analyses 17, 18, and 20, added a fractional-ratio API regression, ran every SQL analysis and analysis API route against Neon using `app_runtime`, confirmed data and import-audit stability, ran the requested tests/builds, and verified the GitHub `main` branch. No Render or Vercel deployment was performed, as directed.

## Corrections

The three queries multiplied an integer count by integer `100` and divided by an integer count before the final `float8` cast. PostgreSQL therefore truncated each ratio before rounding. The cast after `ROUND` could not restore its fractional part.

The expressions now use `100.0 * numerator / NULLIF(denominator, 0)` and round that full-precision numeric ratio to two decimal places before the existing `float8` cast. This preserves `NULLIF` handling, returned columns, filters, groupings, and definitions:

- **Analysis 17:** on-time delivered orders divided by eligible delivered orders (actual and estimated customer-delivery timestamps present). Result: **89,936 / 96,470 = 93.23%**; 6,534 delayed orders. The 8 timestamp-incomplete delivered orders remain excluded.
- **Analysis 18:** delayed eligible deliveries divided by eligible deliveries, per state, retaining the 50-delivery minimum and all 26 existing state rows. Every displayed percentage matches its count ratio.
- **Analysis 20:** low-score reviewed orders (score ≤ 2) divided by reviewed orders, separately for on-time and delayed eligible deliveries. Both rows match their count ratios.

Only the SQL definitions in `database/queries/delivery/17-on-time-delivery.sql`, `18-delayed-delivery-by-state.sql`, `20-delivery-review-relationship.sql`, their generated `backend/sql/delivery/` copies, and the corresponding backend catalog entries changed. No source data, baseline metric, or unrelated analysis changed. Local PGlite configuration and its FIFO query queue were preserved.

## Neon verification

All four configured variable names were present in ignored `backend/.env.neon`; values were never printed or included here. The runtime URL passed the project's Singapore Neon pooler, database, TLS, and channel-binding configuration checks. The authenticated PostgreSQL session confirmed project `lively-firefly-15100031`, branch `br-spring-dream-bik9bf4j`, database `neondb`, role `app_runtime`, and PostgreSQL 18.7. The client TLS socket was encrypted and certificate-authorized, and channel binding was required.

The direct SQL workload ran in one `READ ONLY` transaction. All 25 canonical SQL files matched their backend catalog definitions after comment/whitespace normalization. All returned their declared columns and finite numeric results. All 25 local production-configured API analysis GET routes returned matching row counts and columns; the corrected three API results matched the direct SQL results. Liveness and database-readiness routes returned `alive` and `ready`.

### Individual analysis execution results

| ID | Analysis | SQL rows | API rows | Result |
|---|---|---:|---:|---|
| 01 | Monthly revenue | 25 | 25 | Passed |
| 02 | Month-over-month growth | 25 | 25 | Passed |
| 03 | Average order value | 1 | 1 | Passed |
| 04 | Category revenue contribution | 74 | 74 | Passed |
| 05 | Order status performance | 8 | 8 | Passed |
| 06 | Top customers by value | 20 | 20 | Passed |
| 07 | Repeat purchase rate | 1 | 1 | Passed |
| 08 | Customer purchase frequency | 5 | 5 | Passed |
| 09 | State customer/revenue distribution | 27 | 27 | Passed |
| 10 | RFM segmentation | 6 | 6 | Passed |
| 11 | Top products by revenue | 20 | 20 | Passed |
| 12 | Top products by quantity | 20 | 20 | Passed |
| 13 | Category/product performance | 74 | 74 | Passed |
| 14 | Low-review products | 20 | 20 | Passed |
| 15 | Product revenue ranking | 20 | 20 | Passed |
| 16 | Average delivery duration | 1 | 1 | Passed |
| 17 | On-time delivery | 1 | 1 | Passed; 93.23% |
| 18 | Delayed delivery by state | 26 | 26 | Passed; all state ratios match |
| 19 | Estimated versus actual delivery | 23 | 23 | Passed |
| 20 | Delivery/review relationship | 2 | 2 | Passed; both ratios match |
| 21 | Payment method distribution | 4 | 4 | Passed |
| 22 | Payment installments | 24 | 24 | Passed |
| 23 | Top sellers by value | 20 | 20 | Passed |
| 24 | Seller order performance | 25 | 25 | Passed |
| 25 | Seller delivery performance | 25 | 25 | Passed |

Analysis 18 state delay percentages from the corrected SQL result:

| State | Delay % | State | Delay % | State | Delay % |
|---|---:|---|---:|---|---:|
| AL | 21.41% | MA | 17.43% | SE | 15.22% |
| PI | 13.87% | CE | 13.76% | BA | 12.16% |
| RJ | 12.11% | PA | 11.21% | ES | 10.73% |
| PB | 10.44% | TO | 9.85% | MS | 9.70% |
| PE | 9.60% | RN | 9.28% | SC | 8.21% |
| GO | 6.54% | RS | 6.08% | MT | 5.98% |
| DF | 5.67% | MG | 4.57% | SP | 4.49% |
| PR | 4.04% | AC | 3.75% | AP | 2.99% |
| RO | 2.88% | AM | 2.76% |  |  |

Analysis 20 low-score percentages, each independently recomputed from the returned numerator and denominator:

| Delivery outcome | Low-score orders | Reviewed orders | Low-score % |
|---|---:|---:|---:|
| Delayed | 3,982 | 6,381 | 62.40% |
| On time | 8,290 | 89,443 | 9.27% |

### Data and permission integrity

Before and after the SQL and API workload, all production table counts matched. The single import audit remained at ID 1 and its latest report digest was unchanged.

| Table | Before | After |
|---|---:|---:|
| customers | 99,441 | 99,441 |
| orders | 99,441 | 99,441 |
| order_items | 112,650 | 112,650 |
| products | 32,951 | 32,951 |
| sellers | 3,095 | 3,095 |
| payments | 103,886 | 103,886 |
| reviews | 99,224 | 99,224 |
| geolocation | 1,000,163 | 1,000,163 |
| product_categories | 73 | 73 |

Permission introspection as `app_runtime` confirmed: no database or public-schema CREATE, no membership in `schema_migrator` or `etl_loader`, no owned application objects, no INSERT/UPDATE/DELETE/TRUNCATE privilege on application relations, and no sequence USAGE/UPDATE privilege. The direct SQL transaction was read-only; API verification used GET requests; no production writes were issued.

## Regression checks

Run on 2026-12-15:

- Focused analytics API regression: **12/12 passed**. A local PGlite fixture produced fractional rates in all three analyses and checked the percentages against the actual numerator/denominator.
- Backend test suite: **33/33 passed** across 6 test files.
- Backend TypeScript check: **passed**.
- Backend production build: **passed**.
- Frontend TypeScript check: **passed**.
- Frontend `build:vercel`: **passed**. The build validator confirmed the production assets contain no local hosts or database URLs. Rollup emitted non-fatal dependency-comment warnings for Zod and removed those comments.
- Direct Neon SQL: **25/25 passed** under `app_runtime` in a read-only transaction.
- Production-configured local API routes: **25/25 passed**, with matching row counts and output columns.
- Analysis 17 baseline reconciliation: **89,936 / 96,470 = 93.23%**.
- Analysis 18: **26/26** state percentages match recomputed ratios.
- Analysis 20: **2/2** outcome percentages match recomputed ratios.

No frontend source changed, so frontend unit tests were not rerun. Playwright was not rerun. This stage did not test a deployed service or browser and did not deploy Render or Vercel.

## Git repository verification

The workspace is a valid checkout of `F:/Data Analytics`, branch `main`. Local HEAD and live `origin/main` both resolve to `00de26988b55df3e7bd5e79cdcab5d5ee531ce65`. `backend/.env.neon` is ignored and is not tracked. The Stage D5 source and documentation changes remain local and uncommitted; no push was made. Git reported a permission warning for the existing `backend/analytics/.pytest_cache/` directory during status inspection; it did not affect the source checks. The disposable Neon audit script was removed after verification.

## Limitations and next actions

- Render and Vercel remain undeployed. No public URL, production browser test, live frontend/API integration check, screenshot, or provider CORS/cold-start/rate-limit verification is claimed.
- The separate disposable standard PostgreSQL rehearsal remains skipped as previously directed.
- Independent backup export/restore testing remains outstanding.
- The final deployed 25-analysis and dashboard verification must run after deployment.
- No Git commit or push was made; review the current working diff and sensitive-file checks before committing or pushing.

The D4 report remains a historical record of the initial discrepancy discovery. Its percentage findings were fixed and reverified in this D5 report. Phase 4 overall remains incomplete until deployment and final live checks are independently verified.

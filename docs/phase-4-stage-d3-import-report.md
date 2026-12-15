# Phase 4 Stage D3 — Production schema and Olist import report

**Date:** 2026-12-14  
**Verdict:** **STAGE D3 COMPLETE**  
**Deployment status:** No Render or Vercel deployment was performed.

## Preflight and target identity

The guarded migration preflight rechecked the target immediately before writing. The read-only Neon inspector connected with the administrative inspection role over verified TLS and confirmed the intended Neon project `lively-firefly-15100031`, `production` branch (`br-spring-dream-bik9bf4j`), Singapore region, database `neondb`, and PostgreSQL 18.7. The application target still contained no application objects or data. The migration wrapper independently repeated its empty-target check under its migration lock. All connection URLs remain private in ignored `backend/.env.neon`; no values are reproduced here.

The direct inspection, migration, ETL, and pooled runtime connections authenticated as their intended roles. TLS certificate verification and `sslmode=require` plus `channel_binding=require` were validated by the project preflight. The normal backend was tested with only the restricted pooled `app_runtime` URL.

## Schema migration

The guarded production wrapper applied the canonical migration `0001_initial_schema`; it did not use Prisma migrations or create a second schema authority. The migration ledger contains the matching migration ID and SHA-256 checksum:

`d06577ecfada8aaa35bd022bb3cea37e89827df916a2b184ba4496a9c8f1f1c9`

The migration completed successfully and its checksum/state were checked after application. The resulting `public` schema contains:

- Tables: `customers`, `orders`, `order_items`, `products`, `sellers`, `payments`, `reviews`, `geolocation`, `product_categories`, `import_runs`, and `schema_migrations`.
- View: `order_facts`.
- Materialized view: `analytics_orders`.
- Sequences: `reviews_row_id_seq`, `geolocation_row_id_seq`, and `import_runs_id_seq`.
- Constraints: 11 primary keys, 7 foreign keys, and 3 check constraints; all are validated.
- Required indexes: all 12 expected indexes are present.
- Types: prices, freight and payment amounts use `NUMERIC(14,2)`; timestamp columns remain PostgreSQL timestamps; source payload fields use JSONB where defined.

Schema objects are owned by `schema_migrator`. The migration grant helper and independent ACL checks passed:

| Role | Verified permissions |
|---|---|
| `schema_migrator` | Owns migration-managed objects and has the DDL rights required by the checksummed migration path. It is not a superuser and has no CREATEDB or CREATEROLE privilege. |
| `etl_loader` | SELECT on import/validation relations; INSERT on the nine source tables and `import_runs`; USAGE on only required sequences; MAINTAIN on `analytics_orders` for refresh. No schema creation, ownership, UPDATE, DELETE, or TRUNCATE on source data. |
| `app_runtime` | SELECT on the nine source tables, `import_runs`, `order_facts`, and `analytics_orders`. No schema creation, DDL, ownership, sequence access, INSERT, UPDATE, DELETE, or TRUNCATE privileges. |

Role-level negative checks and relation-level ACL checks passed. Runtime DDL and destructive ETL capability checks were denied as expected.

## Initial Olist import

The existing guarded wrapper launched the existing Python ETL with the dedicated `etl_loader` connection and explicit production target/authorization flags. The load ran as a single transaction against the migrated empty target. It preserved the source files, source identifiers, Decimal/numeric handling, timestamp conversion, source fingerprints, validation checks, and import audit. No truncate/replace behavior was used.

The import completed with status `imported`, audit ID `1`, and source fingerprint:

`e0de2ead63666a9c8d1f2bf387e68af7dd43ab33cd0fab7e3bc0c96e803da649`

The analytical materialized view was refreshed and contains 99,441 order-grain rows. A retry with the same fingerprint is guarded by the existing idempotency behavior. The initial import was not repeated.

## Production row counts and integrity

All counts below were queried from Neon after import using the restricted runtime connection:

| Table | Expected | Neon rows | Result |
|---|---:|---:|---|
| customers | 99,441 | 99,441 | Match |
| orders | 99,441 | 99,441 | Match |
| order_items | 112,650 | 112,650 | Match |
| products | 32,951 | 32,951 | Match |
| sellers | 3,095 | 3,095 | Match |
| payments | 103,886 | 103,886 | Match |
| reviews | 99,224 | 99,224 | Match |
| geolocation | 1,000,163 | 1,000,163 | Match |
| product_categories | 73 | 73 | Match |

All primary-key duplicate checks and foreign-key orphan checks passed. The import audit contains one completed run. `analytics_orders` is populated with 99,441 rows. No source CSV was changed.

## Analytics reconciliation

The post-import PostgreSQL calculations match the established definitions and reference values:

| Measure | Neon result |
|---|---:|
| Delivered merchandise revenue | BRL 13,221,498.11 |
| Total orders | 99,441 |
| Delivered orders | 96,478 |
| Average delivered order value | BRL 137.04 |
| Repeat purchase rate | 3.00% (2,801 of 93,358 delivered unique customers) |
| Eligible deliveries | 96,470 |
| On-time deliveries | 89,936 |
| On-time rate | 93.23% |
| Delayed deliveries | 6,534 |
| Delivered orders excluded for missing required timestamps | 8 |
| Carrier-before-purchase timestamp anomalies | 166 |

The eight records remain excluded from the on-time denominator, and the 166 anomalies remain retained and disclosed. No metric definition or expected figure was altered to force agreement.

## Storage, runtime, and API verification

Post-import `pg_database_size` reported **296,501,248 bytes (282.77 MiB)** for the database, below Neon Free's 1 GB per-project storage allowance. This is a PostgreSQL database-size measurement, not a Neon billing/dashboard usage reading. Compute-hour and network-transfer usage were not available in the checks run for this stage.

The backend was started locally from its production build with the restricted `app_runtime` pooled connection and production configuration. The read-only API smoke check passed:

- Liveness and database readiness.
- Overview, sales, customer, product, and operations dashboard endpoints.
- Sales trends/categories/payments, customer metrics/segments/top customers, product performance, and operations delivery/regions/sellers/reviews.
- Filter metadata and a combined-filter request.
- Insights summary and the 25-analysis catalog; selected AOV, repeat-rate, and on-time-delivery analyses returned successfully.
- Data status identified Managed PostgreSQL and all nine data tables.
- The production import endpoint returned the expected 403 `IMPORT_DISABLED` response.

These checks prove the built API can query the Neon data through the restricted role. They are not a Render deployment or browser test.

## Commands, tests, and limitations

The production schema was applied only through `node scripts/run-production-migration.mjs --authorize-production-migration`. The dataset was imported only through `node scripts/run-production-etl.mjs --target=production --authorize-production-import`. The read-only inspection/audit scripts and the API smoke runner were temporary local files; they are removed after report preparation. An early launcher attempt failed before starting Python because the expected `uv` executable was unavailable; the wrapper was corrected to use the existing project virtual environment when present. That attempt performed no database writes. The eventual guarded import succeeded.

The disposable standard PostgreSQL rehearsal was skipped as directed; the successful migration/import on Neon is not represented as a rehearsal. No regression test suite, TypeScript check, or frontend build was rerun for D3. Earlier local test results remain historical. Render and Vercel were not accessed or deployed, Playwright was not rerun, no production browser screenshots were captured, and a backup/export or restore drill was not performed. Those are later deployment/operations checks.

Local PGlite data and FIFO query queue were not modified. `backend/.env` was left unchanged; the production connection file remains ignored and was not added to source control. This workspace has no Git metadata, so tracked status cannot be independently confirmed.

## Remaining work

1. Verify the intended Git repository, branch, and deployment commit; provide a repository-backed workspace if deployment from source is required.
2. Configure and deploy the Render Free Singapore backend and verify its live health/readiness, CORS, rate limits, logs, and cold-start behavior.
3. Configure and deploy the Vercel Hobby frontend against the verified Render URL and test routes, dashboard charts, filters, and live data in a browser.
4. Create a protected logical database export and test restoration only into a separate disposable database.
5. Run the full deployed production verification and publish only independently verified URLs and screenshots.

**Phase 4 remains INCOMPLETE / BLOCKED** until the backend and frontend are deployed and production verification, backup/recovery, and the remaining operational checks are complete.

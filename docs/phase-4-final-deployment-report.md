# Phase 4 final deployment report

**Report date:** 2026-12-15  
**Approved target:** Neon PostgreSQL Free (Singapore), Render Free (Singapore), Vercel Hobby  
**Overall status:** **PHASE 4 — INCOMPLETE / BLOCKED**

## Executive status

| Stage | Result |
|---|---|
| D1 — Neon read-only inspection | Complete. The intended production target was authenticated and confirmed empty before writes. |
| D2 — least-privilege roles | Complete. Dedicated migration, ETL, and pooled runtime roles were created/configured and verified. |
| D3 — production schema and initial Olist import | Complete. Canonical checksummed migration, scoped grants, full dataset, exact counts, reference metrics, and restricted-role API checks passed. |
| Render backend deployment | Not complete. No verified repository/service access or live URL. |
| Vercel frontend deployment | Not complete. No verified repository/project access or live URL. |
| Final live checks and backup drill | Not complete. No deployed browser verification, full deployed 25-analysis sweep, or tested export/restore. |

The disposable standard PostgreSQL rehearsal was skipped as directed. Neon schema migration and import were performed against the approved production target; these are production results, not a rehearsal. The project is not deployed and has no verified live URLs or production screenshots.

## Target and architecture

- Neon project: lively-firefly-15100031
- Branch: production (br-spring-dream-bik9bf4j)
- Database: neondb
- Region: Singapore (ap-southeast-1)
- PostgreSQL: 18.7
- Backend target: Render Free in Singapore, Node 24, root backend
- Frontend target: Vercel Hobby, root frontend
- Local mode: persistent PGlite with its existing FIFO query queue

Production uses the existing canonical SQL schema/migration runner; Prisma is not the schema authority. The application runtime connects through the Neon pooler as app_runtime. Migration and ETL use their dedicated direct connections. Local PGlite configuration and its queue were not changed. The active backend/.env was not changed.

## D1 and D2 evidence

The authenticated read-only D1 inspector confirmed the project, branch context, database, owner role, TLS, and empty target. The migration wrapper repeated the empty-target gate immediately before DDL.

The configured roles are schema_migrator, etl_loader, and app_runtime. Direct owner inspection, direct migration, direct ETL, and pooled runtime connections authenticated with TLS certificate verification and required channel binding. Credentials and connection values remain only in ignored backend/.env.neon; none is included here. Runtime does not use the owner connection.

## Schema migration and permissions

The guarded production migration applied 0001_initial_schema. Its recorded SHA-256 checksum is:

d06577ecfada8aaa35bd022bb3cea37e89827df916a2b184ba4496a9c8f1f1c9

Post-migration inventory:

- 11 tables: nine Olist source tables plus import_runs and schema_migrations
- order_facts view and populated analytics_orders materialized view
- Three sequences
- 11 primary keys, 7 foreign keys, and 3 validated check constraints
- All 12 expected indexes
- Money fields use NUMERIC(14,2); timestamp and JSONB columns match the canonical DDL

The objects are owned by schema_migrator. Permission checks verified the intended grants:

| Role | Effective access |
|---|---|
| schema_migrator | Migration DDL rights and object ownership required by the checksummed migration process; no superuser, CREATEDB, or CREATEROLE. |
| etl_loader | SELECT for import/validation; INSERT only on the nine source tables and import_runs; USAGE only on required sequences; MAINTAIN on analytics_orders for refresh. No schema creation, ownership, UPDATE, DELETE, or source-table TRUNCATE. |
| app_runtime | SELECT on the nine source tables, import_runs, order_facts, and analytics_orders. No DDL, schema creation, ownership, sequence access, INSERT, UPDATE, DELETE, or TRUNCATE privileges. |

Role-level and relation-level negative checks passed. Runtime schema creation and ETL/destructive privileges were denied.

## Dataset import and reconciliation

The guarded Python ETL used etl_loader, explicit production-target authorization, one transaction, and the existing source fingerprints and audit logic. It preserved source identifiers, Decimal-safe amounts, timestamps, null handling, and the original CSV files. It did not use truncate-and-replace. Import audit ID is 1; the source fingerprint is recorded in the Stage D3 report.

| Table | Expected rows | Neon rows |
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

Primary-key duplicate checks and foreign-key orphan checks passed. analytics_orders contains 99,441 populated rows.

| Reconciled metric | Neon result |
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
| Delivered orders excluded for missing timestamps | 8 |
| Carrier-before-purchase timestamp anomalies | 166 |

The established definitions were preserved. The eight timestamp-incomplete delivered orders remain excluded from the on-time denominator; the 166 carrier-before-purchase anomalies remain retained and documented.

Post-import PostgreSQL pg_database_size returned 296,501,248 bytes (282.77 MiB), below the 1 GB Neon Free storage allowance. This is a database-reported size, not a Neon usage-dashboard reading. Compute and transfer usage were not measured.

## Backend and frontend deployment

### Backend

render.yaml specifies Render Free, Singapore, Node 24, root backend, build npm ci && npm run build, start npm start, and liveness path /api/health/live. Production runtime must use the restricted pooled app_runtime connection with TLS and channel binding. The API has production configuration validation, exact-origin CORS, security headers, safe error responses, request limits, and configurable per-client rate limits. Rate-limit behavior behind Render's proxy chain still needs live verification.

The built API was started locally in production mode with the restricted Neon runtime role. Read-only smoke checks passed for liveness, database readiness, all four dashboard API routes, dashboard analytics endpoints, filter metadata, combined filters, insights, and selected SQL analyses. The SQL catalog returned 25 analyses. The import route returned 403 IMPORT_DISABLED. This does not establish a Render deployment or live CORS/cold-start behavior.

### Frontend

frontend/vercel.json sets the SPA fallback and Vite output. The intended project root is frontend; build command is npm run build:vercel; the public VITE_API_BASE_URL must point to the verified Render HTTPS /api origin. The build must be run with that value and assets scanned before deploy. No Vercel project, live URL, production asset, or browser session was verified.

### Deployment source and commit

This workspace has no Git metadata, remote, branch, or commit to verify. No push, Render deploy, or Vercel deploy was attempted. A repository-backed checkout and provider project/service access are required before those steps.

## Tests actually run and not run

New D3 evidence:

- Guarded production schema migration and post-migration checksum/inventory verification: passed.
- Role ACL checks, runtime negative permission checks, and ETL scope checks: passed.
- Guarded Python Olist import, expected row counts, integrity and metric validation: passed.
- Read-only post-import Neon verification and database size query: passed.
- Local production-mode backend API smoke against Neon with app_runtime: passed.
- SQL catalog count of 25 and selected AOV, repeat-rate, and on-time analysis endpoints: passed.

An initial ETL launch attempt failed before Python execution because the expected uv executable was absent; the wrapper was corrected to use the existing backend analytics virtual environment. No database writes occurred in that failed launch. The subsequent guarded import succeeded.

No backend/frontend/Python regression suite, TypeScript check, or production build was rerun for D3. Historical local results from earlier work are not represented as newly executed. Playwright was not rerun, no deployed environment tests were possible, no production screenshots were captured, and the full individual 25-analysis execution sweep remains outstanding.

## Security, backups, and free-tier limitations

Secrets are not included in this report. .gitignore covers environment files, but the checkout has no Git metadata, so tracked-file status could not be independently verified. No credential was committed during this work.

No independent database export or restore test was performed. Before calling Phase 4 complete, create a protected logical export using a direct TLS endpoint and an external protected password/service file, encrypt and store the archive outside the repository and workstation, record its checksum and source fingerprint, then restore into a separate disposable database only. Never restore over production.

Neon Free storage is currently measured below 1 GB, but compute and public transfer quotas still need provider usage monitoring. Render Free may sleep after inactivity, has cold starts and limited shared compute; it is not always-on. Vercel Hobby is restricted to personal, non-commercial use. These limits are described in the Stage B readiness assessment.

## Remaining manual/provider actions

1. Make the correct Git repository and deployment branch available, or open a repository-backed workspace. Confirm repository identity before pushing.
2. Inspect existing Render and Vercel projects. If either is absent, create it only with the required provider authorization.
3. Configure Render environment values through its secret settings, using the restricted runtime connection; deploy and verify liveness/readiness, CORS, rate limiting, logs, database access, and cold starts.
4. Configure Vercel with the verified Render API URL; build, scan assets, deploy, and verify deep links, dashboards, charts, filters, and live data in a browser.
5. Run all 25 SQL analyses through the deployed API and perform the full production verification.
6. Create and test the independent backup/restore workflow described above.
7. Add only verified production URLs and actual production screenshots to the README.

## Final verdict

**PHASE 4 — INCOMPLETE / BLOCKED.** Stage D3 is complete: Neon contains the validated canonical schema and full reconciled Olist dataset, and the local production-mode API successfully read it through the restricted role. Phase 4 remains incomplete because Render and Vercel are not deployed or independently verified, the full deployed 25-analysis sweep is outstanding, and backup/restore has not been tested.

The complete D3 details are in the Stage D3 report, and controlled operational commands are in the production runbook. No live URL or deployment screenshot is available to publish.

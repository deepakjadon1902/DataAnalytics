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
| D4 — production analytics verification | Complete with documented discrepancies. All 25 SQL files and API analysis routes ran through app_runtime; counts/audit remained stable. Three percentage calculations were identified as inaccurate. |
| D5 — SQL percentage fixes and verification | Complete with documented limitations. All three calculations were corrected; all 25 SQL files and API routes passed against Neon with unchanged counts and import audit. |
| D6 — release preparation and backup/restore | Complete with documented limitations. Reviewed release is pushed to `main`; no independent logical archive or restore test was completed because PostgreSQL dump tools and a disposable restore target are unavailable. |
| Render backend deployment | Not complete. No verified repository/service access or live URL. |
| Vercel frontend deployment | Not complete. No verified repository/project access or live URL. |
| Final live checks and backup drill | Not complete. No deployed browser verification or tested export/restore; confirm the 25-analysis sweep against the eventual deployed URL. |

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

The built API was started locally in production mode with the restricted Neon runtime role. D4 dashboard/filter API smoke checks passed. In D5, all 25 SQL analyses and their API routes passed again; the three percentage calculations now match count ratios: analysis 17 is 93.23%, all 26 analysis 18 state rates match, and analysis 20 is 62.40% for delayed and 9.27% for on-time reviews. This does not establish a Render deployment or live CORS/cold-start behavior. See the [D4 report](phase-4-stage-d4-analytics-verification.md) for the historical findings and the [D5 report](phase-4-stage-d5-sql-percentage-fixes.md) for corrected results.

### Frontend

frontend/vercel.json sets the SPA fallback and Vite output. The intended project root is frontend; build command is npm run build:vercel; the public VITE_API_BASE_URL must point to the verified Render HTTPS /api origin. The build must be run with that value and assets scanned before deploy. No Vercel project, live URL, production asset, or browser session was verified.

### Deployment source and commit

The workspace is a valid checkout of the verified GitHub repository on `main`. At final release time, `git ls-remote origin refs/heads/main` confirmed the remote baseline at `00de26988b55df3e7bd5e79cdcab5d5ee531ce65`; the reviewed release was committed and pushed to `main`. The resulting commit is recorded in the final execution update below. No Render or Vercel deployment was attempted because no verified provider project, service, or account-control interface was available.

## Tests actually run and not run

New D3 evidence:

- Guarded production schema migration and post-migration checksum/inventory verification: passed.
- Role ACL checks, runtime negative permission checks, and ETL scope checks: passed.
- Guarded Python Olist import, expected row counts, integrity and metric validation: passed.
- Read-only post-import Neon verification and database size query: passed.
- Local production-mode backend API smoke against Neon with app_runtime: passed.
- SQL catalog count of 25 and selected AOV, repeat-rate, and on-time analysis endpoints: passed.

New D4 evidence from 2026-12-15:

- Backend tests: 32/32 passed; TypeScript check and production build passed.
- All 25 SQL files under database/queries executed under app_runtime in a PostgreSQL READ ONLY transaction; expected output columns and nonempty result structures matched.
- All 25 analysis API routes and dashboard/filter API smoke checks passed against Neon.
- Production row counts and the one-run import audit remained unchanged before and after the SQL workload.
- Runtime role checks confirmed no schema/database create, table write/truncate, sequence usage, or application-relation ownership privileges.
- Three SQL percentage discrepancies were detected: analysis 17 (1 row), analysis 18 (26 rows), and analysis 20 (2 rows). They use integer division for count-based percentages; no query was changed.

An initial ETL launch attempt failed before Python execution because the expected uv executable was absent; the wrapper was corrected to use the existing backend analytics virtual environment. No database writes occurred in that failed launch. The subsequent guarded import succeeded.

No backend/frontend/Python regression suite, TypeScript check, or production build was rerun for D3. Backend tests, TypeScript check, and build were run for D4 as listed above. The frontend unit tests were not rerun in D5; the frontend TypeScript check and production build were run and passed as recorded below. Playwright was not rerun, no deployed environment tests were possible, no production screenshots were captured, and the 25-analysis sweep remains to be confirmed against the deployed service after deployment.

Stage D5 checks run on 2026-12-15:

- Focused fractional-percentage analytics API regression: 12/12 passed; full backend suite: 33/33 passed.
- Backend TypeScript check and production build: passed.
- Frontend TypeScript check and Vercel production build: passed. The asset verifier found no local hosts or database URLs; Rollup emitted non-fatal Zod comment-position warnings.
- All 25 canonical SQL files executed under `app_runtime` in a read-only Neon transaction, and all 25 production-configured analysis API routes returned matching row counts and output columns.
- Analysis 17 reconciled at 89,936 / 96,470 = 93.23%. All 26 analysis 18 state percentages and both analysis 20 outcome percentages matched their underlying count ratios (Delayed 62.40%; On time 9.27%).
- The nine production table counts and import audit ID/report digest were unchanged. Runtime permission checks confirmed no schema/database creation, application-object ownership, data writes/truncation, migration/ETL membership, or sequence writes.
- Git repository, branch and remote `main` were verified at commit `00de26988b55df3e7bd5e79cdcab5d5ee531ce65`; ignored `backend/.env.neon` is not tracked. No push or deployment occurred.

## Security, backups, and free-tier limitations

Secrets are not included in this report. The verified Git checkout ignores `backend/.env.neon`, and `git ls-files` confirmed that it and `backend/.env` are not tracked. No environment file or connection secret was added to the Stage D5 changes.

Stage D6 attempted the tool/target preflight but did not create a logical backup: `pg_dump` and `pg_restore` are not installed, no standard PostgreSQL installation or Docker is available, and WSL has no configured distribution. No database export file exists, and no archive size/listing/checksum was produced. The Neon project has only the production branch; no independent disposable restore destination was available. Neon currently documents a six-hour instant-restore history window on the Free plan, but this provider-managed point-in-time recovery is not an independent export archive or a tested restore, and this project's Console recovery configuration was not inspected. No tool was installed and no restore was attempted. The safe direct-endpoint, protected service/passfile export and isolated restore procedure is documented in the [Stage D6 report](phase-4-stage-d6-release-and-backup-readiness.md) and [production runbook](deployment/production-runbook.md). See [Neon's current FAQ on instant restore](https://neon.com/faqs).

The D6 release review found no deletions. Before commit, the intended files were staged explicitly, the staged diff passed whitespace checks, and a local credential-pattern scan found no matches; no dedicated secret scanner is installed. `.env` files, `.neon`, source CSVs, local databases, and generated secrets were not staged. The live GitHub check succeeded on the authorized network path, and the reviewed release was pushed to `main`. See the final execution update below for the commit hash.

Neon Free storage is currently measured below 1 GB, but compute and public transfer quotas still need provider usage monitoring. Render Free may sleep after inactivity, has cold starts and limited shared compute; it is not always-on. Vercel Hobby is restricted to personal, non-commercial use. These limits are described in the Stage B readiness assessment.

## Remaining manual/provider actions

1. Connect the existing Render and Vercel projects/accounts through an available provider interface. No project creation or deployment was performed.
2. Configure Render's secret environment using only the restricted pooled `app_runtime` connection; deploy and verify health/readiness, CORS, rate limiting, logs, database access, and cold starts.
3. Set Vercel's public `VITE_API_BASE_URL` to the verified Render API URL, build, scan assets, deploy, and verify deep links, dashboard pages, charts, filters, and live data.
4. Run production API and browser verification, including all 25 SQL analyses and the corrected percentage calculations, without modifying metric definitions.
5. Create an independent logical backup on a host with PostgreSQL 18 client tools, then restore it into an authorized disposable PostgreSQL destination and reconcile schema, counts, and metrics.
6. Add only verified production URLs and actual production screenshots to the README.

## Final project completion run — 2026-12-15

- Backend: 33/33 tests passed; TypeScript check and production build passed.
- Frontend: 5/5 unit tests, TypeScript check, and standard production build passed. The Vercel-specific build guard stopped because `VITE_API_BASE_URL` has no verified Render origin. The build emitted non-fatal Rollup warnings about dependency annotations.
- Python ETL: 10/10 tests passed.
- Playwright: 9/9 local browser tests passed, including a local screenshot test. These are not production screenshots.
- Security/dependency: full `npm audit` on backend and frontend each reported zero vulnerabilities; the changed/added source and documentation passed a local credential-pattern scan with zero matches.
- GitHub: remote `main` was verified at pre-release baseline `00de26988b55df3e7bd5e79cdcab5d5ee531ce65`; the reviewed release was pushed and independently rechecked at `649a8b2813008d016b2799c15eb006a0237c994a`.
- Browser/provider tooling failed to start, so Render/Vercel account state could not be inspected. No cloud resource was created, no deployment was attempted, and no live URL or production screenshot is claimed.
- Backup/restore: no archive was created because `pg_dump` and `pg_restore` are unavailable. No safe disposable restore destination was available; restore verification remains pending.

## Final verdict

**PHASE 4 — INCOMPLETE / BLOCKED.** The validated Neon schema and Olist dataset, restricted runtime role, all 25 analyses/API routes, and corrected percentage metrics have passed the recorded production checks. The reviewed release is on GitHub `main`, and the latest local regression suites passed. Render and Vercel are not deployed or independently verified; deployed browser/API checks, a backup archive, and independent restore testing remain outstanding. The Vercel-specific production build also requires a real verified Render API URL. Do not describe this project as fully deployed until these gates pass.

The [Stage D3 report](phase-4-stage-d3-import-report.md), [Stage D4 report](phase-4-stage-d4-analytics-verification.md), [Stage D5 report](phase-4-stage-d5-sql-percentage-fixes.md), [Stage D6 report](phase-4-stage-d6-release-and-backup-readiness.md), and [production runbook](deployment/production-runbook.md) record database evidence and next steps. No live URL or deployment screenshot is available to publish.

# Production deployment runbook

This runbook describes the approved zero-cost target and current operational state. On 2026-12-14, the read-only preflight verified Neon project `lively-firefly-15100031`, production branch `br-spring-dream-bik9bf4j`, Singapore, database `neondb`, PostgreSQL 18.7, and an empty application target. Stage D3 then applied the canonical checksummed schema and imported the validated Olist dataset through the guarded wrappers. All nine table counts and reference metrics reconciled; PostgreSQL reported 282.77 MiB database size. The runtime API smoke check passed locally against Neon through `app_runtime`. No Render or Vercel deployment has been verified. Credentials remain only in ignored `backend/.env.neon`; the active `backend/.env` remains PGlite-only. Never paste database URLs, passwords, or tokens into chat.

## Approved target

| Component | Target |
|---|---|
| Database | Existing Neon project `lively-firefly-15100031`, `production` branch, Singapore (`ap-southeast-1`) |
| API | Render Free Web Service, Singapore |
| Frontend | Vercel Hobby, personal portfolio use, free `vercel.app` domain |
| Local mode | Persistent PGlite and its FIFO query queue |

The intended public site is a personal portfolio demonstration. Render documents its Free compute as unsuitable for production applications; it can sleep after 15 minutes without inbound traffic and may take about a minute to wake. Keep the service small and describe its availability limits accurately. [Render Free limitations](https://render.com/docs/free)

Vercel Hobby is restricted to personal, non-commercial use. Keep the project within that use and verify current terms before launch. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) · [Vercel Terms](https://vercel.com/legal/terms)

## Step 1 — Read-only Neon target inspection

The Neon CLI 9.15.3 is installed and its read-only project branch listing works. PostgreSQL, Render, and Vercel CLIs are absent; the workspace has no Git metadata or remote. The computer-use browser runtime was unavailable, so provider dashboard state was not inspected. The active `backend/.env` has no database URL. Ignored `backend/.env.neon` is not auto-loaded by the application; it contains the direct owner inspection URL, direct migration and ETL URLs, and restricted pooled runtime URL.

1. The Neon CLI has linked project `lively-firefly-15100031` in `.neon`. Its current branch listing resolved the default branch as `production` (`br-spring-dream-bik9bf4j`) and `ready`; the connection hostname identifies Singapore.
2. `DATABASE_URL_UNPOOLED` authenticates as `neondb_owner` for inspection only; `DATABASE_MIGRATION_URL` uses `schema_migrator`, `ETL_DATABASE_URL` uses `etl_loader`, and pooled `DATABASE_URL` uses `app_runtime`. Never use the owner role as the backend runtime account.
3. After a future owner password rotation in Neon Console, do not pull directly over `.env.neon`: Neon env pull may replace the restricted pooled `DATABASE_URL` and the dedicated migration/ETL URLs. Pull to a separate ignored temporary file and merge only the refreshed `DATABASE_URL_UNPOOLED` plus verified branch metadata into `.env.neon`, preserving the other three configured variables. Keep CLI output suppressed and remove the temporary file when done:

   ```powershell
   $pullOutput = & neon.cmd env pull --file backend/.env.neon.owner-refresh 2>&1
   $pullExitCode = $LASTEXITCODE
   $pullOutput = $null
   if ($pullExitCode -ne 0) { throw "Neon env pull failed (exit code $pullExitCode)." }
   ```

   This captures and discards CLI output so a connection URL cannot be echoed. Do not print either file or paste values into chat. The inspector uses `DATABASE_URL_UNPOOLED` by default; `DATABASE_INSPECTION_URL` is an optional direct-URL override. Confirm TLS and `channel_binding=require` remain set.

4. From `backend/`, run:

   ```powershell
   npm.cmd run db:inspect-target
   ```

   The inspector reads `DATABASE_URL_UNPOOLED` from `.env.neon` (or an explicit `DATABASE_INSPECTION_URL`), validates the Singapore direct endpoint and channel-binding option, verifies the encrypted client TLS socket/certificate, and runs inside a PostgreSQL `READ ONLY` transaction. It prints no connection URL or credentials. At the D1 preflight on 2026-12-14, it found only `public`, zero user tables/objects and zero large objects. D3 subsequently initialized and populated that target; do not interpret the historical empty result as the current database state.
5. The project link, branch listing, and refreshed `NEON_BRANCH` / `NEON_BRANCH_ID` match establish the expected target context. The SQL endpoint itself does not expose a branch label.
6. If any unexpected schema, object, or data is reported, stop. Do not migrate, create roles, or import data; ask the owner how to proceed.

The inspector's `targetLooksEmpty` result is a structural check. It treats any non-default schema or user relation/routine/type or large object as not empty, even if a table might contain zero rows. This conservative behavior avoids treating an existing database as safe to initialize. The production migration command repeats the object check under the migration advisory lock immediately before DDL.

## Step 2 — Database write approval gate

The `neondb_owner` password was rotated, the ignored env file was refreshed with CLI output suppressed, and the read-only inspector authenticated successfully as the owner. No database write was made during D1. The earlier explicit authorization was used for the guarded D3 schema and initial import; that write stage is complete. Do not treat the database as empty now or repeat initial-load commands against populated production.

The required variables are configured in ignored `backend/.env.neon`: direct owner `DATABASE_URL_UNPOOLED` for read-only inspection, direct `DATABASE_MIGRATION_URL` for `schema_migrator`, direct `ETL_DATABASE_URL` for `etl_loader`, and pooled `DATABASE_URL` for `app_runtime`. All four authenticated successfully over verified TLS with channel binding. The production backend's `DATABASE_URL` must remain the restricted pooled runtime role, never `neondb_owner`.

The production migration and initial import were completed through the guarded commands below; they are documented for reproducibility and controlled future use, not as instructions to rerun the initial load against populated production. From `backend/`, the migration command is `node scripts/run-production-migration.mjs --authorize-production-migration`; it reads only `DATABASE_MIGRATION_URL`, repeats the empty-target check under a migration lock, and requires the flag. The Python ETL does not load dotenv files; its wrapper is `node scripts/run-production-etl.mjs --target=production --authorize-production-import`, passes only `ETL_DATABASE_URL` to the child, and requires the production target/authorization flags. A retry must follow the ETL fingerprint/idempotency checks; never use the Node truncate-and-replace importer.

The production migrator verified that the expected three roles remained restricted before DDL. It granted `app_runtime` SELECT on the nine source tables, `import_runs`, `order_facts`, and `analytics_orders`; `etl_loader` received SELECT on those plus `schema_migrations`, INSERT only on the nine source tables and `import_runs`, USAGE only on the required sequences, and MAINTAIN only on `analytics_orders`. Postconditions and independent checks confirmed those grants and denied writes, truncation, schema creation, and sequence access to runtime. Follow [the Stage B role grant design](../phase-4-stage-b-free-tier-readiness.md#administrative-etl-and-runtime-database-roles) and [the ETL guide](../etl-pipeline.md). Do not use the Node truncate-and-replace importer.

Verified migration: `0001_initial_schema`, checksum `d06577ecfada8aaa35bd022bb3cea37e89827df916a2b184ba4496a9c8f1f1c9`. Verified import audit ID: `1`; source fingerprint: `e0de2ead63666a9c8d1f2bf387e68af7dd43ab33cd0fab7e3bc0c96e803da649`. Counts, metrics, permissions, and API smoke results are in the [Stage D3 report](../phase-4-stage-d3-import-report.md). Do not rerun a production load unless the guarded target/fingerprint checks explicitly permit it and the operator intends the action. Stop if any migration checksum, target identity, row count, metric, or storage result differs. Do not upgrade or weaken validation.

## Step 3 — Render API

`render.yaml` specifies:

- Root directory `backend`.
- Node runtime, Node 24.
- Singapore region and Free plan.
- Build command `npm ci && npm run build`.
- Start command `npm start`.
- Lightweight liveness path `/api/health/live`.
- Configurable API rate limit default of 120 requests per client per 60 seconds.
- `TRUST_PROXY_HOPS=2` for the Render/Cloudflare ingress chain; verify the observed client-IP chain and spoof resistance after service access is available.

Set `NODE_ENV=production`, `DATABASE_URL` to the restricted runtime-role Neon **pooled Singapore** URL, and `FRONTEND_URL` to the exact Vercel origin. Startup validation enforces the `ap-southeast-1` Neon pooler host, TLS, and channel binding. Never use an owner URL as the runtime URL. Render Free permits one instance; the current in-memory limiter is per instance. Service/account state was not inspected from this environment. If a service must be created, obtain the required authorization and use the dashboard settings above.

The deployment uses a direct Neon connection only for inspection, migration, ETL, and backups. The API runtime uses the pooler and TLS. `/api/health` performs a safe database readiness query; Render probes `/api/health/live` so periodic probes do not continually wake Neon compute.

## Step 4 — Vercel frontend

The checked-in `frontend/vercel.json` sets the Vite `dist` output, production build command, and SPA fallback. Configure the project root as `frontend` and set `VITE_API_BASE_URL` to the deployed Render HTTPS origin ending in `/api`. This variable is public and must contain no credentials. The existing production build validator fails if the URL is missing/local and scans emitted assets for local hosts and PostgreSQL URLs.

Vercel project/account state was not inspectable from this environment, and no deployment occurred. If a project must be created, obtain the required authorization and configure it in the Vercel dashboard. Do not publish a URL until browser routes, API calls, filters, charts, and CORS are verified with the real production dataset.

## Step 5 — Verification, backup, and public launch

The 25 SQL analysis catalog, selected SQL analyses, dashboard API contracts, key metrics, runtime-role allow/deny checks, local production-mode liveness/readiness, and a local API smoke check against Neon passed. The all-25 analyses still need execution against the deployed service, as do live CORS/rate-limit/log/cold-start checks and the browser test. Record a deployment commit only after confirming the repository, branch, and target; this workspace currently has no Git metadata.

Create a direct-endpoint logical export with `pg_dump` using a protected service/password file, store it encrypted outside the repository and machine, and record the source fingerprint and archive checksum. Test restore only into a separate disposable database using `pg_restore --no-owner --no-privileges`; never restore over the source. Neon Free's restore history/manual snapshot is not the independent backup.

Add only verified live URLs and production screenshots to the README. Existing dashboard screenshots are local data-backed captures and are labeled that way. Current database and API evidence is in the [Stage D3 report](../phase-4-stage-d3-import-report.md); overall deployment readiness and outstanding repository/provider gates are in [the Phase 4 report](../phase-4-final-deployment-report.md). Historical portfolio status is in [the Phase 5 report](../phase-5-portfolio-launch-report.md).

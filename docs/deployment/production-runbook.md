# Production deployment runbook

This runbook describes the approved zero-cost target and current operational state. On 2026-12-14, the read-only preflight verified Neon project lively-firefly-15100031, production branch br-spring-dream-bik9bf4j, Singapore, database neondb, PostgreSQL 18.7, and an empty application target. Stage D3 applied the canonical checksummed schema and imported the validated Olist dataset through guarded wrappers. Stages D4 and D5 executed all 25 SQL files and all 25 backend analysis routes through app_runtime; dashboard/filter APIs passed, and counts/import audit remained unchanged. D5 corrected the three D4 percentage discrepancies and verified their count ratios against Neon. PostgreSQL reported 282.77 MiB database size. No Render or Vercel deployment has been verified. Credentials remain only in ignored backend/.env.neon; active backend/.env remains PGlite-only. Never paste database URLs, passwords, or tokens into chat.

## Approved target

| Component | Target |
|---|---|
| Database | Existing Neon project `lively-firefly-15100031`, `production` branch, Singapore (`ap-southeast-1`) |
| API | Render Free Web Service, Singapore |
| Frontend | Vercel Hobby, personal portfolio use, free `vercel.app` domain |
| Local mode | Persistent PGlite and its FIFO query queue |

The intended public site is a personal portfolio demonstration. Render documents its Free compute as unsuitable for production applications; it can sleep after 15 minutes without inbound traffic and may take about a minute to wake. Keep the service small and describe its availability limits accurately. [Render Free limitations](https://render.com/docs/free)

Vercel Hobby is restricted to personal, non-commercial use. Keep the project within that use and verify current terms before launch. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) Â· [Vercel Terms](https://vercel.com/legal/terms)

## Step 1 â€” Read-only Neon target inspection

The Neon CLI 9.15.3 is installed and its read-only project branch listing works. It currently identifies `production` (`br-spring-dream-bik9bf4j`) as the ready default branch. The workspace is a valid checkout of the verified GitHub repository on `main`; local HEAD and live `origin/main` match `00de26988b55df3e7bd5e79cdcab5d5ee531ce65`. Render and Vercel provider settings have not been verified. The active `backend/.env` has no database URL. Ignored `backend/.env.neon` is not auto-loaded by the application; it contains the direct owner inspection URL, direct migration and ETL URLs, and restricted pooled runtime URL.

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

## Step 2 â€” Database write approval gate

The `neondb_owner` password was rotated, the ignored env file was refreshed with CLI output suppressed, and the read-only inspector authenticated successfully as the owner. No database write was made during D1. The earlier explicit authorization was used for the guarded D3 schema and initial import; that write stage is complete. Do not treat the database as empty now or repeat initial-load commands against populated production.

The required variables are configured in ignored `backend/.env.neon`: direct owner `DATABASE_URL_UNPOOLED` for read-only inspection, direct `DATABASE_MIGRATION_URL` for `schema_migrator`, direct `ETL_DATABASE_URL` for `etl_loader`, and pooled `DATABASE_URL` for `app_runtime`. All four authenticated successfully over verified TLS with channel binding. The production backend's `DATABASE_URL` must remain the restricted pooled runtime role, never `neondb_owner`.

The production migration and initial import were completed through the guarded commands below; they are documented for reproducibility and controlled future use, not as instructions to rerun the initial load against populated production. From `backend/`, the migration command is `node scripts/run-production-migration.mjs --authorize-production-migration`; it reads only `DATABASE_MIGRATION_URL`, repeats the empty-target check under a migration lock, and requires the flag. The Python ETL does not load dotenv files; its wrapper is `node scripts/run-production-etl.mjs --target=production --authorize-production-import`, passes only `ETL_DATABASE_URL` to the child, and requires the production target/authorization flags. A retry must follow the ETL fingerprint/idempotency checks; never use the Node truncate-and-replace importer.

The production migrator verified that the expected three roles remained restricted before DDL. It granted `app_runtime` SELECT on the nine source tables, `import_runs`, `order_facts`, and `analytics_orders`; `etl_loader` received SELECT on those plus `schema_migrations`, INSERT only on the nine source tables and `import_runs`, USAGE only on the required sequences, and MAINTAIN only on `analytics_orders`. Postconditions and independent checks confirmed those grants and denied writes, truncation, schema creation, and sequence access to runtime. Follow [the Stage B role grant design](../phase-4-stage-b-free-tier-readiness.md#administrative-etl-and-runtime-database-roles) and [the ETL guide](../etl-pipeline.md). Do not use the Node truncate-and-replace importer.

Verified migration: `0001_initial_schema`, checksum `d06577ecfada8aaa35bd022bb3cea37e89827df916a2b184ba4496a9c8f1f1c9`. Verified import audit ID: `1`; source fingerprint: `e0de2ead63666a9c8d1f2bf387e68af7dd43ab33cd0fab7e3bc0c96e803da649`. Counts, metrics, permissions, and API smoke results are in the [Stage D3 report](../phase-4-stage-d3-import-report.md). Do not rerun a production load unless the guarded target/fingerprint checks explicitly permit it and the operator intends the action. Stop if any migration checksum, target identity, row count, metric, or storage result differs. Do not upgrade or weaken validation.

## Step 3 â€” Render API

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

## Step 4 â€” Vercel frontend

The checked-in `frontend/vercel.json` sets the Vite `dist` output, production build command, and SPA fallback. Configure the project root as `frontend` and set `VITE_API_BASE_URL` to the deployed Render HTTPS origin ending in `/api`. This variable is public and must contain no credentials. The existing production build validator fails if the URL is missing/local and scans emitted assets for local hosts and PostgreSQL URLs.

Vercel project/account state was not inspectable from this environment, and no deployment occurred. If a project must be created, obtain the required authorization and configure it in the Vercel dashboard. Do not publish a URL until browser routes, API calls, filters, charts, and CORS are verified with the real production dataset.

## Production environment checklist

### Render

- Region: Singapore; plan: Free; root directory: `backend`.
- `NODE_ENV=production`.
- `DATABASE_URL`: required, restricted `app_runtime` Neon pooled URL in Singapore with `sslmode=require` and `channel_binding=require`.
- `FRONTEND_URL`: required, exact Vercel HTTPS origin with no path or query.
- `TRUST_PROXY_HOPS=2` as declared by `render.yaml`; confirm the actual ingress chain after deployment.
- `API_RATE_LIMIT_WINDOW_MS=60000`; `API_RATE_LIMIT_MAX_REQUESTS=120`.
- `NODE_VERSION=24`; Render supplies `PORT` at runtime.
- Build: `npm ci && npm run build`; start: `npm start`; health-check path: `/api/health/live`.
- Do not set the owner `DATABASE_URL_UNPOOLED`, `DATABASE_MIGRATION_URL`, or `ETL_DATABASE_URL` on the runtime service.

`/api/health/live` reports process liveness. `/api/health` performs a database readiness query. Production startup validates the pooled Neon URL, Singapore endpoint, TLS/channel binding, HTTPS frontend origin, and proxy hops.

### Vercel

- Project root: `frontend`; build command: `npm run build:vercel`; output directory: `dist`.
- `VITE_API_BASE_URL`: required public HTTPS Render API URL ending in `/api`; it must not contain credentials or a database URL.
- Keep the checked-in SPA rewrite to `/index.html` for client-side routes.
- Add Preview environment scope only when a matching authorized backend origin is available.

No verified Render API URL currently exists. A local Vercel-specific build cannot run without a real `VITE_API_BASE_URL`; actual Vercel connectivity and CORS remain unverified.

## Step 5 â€” Verification, backup, and public launch

All 25 SQL files and backend analysis routes were executed through app_runtime against Neon. D5 applied `100.0` numeric multiplication before division and rounding in analyses 17, 18, and 20. The verified rates are 93.23% for analysis 17, all 26 state percentages matching the delayed/eligible ratios for analysis 18, and 62.40% delayed / 9.27% on-time for analysis 20. The direct SQL ran in a read-only transaction; all 25 API routes returned matching row counts and output columns. Dashboard APIs and filters were also verified in D4. Production row counts and the import audit remained unchanged. See the [D4 report](../phase-4-stage-d4-analytics-verification.md) for historical findings and the [D5 report](../phase-4-stage-d5-sql-percentage-fixes.md) for corrections and exact results. The reviewed code and documentation release is pushed to GitHub `main`; exact release evidence is in the [Phase 4 report](../phase-4-final-deployment-report.md). Repeat the checks against the deployed service after deployment. Live CORS/rate-limit/log/cold-start checks and browser verification remain.

Stage D6 release diff review, secret-pattern scanning, push to GitHub `main`, and final local tests completed. No independent backup was created: this environment has no `pg_dump` or `pg_restore`, standard PostgreSQL installation, Docker, or configured WSL distribution. The Neon project branch listing exposed only `production`; no disposable restore target is available. Neon currently documents a six-hour instant-restore window on its Free plan, but account-specific recovery settings were not inspected and provider-managed PITR does not replace an independent logical export and restore test. No package was installed, no archive file exists, and no restore was attempted. Never restore over production or the persistent local PGlite database. See [Neon's current FAQ](https://neon.com/faqs).

When a controlled host has PostgreSQL 18 client tools and an authorized disposable PostgreSQL target, use the direct owner connection only through a protected libpq service file and passfile. Keep those files and the encrypted archive outside the repository; do not put a connection URL in the command line or output. Require TLS certificate verification and channel binding. Example, after securely preparing the service/passfile:

```powershell
$backupPath = Join-Path $env:USERPROFILE 'Backups\EcommerceIntelligence\olist-neon-production.dump'
$env:PGSERVICEFILE = '<protected-service-file-path>'
$env:PGPASSFILE = '<protected-passfile-path>'
pg_dump --dbname='service=olist-production-backup' --format=custom --file=$backupPath --no-password
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed.' }
pg_restore --list $backupPath | Out-File "$backupPath.list" -Encoding utf8
if ($LASTEXITCODE -ne 0) { throw 'pg_restore archive listing failed.' }
Get-Item $backupPath | Select-Object Length
Get-FileHash $backupPath -Algorithm SHA256
```

`pg_dump` custom format includes database schema and table data, sequence values, constraints, indexes, and object definitions. It provides a consistent single-database snapshot but does not back up cluster-wide role definitions; keep production role credentials out of the archive workflow. PostgreSQL documents that `pg_dump` does not include materialized-view contents, so after a disposable restore, refresh and analyze `public.analytics_orders`. Use a separate empty PostgreSQL 18 restore destination and run `pg_restore --exit-on-error --no-owner --no-privileges --dbname=service=olist-disposable-restore <archive>` without `--clean` or `--create`. Confirm all nine table counts and established metrics before considering the restore test successful.

PostgreSQL custom archives are inspected/restored using `pg_restore --list` and `pg_restore`; see the official [`pg_dump` documentation](https://www.postgresql.org/docs/18/app-pgdump.html), [`pg_restore` documentation](https://www.postgresql.org/docs/18/app-pgrestore.html), and [SQL dump guide](https://www.postgresql.org/docs/18/backup-dump.html). Archive listing and checksums do not prove recoverability; a restore into a disposable target is still required. See the [Stage D6 report](../phase-4-stage-d6-release-and-backup-readiness.md) for the full release inventory, scan results, blocker, and restore validations.

Add only verified live URLs and production screenshots to the README. Existing dashboard screenshots are local data-backed captures and are labeled that way. Database/import evidence is in the [Stage D3 report](../phase-4-stage-d3-import-report.md); the [Stage D4 report](../phase-4-stage-d4-analytics-verification.md) records initial findings; the [Stage D5 report](../phase-4-stage-d5-sql-percentage-fixes.md) records corrected query results; and the [Stage D6 report](../phase-4-stage-d6-release-and-backup-readiness.md) records release and backup status. Overall deployment readiness and outstanding provider/backup gates are in [the Phase 4 report](../phase-4-final-deployment-report.md). Historical portfolio status is in the [Phase 5 report](../phase-5-portfolio-launch-report.md).

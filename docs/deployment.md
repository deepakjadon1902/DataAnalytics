# Deployment setup

The detailed selected architecture and exact manual steps are in the [Phase 4 deployment architecture](phase-4-deployment-architecture.md), [Stage B free-tier readiness report](phase-4-stage-b-free-tier-readiness.md), and [production runbook](deployment/production-runbook.md). The [final deployment report](phase-4-final-deployment-report.md) records current status. No hosting resource has been provisioned or deployed.

## Local development

Keep `DATABASE_URL` unset to use the existing persistent PGlite database and FIFO query queue. The Vite client calls `/api`, which the development proxy forwards to the Node backend. Local PGlite bootstraps from the shared SQL migration manifest. Do not start a second process against the same PGlite directory.

## Production targets

- **Database:** Neon PostgreSQL Free, Singapore (`ap-southeast-1`) preferred. The production API URL is the restricted runtime-role pooled endpoint, with TLS and channel binding required.
- **Backend:** Render Free Web Service; root `backend`; Node 24; build `npm ci && npm run build`; start `npm start`; Render liveness path `/api/health/live`; `/api/health` performs a safe database-readiness query; set `FRONTEND_URL` to the exact Vercel production origin.
- **Frontend:** Vercel Hobby; Root Directory `frontend`; install `npm ci`; build `npm run build:vercel`; output `dist`; set public `VITE_API_BASE_URL` to the HTTPS Render API URL ending in `/api`.

The API uses a configurable, process-local per-client limiter (default 120 requests per 60 seconds); Render Free currently runs one instance. Render's ingress uses two configured proxy hops for `req.ip`, which must be verified against the live client-IP chain. The Vercel build check requires a valid public HTTPS API URL and scans built assets for local hosts and database URLs. It does not read credentials or use `DATABASE_URL` in the browser.

## Schema and data setup

1. The read-only inspector accepts `DATABASE_INSPECTION_URL` from the process/backend `.env`, or reads `DATABASE_URL_UNPOOLED` from the ignored `backend/.env.neon` file populated by the Neon CLI. Run `npm run db:inspect-target` from `backend/`. It verifies direct Singapore TLS and fails closed for any non-default schema or user object. The Neon CLI already resolved the linked project and `production` branch for this run.
2. Immediately before the first database write, obtain explicit user confirmation. Then create the separate restricted roles and run `npm run db:migrate -- --target=production --authorize-production-migration` with a direct endpoint and `DATABASE_MIGRATION_URL`.
3. Run the Python ETL from `backend/analytics/` after setting `ETL_DATABASE_URL`. Neon requires a direct TLS endpoint, not the pooler. A production import requires `--target production --authorize-production-import`. This allows only a first import into an empty target or a validated no-op for the same input fingerprint; it never enables replacement.
4. Use separate `app_runtime`, `etl_loader`, `schema_migrator`, and `backup_reader` database roles. Compare all expected counts and business metrics before starting the production API.

The local Node `data:import` process retains its existing truncate-and-replace behavior only for PGlite. It refuses managed PostgreSQL. Production data loads use the guarded Python importer.

## Backups

Use a direct-connection `pg_dump` custom-format archive stored encrypted outside the repository and outside the same machine. A restore test must target a separate disposable database. Render Free has no persistent disk, shell access, or one-off job for backups, so independent exports are manual unless a separate approved scheduler/storage service is selected.

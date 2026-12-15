# Phase 4 â€” Deployment architecture and staged plan

**Updated:** 2026-12-14  
**Budget:** â‚¹0/month  
**Stage A:** complete  
**Stage B:** free-tier readiness prepared.  
**Current execution:** Stages D1–D4 are complete with documented percentage discrepancies in analyses 17, 18, and 20. All 25 SQL files and API analysis routes were exercised against Neon through app_runtime; dashboard/filter APIs passed and production counts/import audit remained unchanged. The active backend/.env remains PGlite-only, and the PGlite FIFO query queue is unchanged. Render/Vercel deployment, deployed browser checks, review of the three SQL discrepancies, and backup/restore verification remain.

## Selected architecture

```mermaid
flowchart LR
  subgraph Local[Local development]
    Browser[React + Vite :8081] -->|Vite /api proxy| API[Express + TypeScript :5001]
    API -->|DATABASE_URL unset| FIFO[PGlite + FIFO query queue]
    FIFO --> LocalDB[(Persistent local PGlite files)]
    CSV[Original Olist CSVs] --> Py[Python pandas ETL]
    Py --> LocalDB
  end

  subgraph Hosted[Free-tier hosted target]
    Vercel[Vercel Hobby static SPA] -->|HTTPS; VITE_API_BASE_URL| Render[Render Free Express service]
    Render -->|Neon pooled endpoint; TLS| Neon[(Neon PostgreSQL Free, Singapore preferred)]
    Operator[Controlled operator workstation] -->|direct TLS connection| Neon
    Operator -->|versioned SQL migration| Neon
    Operator -->|initial-only Python import| Neon
  end
```

The production API uses PostgreSQL through `pg.Pool`; local development keeps persistent PGlite and its FIFO query queue. The 25-analysis SQL catalog, dashboards, business metrics, and normalized schema remain the existing application logic. Production startup remains read-only and requires an already loaded dataset and populated `analytics_orders` materialized view.

Neonâ€™s Singapore region is `ap-southeast-1`. Region is fixed when a Neon project is created, so choose it before provisioning and verify that it is selectable on the accountâ€™s Free plan. Render also supports Singapore, and `render.yaml` is pinned to that region and the Free plan; Render and Neon still exchange database traffic over Neonâ€™s public TLS endpoint because they are separate providers. [Neon region reference](https://neon.com/demos/regional-latency) Â· [Render regions](https://render.com/docs/regions) Â· [Neon region FAQ](https://neon.com/faqs)

## Verified repository architecture

- `backend/src/database/client.ts` selects a PostgreSQL pool when `DATABASE_URL` is set; otherwise it uses the existing persistent PGlite directory. The PGlite query queue is retained unchanged.
- `backend/src/database/schema.sql` is the canonical PostgreSQL schema: normalized tables, keys, checks, indexes, `order_facts`, and indexed `analytics_orders` materialized view. The DDL uses standard PostgreSQL types and statements, with no PGlite-only syntax or required extensions.
- `backend/prisma/schema.prisma` is not used by the application and is not a complete representation of the canonical DDL. Do not run Prisma Migrate or use the Prisma model as schema authority.
- `backend/src/database/migrations.ts` treats the canonical schema as migration `0001_initial_schema`, stores checksums in `schema_migrations`, and applies later numbered SQL files in order. PGlite bootstraps through the same migration manifest. The production API does not apply migrations.
- `backend/analytics/pipeline.py` prepares the real Olist CSVs and can perform the controlled initial PostgreSQL load. The loader now expects a pre-migrated schema, hashes its input files, imports in one transaction, verifies expected counts and reference metrics, and refuses to replace non-empty data.
- `backend/src/scripts/inspect-production-target.ts` provides a read-only preflight for the linked Neon project. It requires the direct Singapore TLS endpoint, verifies the encrypted client socket and certificate, checks version/schemas/user objects in a read-only transaction, and marks any custom schema or object as unsafe to initialize. The CLI resolved project `lively-firefly-15100031` and the `production` branch before this inspection.
- `backend/src/app.ts` now applies configurable in-memory API rate limits (default 120 requests per 60 seconds) and exempts health routes. `/api/health` checks database readiness with a safe response; `/api/health/live` checks process liveness only.
- `render.yaml` contains only the Node web service. Its root is `backend`, build is `npm ci && npm run build`, start is `npm start`, and the lightweight health path is `/api/health/live`. It sets the rate-limit defaults and two trusted ingress proxy hops. Verify the observed Render client-IP chain before relying on per-client rate limits. Do not add a Render PostgreSQL resource.
- `frontend/vercel.json` retains the SPA fallback. Configure Vercel Root Directory `frontend`, build `npm run build:vercel`, and output `dist`. That build requires an absolute public HTTPS `VITE_API_BASE_URL` ending in `/api` and scans built assets for localhost or database URLs.

## Free-tier capacity and limits

### Neon Free

Current documented allowance is $0/month, 100 projects, 10 branches per project, 100 CU-hours/project/month, up to 2 CU autoscaling, scale-to-zero after five minutes, 1 GB PostgreSQL storage/project (20 GB account total), 5 GB public network transfer/project/month, six hours of instant-restore history capped at 1 GB of changes, and one manual snapshot. Monitoring history is one day and support is community-based. Hitting CU-hour or public transfer limits suspends compute until the next billing period or upgrade; hitting storage blocks writes that would grow data. [Neon Free plan quotas, updated 2026-12-07](https://github.com/neondatabase/website/blob/main/content/faqs/free-plan-limits-and-quotas.md)

The 6-hour restore window and single manual snapshot are useful recovery features, but they are not an independent export or durable backup policy. The project also has a 5 GB monthly public-transfer ceiling, shared with other Neon public network transfer in that project. Keep the database region close to the API and monitor egress after deployment.

### Render Free Web Service

The Free instance is 0.1 CPU and 512 MB RAM, has a workspace-wide 750 instance-hours/month allowance, and spins down after 15 minutes without inbound traffic. A cold start takes about a minute. Its filesystem is ephemeral; free services have no persistent disks, SSH/shell, one-off jobs, or multiple instances. Render can restart them, and it may suspend a free service for unusually high public outbound traffic, including traffic to an external database. This makes Render Free suitable for a personal/demo deployment, not a dependable always-on production service. [Render free-service limitations](https://render.com/docs/free) Â· [Render compute plans](https://render.com/docs/compute-plans)

### Vercel Hobby

Hobby is free for personal, non-commercial use. Published included amounts include 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 million CDN requests, 4 active CPU-hours, 360 GB-hours provisioned memory, and 100 deployments/day; most exceeded usage limits pause until reset. This application is a static Vite build and does not need Vercel Functions. If the dashboard is used commercially, Hobby is outside its stated use policy, so â‚¹0/month cannot be assumed to remain a valid hosting option. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) Â· [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines) Â· [Vercel limits](https://vercel.com/docs/limits)

## Database roles and permissions

Create distinct SQL roles and inspect membership before use. Neon Console/API-created roles can inherit the powerful `neon_superuser` role; use SQL-created limited roles or the CLIâ€™s least-privilege `--access` mode and verify `pg_roles`/membership before storing credentials. Never use a Neon administrator credential as `DATABASE_URL`. [Neon role management](https://neon.com/docs/manage/roles)

| Role | Minimum permissions for this code | Exclude |
|---|---|---|
| `schema_migrator` | `CONNECT`; `USAGE, CREATE` on `public`; owns schema objects it creates; create/write the migration ledger. Used only through direct TLS endpoint for `npm run db:migrate`. | Application use; superuser; `CREATEDB`; routine API role. |
| `etl_loader` | `CONNECT`; `USAGE` on `public`; `SELECT, INSERT` on nine source tables and `import_runs`; `SELECT` on `order_facts`, `analytics_orders`, and `schema_migrations`; `USAGE` on `reviews_row_id_seq`, `geolocation_row_id_seq`, and `import_runs_id_seq`; PostgreSQL 17+ `MAINTAIN` only on `analytics_orders` to refresh after import. | DDL, schema ownership, `TRUNCATE`, `UPDATE`, `DELETE`, extra inserts, superuser, API use. |
| `app_runtime` | `CONNECT`; `USAGE` on `public`; `SELECT` on nine source tables, `import_runs`, `order_facts`, and `analytics_orders`. | Writes, sequence permissions, `MAINTAIN`, DDL, ownership, `CREATEDB`, `CREATEROLE`, superuser. |
| `backup_reader` | `CONNECT`; `USAGE` on `public`; `SELECT` on all current tables/views/materialized views and the migration ledger; `SELECT` on generated sequences for direct `pg_dump`. | Writes, `MAINTAIN`, DDL, ownership, `CREATEDB`, `CREATEROLE`, superuser. |

All three roles are SQL-created logins with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`; none is a member of `neon_superuser` or another role. Connection limits are 2 for migration, 3 for ETL, and 10 for runtime. The migration URL is direct and short-lived; the Python bulk loader uses its direct ETL URL; the API runtime uses its restricted pooled URL. `CREATE` on `public` is revoked from `PUBLIC`, `etl_loader`, and `app_runtime`; only `schema_migrator` among the application roles has it. The Neon database owner retains its provider ownership privileges and is not used by the API. The production migration verifies role setup before DDL and applies the exact table, sequence, and PostgreSQL 18 `MAINTAIN` grants after the canonical schema exists. It then verifies runtime read-only access and ETL's limited import/refresh rights. Newly introduced objects require an explicit update to the reviewed grant allowlist.

## Connection, initialization, and import

- Runtime `DATABASE_URL` must be a Singapore Neon pooled hostname and include TLS and SCRAM channel-binding parameters (`sslmode=require&channel_binding=require`). Backend startup validation enforces the provider, `ap-southeast-1` region, pooler, TLS, and channel-binding settings; the pool is capped at five connections with finite connect/idle timeouts. The Node PostgreSQL driver receives explicit certificate-verified TLS options and enables channel binding. The connection options are normalized without logging the original URL.
- Neonâ€™s pooler uses PgBouncer transaction mode. The applicationâ€™s queries are stateless and do not rely on session `SET`, `LISTEN`, SQL `PREPARE`, or session advisory locks, so they fit that mode. Migrations, ETL, and backups must use the direct endpoint, not the pooler. [Neon connection strings and TLS](https://neon.com/docs/connect/connect-from-any-app) Â· [Neon transaction pooling](https://neon.com/docs/connect/connection-pooling)
- Apply the versioned SQL migration first with the restricted migration login. Neon migrations require `DATABASE_MIGRATION_URL`, direct endpoint, TLS, channel binding, and explicit target flags. A production target additionally requires `--authorize-production-migration`. No production migration has been run.
- Set `ETL_DATABASE_URL` only in a secured operator environment and run `backend/analytics/pipeline.py` with `--target production --authorize-production-import` for the initial production import. The production authorization flag does not enable replacement. The loader no longer executes DDL or `TRUNCATE`; it requires the migration ledger, hashes the source files, and permits only an empty database or a fully reconciled matching fingerprint. It keeps a single transaction so interruptions roll back without partial duplicate tables.
- The replace-based Node data importer is limited to local PGlite and rejects managed PostgreSQL. Do not change the Phase 3.3 SQL or business metric definitions to force reconciliation.

## Render and Vercel setup

Render manual settings: root `backend`; Node 24; region Singapore; plan Free; build `npm ci && npm run build`; start `npm start`; set `FRONTEND_URL` to the exact production Vercel origin and `DATABASE_URL` to the restricted runtime-role Neon Singapore pooler URL. `render.yaml` pins Singapore and the Free plan, both selected at service creation. Render probes `/api/health/live`; operators can call `/api/health` for safe database readiness. The configurable default API limit is 120 requests per client per 60 seconds. The limiter is process-local and matches Render Free's single instance. Free-service requests may have cold starts, and outbound Neon queries may count toward Render's public traffic threshold.

Vercel manual settings: Root Directory `frontend`; install `npm ci`; build `npm run build:vercel`; output `dist`; set `VITE_API_BASE_URL` separately in Production and Preview. The variable is public, never a secret. Production build fails if it is missing or is not a public HTTPS `/api` URL, and the built asset scan rejects local hosts and database URLs. Keep CORS exact to the production Vercel origin; use a separately configured preview origin if preview testing is required. No live URL has been verified, so none is listed in the README.

## Backups and recovery

Do not rely on Neon Free's short restore history or one manual snapshot as the sole backup. On an operator workstation, schedule or manually perform a `pg_dump` custom-format export via the direct TLS endpoint using a protected PostgreSQL service file/password file, without placing credentials in shell history, command arguments, Git, or logs. Store the archive encrypted outside the repository and outside the same machine. Keep a separate copy and record date, source fingerprint, and archive checksum. The application dataset is read-only; a monthly manual export is the free-tier minimum, with a more frequent cadence preferred if data changes.

For recovery, provision a **separate empty disposable database** only after approval; restore the full archive with `pg_restore --no-owner --no-privileges` and without `--clean` or `--create` (do not apply migrations first because the full archive includes schema and migration history). Recreate restricted roles/grants, verify the archived migration checksums match the application release, then run `npm run db:verify` plus the Python/database reconciliation. Do not test restore into the source database. Render Free has no one-off job or persistent disk suitable for a scheduled backup job, so independent exports remain an operator task unless a separately approved external storage/automation service is chosen.

## Environment variable reference

| Environment | Variable | Purpose |
|---|---|---|
| Local backend | `NODE_ENV`, `PORT`, `FRONTEND_URL` | Local mode, port, Vite origin. |
| Local backend | `DATABASE_URL` | Leave unset for existing PGlite; set only for an intentionally used local PostgreSQL endpoint. |
| Local operator | `DATABASE_INSPECTION_URL` or `DATABASE_URL_UNPOOLED` in `backend/.env.neon` | Direct Singapore Neon URL for the read-only target inspector; `.env.neon` is ignored and is not loaded by the app. |
| Local backend | `LOCAL_DATABASE_PATH` | Optional PGlite directory override; keep it distinct from protected stores and backups. |
| Local/Render backend | `API_RATE_LIMIT_WINDOW_MS`, `API_RATE_LIMIT_MAX_REQUESTS` | API rate-limit window and per-client request ceiling; defaults are 60,000 ms and 120 requests. |
| Render production API | `TRUST_PROXY_HOPS` | Proxy hops used for client IPs; `render.yaml` sets `2`, to verify against the actual ingress chain. Local default is `0`. |
| Local frontend | `VITE_API_BASE_URL` | `/api`, served through Vite's local proxy. |
| Render production API | `NODE_ENV`, `PORT`, `FRONTEND_URL`, `DATABASE_URL` | Render runtime settings; database URL is a secret restricted runtime pooler URL. |
| Vercel | `VITE_API_BASE_URL` | Public build-time API URL ending in `/api`; configure Preview and Production separately. |
| Migration operator | `DATABASE_MIGRATION_URL` | Secret direct Neon URL for schema migrations only. |
| ETL operator | `ETL_DATABASE_URL`, `ETL_TARGET` | Secret direct Neon URL and explicit local/staging/production target. Production additionally requires the explicit authorization flag. |
| Backup operator | `PGSERVICEFILE`, `PGSERVICE`, or protected password-file configuration | Secure direct-endpoint connection for `pg_dump` and restore. Never commit the file. |

No actual values are stored in documentation or repository config. The ignored `backend/.env.neon` was read privately by the guarded migration/import and verification tools; its connection values are excluded from output and reports. The active `backend/.env` was not changed, preserving local PGlite.

## Remaining stages and gates

| Stage | Required work | Gate |
|---|---|---|
| A â€” architecture audit | Repository and Phase 3.3 audit; target architecture selected. | Complete. |
| B â€” free-tier preparation | Size/schema audit, migration runner, guarded ETL, connection/env checks, backup plan, and this report. | Prepared; no account or resource touched. |
| C â€” production database preflight | Complete 2026-12-14: authenticated as `neondb_owner` to `neondb`, TLS verified, PostgreSQL 18.7, only `public`, zero user objects/tables/large objects, target empty. Refreshed CLI context matches project and `production` branch. User authorized schema and initial import. Separate disposable PostgreSQL rehearsal was skipped as directed. | D1 complete. This is not a standard PostgreSQL rehearsal. |
| D1 â€” Neon inspection | Complete 2026-12-14; target empty and owner connection authenticated. | Complete. |
| D2 — database roles and connections | Three restricted roles and direct migration/ETL plus pooled runtime connections verified. | Complete; D3 relation-level grants subsequently passed. |
| D3 — schema and data | Complete 2026-12-14: canonical checksummed migration, scoped grants, full Olist import, exact row counts, analytics reconciliation, 282.77 MiB PostgreSQL size, and runtime API smoke. | Complete; see the Stage D3 report. The disposable PostgreSQL rehearsal was skipped as directed. |
| E â€” backend | Configure/deploy the existing Render Free service after DB validation; test readiness, CORS, rate limit, TLS, logs, and cold start. | The user's deployment request covers an existing service; verify repository/branch. Get specific authorization before creating a missing service. |
| F â€” frontend | Configure/deploy the existing Vercel Hobby project; verify routes/assets/API before promotion. | The user's deployment request covers an existing project; verify repository/branch. Get specific authorization before creating a missing project. |
| G — validation and operations | Verify deployed API/browser behavior, review the three percentage discrepancies in a separate SQL correction, complete backup/restore-to-disposable, and verify monitoring. | Do not mark Phase 4 complete until live deployments and operational checks pass. |

Current preflight instructions are in [the production runbook](deployment/production-runbook.md); actual state and local test evidence are in [the final deployment report](phase-4-final-deployment-report.md).

## Phase 3.3 reference metrics retained

Delivered revenue **BRL 13,221,498.11**; total orders **99,441**; delivered orders **96,478**; eligible deliveries **96,470**; on-time deliveries **89,936**; delayed deliveries **6,534**; on-time rate **93.23%**. The eight delivered orders missing required timestamps remain outside the on-time denominator; the 166 carrier-before-purchase timestamp anomalies remain documented. These figures are validation targets, not values to overwrite in the source.

## Platform references

- [Neon Free plan quotas](https://github.com/neondatabase/website/blob/main/content/faqs/free-plan-limits-and-quotas.md)
- [Neon connection and TLS](https://neon.com/docs/connect/connect-from-any-app)
- [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)
- [Neon role management](https://neon.com/docs/manage/roles)
- [Render free-service limits](https://render.com/docs/free)
- [Render compute plans](https://render.com/docs/compute-plans)
- [Render web services](https://render.com/docs/web-services)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Vercel general limits](https://vercel.com/docs/limits)

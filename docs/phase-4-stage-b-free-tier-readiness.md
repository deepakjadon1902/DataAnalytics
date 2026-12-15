# Phase 4 — Stage B free-tier readiness report

**Audit date:** 2026-12-10  
**Budget:** ₹0/month  
**Architecture:** Neon PostgreSQL Free + Render Free Web Service + Vercel Hobby  
**Status:** Preparation complete; no cloud resources, accounts, credentials, production database, migration, import, or deployment were accessed or created.

## Executive readiness verdict

**The complete dataset fits the Neon 1 GB free storage allowance based on measured local PostgreSQL files.** The observed database directory containing the application tables and indexes is 282.73 MiB. A conservative physical proxy using the larger measured PGlite directory plus 25% headroom is about 591.81 MiB, leaving about 361.9 MiB against a decimal 1 GB limit. No table, source file, index, validation, or business metric needs to be dropped or weakened.

**The deployment is not ready to call production-ready.** The schema migration and import workflow is prepared and tested through the repository’s PGlite/backend test path, but this machine has no native PostgreSQL server, `psql`, `initdb`, or Docker. The required migration rehearsal on a fresh disposable standard PostgreSQL database therefore remains open. Neon/Render/Vercel resources, roles, production schema/data, independent backups, and end-to-end deployed behavior are also not configured or verified. Render explicitly describes Free services as unsuitable for production applications; the selected zero-cost stack is appropriate only for a personal/demo deployment with accepted cold-start, availability, and quota limits. [Render Free limitations](https://render.com/docs/free)

**Capacity verdict: PASS with a measurement gate.** The estimate has headroom, but Stage D must compare Neon’s own storage metric after the complete import before the database is accepted. If the Neon project reports unexpectedly high usage, stop before deployment and investigate; do not remove data or indexes to fit.

## Updated architecture

```mermaid
flowchart LR
  subgraph Local[Local development]
    UI[React + Vite] -->|/api proxy| API[Express + TypeScript]
    API -->|DATABASE_URL unset| PGL[PGlite with FIFO query queue]
    PGL --> LocalDB[(Persistent local PGlite)]
    CSV[Original Olist CSVs] --> ETL[Python pandas ETL]
    ETL --> LocalDB
  end

  subgraph Hosted[Proposed free-tier hosting]
    Vercel[Vercel Hobby static SPA] -->|HTTPS API| Render[Render Free API]
    Render -->|TLS, pooled runtime connection| Neon[(Neon PostgreSQL Free, Singapore preferred)]
    Operator[Protected operator workstation] -->|direct TLS migration / ETL / backup connection| Neon
  end
```

The application keeps the React/Vite frontend, Express/TypeScript backend, existing analytics SQL, four dashboards, 25 SQL analyses, and validated metric definitions. `DATABASE_URL` selects `pg.Pool` in hosted production; leaving it unset preserves PGlite for local development. The PGlite adapter’s serialized FIFO query queue remains intact. No concurrent PGlite reads were added.

Neon’s Singapore region is AWS `ap-southeast-1`; Render also lists Singapore. Region selection is a provisioning-time decision for both providers. `render.yaml` now pins the API to Render Singapore and the Free plan. Neon and Render still use a public TLS database endpoint because this is a cross-provider setup. [Neon regional availability](https://neon.com/demos/regional-latency) · [Render regions](https://render.com/docs/regions) · [Neon region FAQ](https://neon.com/faqs)

## Dataset size measurements

Measurements used file-system metadata only. CSV contents and the existing PGlite database were not opened. The original source data and local database/backups were not changed or deleted.

| Source file | Bytes |
|---|---:|
| Customers | 9,033,957 |
| Geolocation | 61,273,883 |
| Orders | 17,654,914 |
| Order items | 15,438,671 |
| Payments | 5,777,138 |
| Reviews | 14,451,670 |
| Products | 2,379,446 |
| Sellers | 174,703 |
| Product-category translation | 2,613 |
| **All nine CSV files** | **126,186,995 bytes (120.34 MiB)** |

| Existing local PGlite filesystem measure | Bytes | MiB |
|---|---:|---:|
| Current `base/5` database directory, containing the application’s tables/index files | 296,468,603 | 282.73 |
| Full PGlite store, latest metadata sample | 446,193,843 | 425.52 |
| Full PGlite store, earlier metadata sample | 496,476,339 | 473.45 |

The full PGlite directory includes WAL and PostgreSQL system files, so it overstates the application’s relation-and-index storage. Its measured variation also shows why the full directory is an upper proxy rather than a stable Neon billing prediction.

## Estimated PostgreSQL storage and Neon assessment

| Estimate | Calculation | Expected size |
|---|---|---:|
| Table and index proxy | Existing application database directory `base/5` | 282.73 MiB |
| Relation/index planning estimate | 282.73 MiB plus 25% growth and provider-layout allowance | 353.41 MiB |
| Conservative physical upper proxy | Larger full PGlite store sample 473.45 MiB plus 25% allowance | 591.81 MiB |
| Neon free capacity | 1 GB/project, approximately 953.7 MiB when interpreted as 1,000,000,000 bytes | 953.7 MiB |
| Headroom at conservative upper proxy | 953.7 MiB minus 591.81 MiB | **361.9 MiB** |

This estimate includes the existing analytical materialized view and the local database’s indexes to the extent they are represented in `base/5`. PGlite and Neon can differ in page layout, PostgreSQL version, compression, index fill, WAL handling, and storage metering, so only Neon’s post-import project metric can establish the actual number. The Olist dataset and its required tables fit within the limit with practical room on this evidence; storage is not a reason to drop data or weaken validation.

## Current free-tier limits and operational limitations

### Neon PostgreSQL Free

Current published limits are 100 projects, 10 branches/project, 100 CU-hours/project/month, autoscaling up to 2 CU, scale-to-zero after five minutes, 1 GB PostgreSQL storage/project (20 GB across the account), and 5 GB public network transfer/project/month. The plan includes six hours of instant-restore history capped at 1 GB of changes, one manual snapshot, and one day of monitoring history. Exhausting compute hours or network transfer suspends compute until the monthly reset or upgrade. Crossing the storage limit blocks writes that grow the database. [Neon quota table, updated 2026-12-07](https://github.com/neondatabase/website/blob/main/content/faqs/free-plan-limits-and-quotas.md)

These are hard service limits, not a production SLA. The short restore history and single manual snapshot do not replace an independently stored logical export. The account-wide 20 GB storage cap also applies if other Neon projects are used.

### Render Free Web Service

The Free web instance has 0.1 CPU and 512 MB RAM, with 750 workspace instance-hours/month. It spins down after 15 minutes without inbound requests and takes about one minute to start again. Its filesystem is ephemeral, Render can restart it, and Free web services have no persistent disk, shell/SSH access, one-off jobs, or more than one instance. Render may suspend a free service for unusually high public outbound traffic, including access to an external database. Exact workspace bandwidth/build balances require the Render account and were not inspected. [Render free-service rules](https://render.com/docs/free) · [Render Free compute](https://render.com/docs/compute-plans)

This creates two operational concerns for this application: the first dashboard load after idle may wait for Render startup, and sustained dashboard queries/export traffic to Neon can trigger Render’s service-initiated traffic threshold. The Render service’s `/api/health` is process-only. Startup does connect to and validate the database before listening; later health requests do not query Neon, which avoids intentionally keeping Neon’s five-minute scale-to-zero window active. A separate controlled database readiness check is still needed during deployment verification.

The API currently has Helmet, exact configured CORS, Zod query validation, and a 100 KB JSON body limit. It has **no request rate limiter**. Before opening the unauthenticated API to broader traffic, Stage E should select and verify a dashboard-appropriate per-IP limit and monitor Neon egress, Render outbound traffic, and database connections. No limiter was added in this database-preparation stage.

### Vercel Hobby

Hobby includes 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 million CDN requests, four active CPU-hours, 360 GB-hours provisioned memory, and 100 deployments/day; usage overruns generally pause features until reset. Hobby is limited to personal/non-commercial use. This project must remain a personal portfolio/demo to fit that policy and ₹0 budget. Vercel’s current terms also state that it may use Hobby-plan content to train AI/ML models, so review them before uploading code that must remain confidential. [Vercel Hobby quotas](https://vercel.com/docs/plans/hobby) · [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines) · [Vercel Terms](https://vercel.com/legal/terms)

The frontend is static and does not need Vercel Functions. The current static build output is below Vercel’s 100 GB monthly transfer allowance by many orders of magnitude; actual visitor/API payload volumes are unknown because no production traffic exists.

## Compute and network usage estimate

| Resource | Allowance | Workload estimate and limitation |
|---|---:|---|
| Neon compute | 100 CU-hours/project/month | Equals 400 hours at 0.25 CU, 200 hours at 0.5 CU, 100 hours at 1 CU, or 50 hours at 2 CU. A 30-minute/day usage scenario at 0.25 CU is 3.75 CU-hours/month, before startup/import/backup work. Actual query compute was not benchmarked on Neon. |
| Neon network transfer | 5 GB/project/month | Aggregate dashboard responses are expected to be much smaller than full table exports, but payloads were not measured against a production API. A 250 KB average response would allow roughly 20,000 such responses; a 1 MB response would allow roughly 5,000. These are sizing scenarios, not measured averages. |
| Full logical backup | Not separately included | A single full `pg_dump` can transfer several hundred MiB in the same order as the measured database; count it against Neon’s 5 GB transfer. The actual archive/query transfer must be measured during the first backup. Repeated daily dumps could consume the allowance quickly. |
| Render compute | 0.1 CPU / 512 MB; 750 workspace hours | One continuously awake service can consume 720–744 hours in a 30/31-day month, leaving little workspace allowance for any other free service. Idle spin-down reduces instance-hours but adds cold starts. |
| Render outbound bandwidth | Workspace free allowance | Includes public outbound network usage; the exact balance was unavailable without account access. Render names external database requests as a possible suspension trigger, so this risk cannot be forecast from a local build. |
| Vercel CDN | 100 GB Fast Data Transfer | Static assets are approximately 1 MB uncompressed in this build. API traffic goes to Render, not through Vercel’s static origin. Actual visitor counts remain unknown. |

The pool allows up to five application connections for the single Render instance. The Neon runtime URL must use its `-pooler` hostname. Neon’s PgBouncer accepts many client connections, but that is not equivalent to the compute’s active-query capacity. The query code does not rely on session `SET`, `LISTEN/NOTIFY`, SQL `PREPARE`, or session advisory locks, so it is compatible with transaction pooling. The full import, migration, and backup workflows use a direct URL instead. [Neon pooling behavior](https://neon.com/docs/connect/connection-pooling)

## Schema compatibility and migration process

### Compatibility audit

`backend/src/database/schema.sql` was inspected. It uses standard PostgreSQL `CREATE TABLE`, `ALTER TABLE`, PK/FK/check constraints, `TEXT`, `INTEGER`, `NUMERIC`, `TIMESTAMP`, `TIMESTAMPTZ`, `BIGSERIAL`, ordinary indexes, `CREATE OR REPLACE VIEW`, and `CREATE MATERIALIZED VIEW ... WITH NO DATA`. There is no required extension, SQLite/PRAGMA syntax, or PGlite-only function. The DDL is suitable for current Neon PostgreSQL.

The materialized view is intentionally created empty and becomes queryable only after the ETL refresh. `CREATE TABLE/INDEX IF NOT EXISTS` makes the baseline safe to initialize an empty or already-correct schema, but it does not update an existing view definition. `schema.sql` must not be edited after the baseline is applied; future schema changes must be new numbered SQL migrations. A native Neon/PostgreSQL execution has not yet been performed.

### Reproducible migration path

- Added `backend/src/database/migrations.ts`. It treats the canonical `schema.sql` as migration `0001_initial_schema`, loads later files matching `NNNN_description.sql`, hashes each file, and stores applied IDs/checksums in `schema_migrations`.
- Local PGlite initialization now applies the same migration manifest in order. Existing data is not truncated or replaced by this bootstrap. The FIFO PGlite application query queue remains unchanged.
- Non-production managed PostgreSQL startup uses the same manifest; production startup applies no DDL.
- Added `npm run db:migrate` for a one-shot SQL migrator. It requires the separate `DATABASE_MIGRATION_URL`; remote targets require an explicit `--target=staging` or `--target=production`, and Neon uses the direct non-pooler URL with TLS/channel binding. Production additionally requires `--authorize-production-migration` before any connection is made.
- Prisma is not used for migrations. No Prisma migration directory, duplicate DDL source, or competing schema manager was added.

**Native disposable PostgreSQL migration rehearsal: NOT RUN.** This environment has no `psql`, `postgres`, `initdb`, or Docker executable, and no cloud/database account was accessed. The backend test suite exercises the PGlite bootstrap and migration manifest, but that is not accepted as the required standard-PostgreSQL rehearsal. Stage C must run the migration on a fresh disposable PostgreSQL 17+ database, inspect columns/constraints/indexes/views/materialized-view definition, then record the result before any production migration.

### Migration rollback procedure

Each numbered SQL file is applied in its own PostgreSQL transaction with its checksum ledger insert. If a migration fails, the SQL changes and ledger row roll back together; correct the not-yet-applied migration before retrying the disposable rehearsal. Do not edit a migration after it has been applied anywhere: the checksum runner will stop on a changed file. The runner does not execute down migrations. For a successful schema migration that needs reversal, add a reviewed forward fix or restore the last full backup into a **new** disposable/standby database, verify data/schema/metrics, then use an approved connection cutover. Do not run `DROP`, `TRUNCATE`, or destructive “down” SQL against the source production database. Keep migrations transaction-compatible; do not use `CREATE INDEX CONCURRENTLY` or other statements that cannot run inside the transaction wrapper.

## ETL safety and restart-safe import

The Python loader now separates schema setup from data loading:

- It requires an existing `schema_migrations` baseline and never executes `schema.sql`.
- It reads `ETL_DATABASE_URL`; it no longer defaults to the backend runtime `DATABASE_URL` or accepts a connection URL on the command line.
- Any non-loopback URL requires explicit `--target=staging` or `--target=production`. A production target must be a Neon endpoint and also requires `--authorize-production-import`. Remote ETL URLs require TLS and channel binding; pooled Neon URLs are rejected.
- It does not run `TRUNCATE`. An empty, migrated database can receive its first load. A different or unrecorded non-empty dataset fails closed. If an import with the same source fingerprint already committed, the loader verifies counts, key/FK enforcement, indexes, materialized-view population, revenue, orders, delivery metrics, missing timestamps, and anomalies, then returns without changing rows.
- The import holds a transaction-scoped advisory lock and copies all tables in one transaction. Failed loads roll back. If the client loses the success response after commit, a retry detects the stored fingerprint and performs a verified no-op. This is fail-atomic restart safety, not partial per-table resume.
- Fingerprints include SHA-256 digests of all nine raw CSVs and an ETL format version. Increment that format version when transformation semantics change so old imports do not falsely match.
- Decimal input fields remain source decimal text through cleaning and `COPY` into PostgreSQL `NUMERIC`, avoiding a binary floating-point round-trip. The established Python metric calculations and business logic are preserved.
- The replace-based Node importer now rejects managed PostgreSQL and remains available only on local PGlite. Production re-import therefore has no truncate path.

The loader verifies the expected final counts (including 73 categories after product-category fallback) and reference figures: revenue BRL 13,221,498.11; 99,441 orders; 96,478 delivered orders; 96,470 eligible deliveries; 89,936 on-time; 6,534 delayed; 93.23% on-time; eight missing required delivery timestamps outside the denominator; and 166 carrier-before-purchase anomalies. PostgreSQL 17+ is required for the restricted loader’s `MAINTAIN` grant on the materialized view. No production data import was run.

## Administrative, ETL, and runtime database roles

Use distinct roles. Neon Console/API-created roles may be members of the powerful `neon_superuser` role; use SQL-created limited roles for these credentials and verify role membership before use. Do not put any role password into SQL history, application source, a report, terminal output, or chat. [Neon role documentation](https://neon.com/docs/manage/roles)

All four login roles should be `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`. Create SQL roles without embedding passwords, then set each generated credential through the provider’s secure role/password flow. Confirm none is a member of `neon_superuser` before use. Example role statements without passwords:

```sql
CREATE ROLE schema_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE etl_loader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE backup_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
```

Before granting role-specific access, explicitly remove inherited schema creation
from `PUBLIC` and from non-migrator roles. This ensures an `app_runtime` login
cannot create objects through the default `PUBLIC` role even if provider
defaults differ:

```sql
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM etl_loader, app_runtime, backup_reader;
```

| Role | Exact required permissions | Permissions excluded |
|---|---|---|
| `schema_migrator` | `CONNECT` on the selected database; `USAGE, CREATE` on `public`; owns objects created by the versioned migration runner and its `schema_migrations` ledger. | `SUPERUSER`, `CREATEDB`, `CREATEROLE`, Neon administrator membership, API runtime use. |
| `etl_loader` | `CONNECT`; `USAGE` on `public`; `SELECT, INSERT` on `customers`, `product_categories`, `products`, `sellers`, `orders`, `order_items`, `payments`, `reviews`, `geolocation`, and `import_runs`; `SELECT` on `order_facts` and `analytics_orders`; `USAGE` on `reviews_row_id_seq`, `geolocation_row_id_seq`, `import_runs_id_seq`; PostgreSQL 17+ `MAINTAIN` on `analytics_orders`. It also needs `SELECT` on `schema_migrations` for the initial-version check. | DDL, schema ownership, `TRUNCATE`, `UPDATE`, `DELETE`, `SUPERUSER`, API use. |
| `app_runtime` | `CONNECT`; `USAGE` on `public`; `SELECT` on the nine source tables, `import_runs`, `order_facts`, and `analytics_orders`. These match the current API read paths. | `INSERT`, `UPDATE`, `DELETE`, sequence use, `MAINTAIN`, DDL, ownership, `CREATEDB`, `CREATEROLE`, `SUPERUSER`. |
| `backup_reader` | `CONNECT`; `USAGE` on `public`; `SELECT` on all source tables, `import_runs`, `order_facts`, `analytics_orders`, `schema_migrations`, and the three sequences. Used only for direct-endpoint `pg_dump`. | Writes, `MAINTAIN`, DDL, ownership, `CREATEDB`, `CREATEROLE`, `SUPERUSER`. |

Grant outline after creating roles and migrating the schema:

```sql
GRANT CONNECT ON DATABASE app_database TO schema_migrator, etl_loader, app_runtime, backup_reader;
GRANT USAGE, CREATE ON SCHEMA public TO schema_migrator;
GRANT USAGE ON SCHEMA public TO etl_loader, app_runtime, backup_reader;

GRANT SELECT ON customers, product_categories, products, sellers, orders,
  order_items, payments, reviews, geolocation, import_runs, order_facts,
  analytics_orders, schema_migrations TO etl_loader;
GRANT INSERT ON customers, product_categories, products, sellers, orders,
  order_items, payments, reviews, geolocation, import_runs TO etl_loader;
GRANT USAGE ON SEQUENCE reviews_row_id_seq, geolocation_row_id_seq,
  import_runs_id_seq TO etl_loader;
GRANT MAINTAIN ON TABLE analytics_orders TO etl_loader;

GRANT SELECT ON customers, product_categories, products, sellers, orders,
  order_items, payments, reviews, geolocation, import_runs, order_facts,
  analytics_orders TO app_runtime;
GRANT SELECT ON customers, product_categories, products, sellers, orders,
  order_items, payments, reviews, geolocation, import_runs, order_facts,
  analytics_orders, schema_migrations TO backup_reader;
GRANT SELECT ON SEQUENCE reviews_row_id_seq, geolocation_row_id_seq,
  import_runs_id_seq TO backup_reader;
```

`app_database` is a placeholder, not a provisioned database name or credential. Apply grants and verify them on a disposable database first. The migration role must own the schema objects or otherwise hold the specific DDL grants needed by subsequent migrations. Add explicit grants for new objects in each later migration; no broad default privileges are required by the present application.

## TLS and Neon connection configuration

- **Render `DATABASE_URL`:** Neon pooler hostname containing `-pooler`, with Neon’s `sslmode=require&channel_binding=require` options. Production environment validation rejects a non-Neon host, direct runtime host, missing `sslmode`, or missing `channel_binding`. The backend normalizes the URL in memory and passes explicit `ssl.rejectUnauthorized=true` plus `enableChannelBinding=true` to `pg`, caps the pool at five, uses a 10-second connection timeout and 30-second idle timeout, and never logs the connection URL. The driver uses SCRAM channel binding if Neon offers it; no live handshake was performed.
- **`DATABASE_MIGRATION_URL`:** Neon direct endpoint, TLS and channel binding required, used only by the one-shot migration command. Migrations use a session advisory lock, so they must not use the transaction pooler.
- **`ETL_DATABASE_URL`:** Neon direct endpoint with TLS and channel binding. The loader uses a single transactional connection and requires PostgreSQL 17+ for materialized-view maintenance permission.
- **Backup connection:** direct TLS endpoint using a protected libpq service/password file or secure operator credential store. Do not pass a credential-bearing URL as a command-line argument.

Neon’s documented connection string includes `sslmode=require&channel_binding=require`; `pg-connection-string` parses the TLS mode but does not map `channel_binding` to the Node driver. The backend validates the documented URL options, then removes SSL/channel-binding parser parameters from an in-memory copy and passes explicit certificate-verified TLS and `enableChannelBinding` settings to `pg`. The Node driver attempts SCRAM channel binding when the server offers it; availability of SCRAM-SHA-256-PLUS has not been live-tested. Python psycopg/libpq receives the original supported query parameters. A dummy-URL parser check passed; no live Neon connection was attempted. [Neon connection string and TLS docs](https://neon.com/docs/connect/connect-from-any-app)

## Render and Vercel deployment requirements

### Render backend

- Root `backend`; Node 24; Singapore region; Free plan; `npm ci && npm run build`; `npm start`; bind Render’s assigned `PORT`; current `app.listen(PORT)` binds to all interfaces by default.
- `NODE_ENV=production`, exact public HTTPS `FRONTEND_URL`, and restricted Neon runtime `DATABASE_URL` are required.
- Startup must happen only after schema and data checks. The production API skips DDL; its readiness check rejects an empty orders table or unpopulated materialized view.
- Use one Free instance; its pool cap is five. Monitor cold start, memory, API errors, Neon connections/compute/egress, and Render outbound traffic.
- `/api/health` is process-only. Add a separate database readiness check or verify `db:verify` during deployment; avoid a frequent health endpoint that wakes Neon every minute.
- There is no API rate limiter yet. Configure and validate one before broad anonymous traffic.

### Vercel frontend

- Root Directory `frontend`; install `npm ci`; build `npm run build:vercel`; output `dist`; preserve existing SPA rewrite.
- Configure `VITE_API_BASE_URL` in Vercel Production and Preview. It must be a public absolute HTTPS URL ending in `/api`; it contains no credential.
- Render CORS must match the exact deployed Vercel origin. Keep preview origin separate.
- The build runs `tsc -b`, Vite production bundling, and `frontend/scripts/verify-production-build.mjs`. The check rejects missing/invalid API configuration and scans deployable JS/CSS/HTML/JSON/source-map assets for localhost, loopback, and PostgreSQL URLs. React Router’s non-browser fallback literal is normalized to the reserved `example.invalid` host in production output; browser navigation still uses the actual `window.location`.
- No Vercel account, project, environment variable, domain, or deployment was touched. No verified live URL exists to add to the README.

## Independent backup, export, and restore plan

Neon Free’s six-hour restore history and one snapshot are not the independent backup. Render Free has no persistent disk, one-off jobs, or shell access for scheduled backups. Until a separate approved scheduler/storage service exists, backups require a manual operator workstation procedure.

1. Install a PostgreSQL client compatible with the selected Neon major version. Configure a protected `PGSERVICEFILE` and `PGPASSFILE` (or equivalent credential manager) for the restricted `backup_reader` role, containing the direct endpoint and TLS/channel-binding settings. Keep those files outside the repository and restrict local filesystem access. Do not place the password in shell history or a URL argument.
2. Export the full database as a custom-format archive to a protected path outside the repository, then encrypt the archive and copy it to a second independent storage device/location. Example command shape, with placeholders only:

   ```powershell
   $env:PGSERVICEFILE = '<protected-connection-service-file>'
   $env:PGPASSFILE = '<protected-password-file>'
   pg_dump --dbname='service=olist_backup' --format=custom --no-owner --no-privileges --file='<encrypted-backup-staging-path>'
   ```

   Record timestamp, source fingerprint, file size, and SHA-256 checksum separately. Monitor Neon egress because every full dump reads the database over the network.
3. For a restore rehearsal, provision a **separate disposable** PostgreSQL database after approval. Restore the complete archive into an empty target; do not pre-run schema migrations because the full archive includes its own schema and migration ledger. Use `pg_restore --dbname='service=restore_disposable' --no-owner --no-privileges --exit-on-error '<archive>'`. Never use `--clean` or `--create` on a live database.
4. Recreate roles/grants from the reviewed permission list, then check row counts, PK/FK constraints, indexes, materialized-view population, revenue and delivery metrics. Run the Python pipeline in validation/no-op mode only if its stored fingerprint and counts are expected. Keep the source Neon database untouched.

The procedure is documented but no dump or restore was performed. Backup cadence and retention are manual until an external scheduler and storage target are selected. A monthly full dump is an initial no-cost baseline; data-change frequency and the 5 GB egress quota may require a safer cadence or paid storage/network allowance.

## Verification evidence and commands

| Check | Result |
|---|---|
| Source CSV metadata inventory | 126,186,995 bytes total; 120.34 MiB. |
| Existing local PGlite metadata inventory | Database directory 282.73 MiB; full store samples 425.52–473.45 MiB. Existing PGlite data was not opened by the audit. |
| Canonical SQL syntax/schema inspection | Standard PostgreSQL-compatible DDL; no Neon-specific extension required. |
| Neon connection parser | Dummy Neon-style URL parsed pooler hostname and TLS mode; application code explicitly maps channel binding. No credentials used and no network connection made. |
| Backend TypeScript check | `npm.cmd run typecheck` — passed. |
| Backend tests | `npm.cmd test` — 25/25 passed, using test-only temporary PGlite storage. |
| Backend production build | `npm.cmd run build` — passed; schema and SQL migration resources copied to `dist`. |
| Python ETL tests | `backend/analytics/.venv/Scripts/python.exe -m pytest` — 10/10 passed. |
| Frontend TypeScript check | `npm.cmd run typecheck` — passed. |
| Vercel production build | `VITE_API_BASE_URL=https://api.example.test/api npm.cmd run build:vercel` — passed; generated deployable assets contain no localhost, loopback, or database URLs. The URL was a dummy build value, not a live backend. |
| Native PostgreSQL migration rehearsal | Not run; no local PostgreSQL server/client or Docker available. Required before Stage C production migration. |
| Production migration/import/deploy | Not run by instruction. |

The Vercel build produced a successful static output. Vite emitted upstream Rollup annotation warnings from Zod package comments; the production build completed and its asset scan passed.

## Exact manual actions remaining

1. Confirm the project will be personal/non-commercial for Vercel Hobby; otherwise the approved ₹0 budget does not match Vercel’s Hobby use terms.
2. On an explicitly approved account, check Neon Free project/branch/storage limits and create a PostgreSQL 17+ project in Singapore (`ap-southeast-1`) if available. Do not create a paid resource.
3. Create and verify `schema_migrator`, `etl_loader`, and `app_runtime`; confirm the application role is not a member of `neon_superuser`. Store each password only in provider/operator secret storage.
4. Make a fresh disposable standard PostgreSQL 17 instance available and rehearse `npm run db:migrate`; inspect the resulting schema and indexes. This is currently blocked by missing local PostgreSQL tooling.
5. Review and apply role grants to the disposable database; prove the runtime can read all current API objects and cannot write or perform DDL.
6. After explicit production migration authorization, apply the schema migration; after separate explicit data-load authorization, run the initial-only ETL with direct `ETL_DATABASE_URL` and verify all actual Neon table counts/storage/reconciliation figures.
7. Configure the Render Free service and Vercel Hobby project only after database validation. Choose regions, exact environment settings, CORS origin, and deployment branch. Do not use credentials pasted in chat or source files.
8. Add a dashboard-friendly rate limit, validate backend DB readiness/error behavior, and verify cold starts and account usage.
9. Export an encrypted database archive and test restore into a separate disposable database; set an operator backup cadence and retention plan.
10. Complete production validation: four dashboards, all filters, all 25 SQL analyses, CSV export, API CORS/rate limits, business metric reconciliation, backups, and direct production/browser checks. Update README with live URLs only after independent verification.

## Final Stage B disposition

| Area | Verdict |
|---|---|
| 1 GB Neon storage capacity | **Pass by measured local PostgreSQL/PGlite proxy; verify Neon’s actual post-import meter.** |
| Canonical schema compatibility | **Pass by syntax inspection; native fresh-PostgreSQL rehearsal remains an explicit blocker.** |
| Local PGlite and FIFO behavior | **Preserved; temporary PGlite backend tests pass.** |
| ETL production safety | **Prepared; initial-only, explicit-target, explicit-authorization, transactional and fingerprint-idempotent.** |
| Database role plan | **Defined with least-privilege grants; provider roles not created or verified.** |
| TLS/connection setup | **Prepared and startup-validated; no live provider connection tested.** |
| Render/Vercel build preparation | **Passed local build checks; services not deployed.** |
| Independent backups | **Procedure documented; no backup or restore executed.** |
| Production readiness | **Not complete. Stage C–G and the native disposable PostgreSQL rehearsal remain.** |

## Current provider references

- [Neon Free-plan quotas](https://github.com/neondatabase/website/blob/main/content/faqs/free-plan-limits-and-quotas.md)
- [Neon connection strings and TLS](https://neon.com/docs/connect/connect-from-any-app)
- [Neon transaction pooling](https://neon.com/docs/connect/connection-pooling)
- [Neon role privileges](https://neon.com/docs/manage/roles)
- [Render Free service limits](https://render.com/docs/free)
- [Render compute plans](https://render.com/docs/compute-plans)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Vercel Hobby Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
- [Vercel Terms of Service](https://vercel.com/legal/terms)

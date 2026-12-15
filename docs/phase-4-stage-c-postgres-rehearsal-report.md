# Phase 4 — Stage C PostgreSQL rehearsal report

**Audit date:** 2026-12-10  
**Target:** Disposable standard PostgreSQL; no production services  
**Status:** **BLOCKED — rehearsal not run; production readiness not established**

## 1. PostgreSQL environment and version

The initial tooling inventory found no `psql`, `postgres`, `pg_ctl`, `initdb`, `pg_dump`, `pg_restore`, `pg_isready`, Docker, or Podman executable on PATH. No PostgreSQL installation was found in the usual Windows installation directories, no PostgreSQL or container process/service was found, TCP 5432 had no listener, and no usable WSL distribution was available. There is therefore no safe standard PostgreSQL instance in this environment.

Stage C requires a real disposable PostgreSQL server and explicitly says to stop if none is available. PGlite was not used as a substitute. No PostgreSQL was installed, no account or cloud resource was created, and no production URL or credential was accessed. No migration or ETL load was attempted. The existing local PGlite data, Olist source CSVs, and backups were not changed.

## 2. Migration and schema review

Static review of `backend/src/database/schema.sql` found standard PostgreSQL DDL: tables, primary/foreign/check constraints, ordinary indexes, `TEXT`, `INTEGER`, `NUMERIC(14,2)`, `TIMESTAMP`, `TIMESTAMPTZ`, `BIGSERIAL`, `JSONB`, a regular view, and a materialized view. No PGlite-only function or required extension was found. This supports a compatibility assessment, but it is **not proof of execution on PostgreSQL**.

The repository's migration authority is `backend/src/database/migrations.ts`, not Prisma. It treats the canonical schema as `0001_initial_schema`, calculates SHA-256 checksums, records them in `schema_migrations`, and applies later numbered SQL migrations transactionally. There are currently zero numbered SQL migration files. The static SHA-256 of the canonical `schema.sql` at audit time is:

```text
D06577ECFADA8AAA35BD022BB3CEA37E89827DF916A2B184BA4496A9C8F1F1C9
```

This is the file digest only; no PostgreSQL migration ledger was available to compare against it. Re-run behavior, checksum enforcement against a database, catalog contents, view population, transaction rollback on DDL failure, and migration failure recovery were **not executed**. The migration runner uses a session advisory lock and per-migration transactions. Baseline table/index DDL includes `IF NOT EXISTS`; the materialized view's definition is not upgraded by `IF NOT EXISTS`, so the checksum-based immutable migration rule remains important.

`backend/prisma/schema.prisma` exists, but Prisma is not a backend dependency or migration command and is documented as descriptive. It does not encode every canonical constraint, index, or derived view. Do not use `prisma migrate` or `prisma db push` as an alternate schema manager.

## 3. Dataset import and record counts

Static ETL review confirms the Python loader separates schema setup from loading, reads only `ETL_DATABASE_URL`, requires explicit remote target selection and an additional production authorization flag, rejects the Neon pooler for bulk import, and has no destructive SQL (`TRUNCATE`, `DROP`, or `DELETE`) in `backend/analytics/pipeline.py`. It requires the schema migration ledger, checks that source tables are empty before first load, fingerprints all source inputs, takes a transaction-scoped advisory lock, copies data in one transaction, refreshes the materialized view, validates, then records the import. A matching committed fingerprint is verified and treated as a no-op on retry. Decimal text is retained until PostgreSQL `NUMERIC` receives it.

These safeguards were inspected but not exercised against PostgreSQL. No target counts, keys, foreign keys, duplicates, import audit rows, precision, timestamps, indexes, or restart behavior could be measured. Expected counts remain the Stage B/source baseline:

| Table | Expected records | Standard PostgreSQL actual | Result |
|---|---:|---:|---|
| Customers | 99,441 | Not measured | Blocked |
| Orders | 99,441 | Not measured | Blocked |
| Order items | 112,650 | Not measured | Blocked |
| Products | 32,951 | Not measured | Blocked |
| Sellers | 3,095 | Not measured | Blocked |
| Payments | 103,886 | Not measured | Blocked |
| Reviews | 99,224 | Not measured | Blocked |
| Geolocation | 1,000,163 | Not measured | Blocked |
| Product categories | 73 | Not measured | Blocked |

The loader requires PostgreSQL 17 or later for the proposed restricted ETL role's `MAINTAIN` permission on `analytics_orders`. No dataset was imported in this stage.

## 4. Analytics verification

Static inspection of `backend/src/services/sql-catalog.ts` found exactly 25 catalog analyses. They were not executed against standard PostgreSQL. No dashboard API contract was exercised against standard PostgreSQL, and no production results exist to reconcile.

The established reference figures remain validation checks, not values changed to force a match:

| Metric | Reference | PostgreSQL rehearsal result |
|---|---:|---|
| Delivered revenue | BRL 13,221,498.11 | Not measured |
| Total orders | 99,441 | Not measured |
| Delivered orders | 96,478 | Not measured |
| Eligible deliveries | 96,470 | Not measured |
| On-time deliveries | 89,936 | Not measured |
| Delayed deliveries | 6,534 | Not measured |
| On-time rate | 93.23% | Not measured |

The eight delivered orders missing required timestamps remain excluded from the on-time denominator, and the 166 carrier-before-purchase timestamp anomalies remain documented. Neither condition was independently rechecked in PostgreSQL during Stage C.

## 5. Database role permissions

Stage B documents separate, non-superuser roles and least-privilege grants. The proposed boundaries are:

- **`schema_migrator`:** `CONNECT`, `USAGE` and `CREATE` on `public`; owns objects created by the migration runner. No superuser, database creation, or role creation.
- **`etl_loader`:** `CONNECT`, `USAGE` on `public`; `SELECT`/`INSERT` on source tables and `import_runs`; `SELECT` on `schema_migrations`, `order_facts`, and `analytics_orders`; `USAGE` on the three generated-ID sequences; PostgreSQL 17+ `MAINTAIN` on `analytics_orders`. No truncate, update, delete, DDL, or ownership.
- **`app_runtime`:** `CONNECT`, `USAGE` on `public`, and `SELECT` on the nine source tables, `import_runs`, `order_facts`, and `analytics_orders`. No writes, sequence use, `MAINTAIN`, DDL, or ownership.
- **`backup_reader`:** read access to source tables, audit/derived objects, migration ledger, and required sequences for logical exports. No writes or DDL.

These are documented proposals, not created or tested roles. Allowed and prohibited operations were not attempted because there is no PostgreSQL instance. Actual provider role membership and inherited privileges also remain to be checked when a disposable or approved project is available.

## 6. TLS and connection configuration

Static code review found production environment validation requires a Neon pooled hostname, a PostgreSQL URL, an accepted TLS mode, and `channel_binding=require`. The production `pg.Pool` is capped at five connections, has a 10-second connection timeout and a 30-second idle timeout, enables channel binding, and sets certificate verification with `rejectUnauthorized: true`. URL SSL parameters are normalized before constructing the pool so they cannot weaken the explicit TLS configuration. The normal runtime uses the Neon pooler; migrations and ETL require a direct endpoint.

This is configuration evidence only. No TLS handshake, certificate verification, channel binding, Neon URL compatibility, pooler behavior, or connection-limit behavior was tested against a PostgreSQL server.

## 7. Backend safety and readiness review

The Express setup statically includes Helmet, a configured-origin CORS allowlist, a 100 KB JSON-body limit, query validation in route/service layers, generic client error responses, and error logs that omit SQL and raw database messages. Production startup runs database and imported-data checks before listening. Graceful shutdown closes the HTTP server and database pool.

Two requested gates remain open in the current code:

- **Rate limiting:** no rate-limiting middleware is configured in `backend/src/app.ts`.
- **Database readiness:** `/api/health` reports process health only. Startup checks the database and dataset, but there is no separate ongoing database readiness endpoint; a later database outage could leave the process health endpoint green.

Neither gate was modified or runtime-tested in this stage. The PGlite query adapter still serializes calls through its FIFO queue in `backend/src/database/client.ts`; this stage made no changes to it.

## 8. Render and Vercel requirements

Stage B's deployment configuration remains the reference: Render Free in Singapore, Node backend rooted at `backend`, build via `npm ci && npm run build`, start via `npm start`, and production variables including `FRONTEND_URL` and the restricted runtime-role Neon pooler URL. Render Free cold starts and limited compute remain operational constraints. Production frontend configuration uses Vercel's `frontend` root and the public build-time `VITE_API_BASE_URL` HTTPS API URL. No Render/Vercel account, deployment, build, live API, CORS exchange, or asset load was checked during Stage C.

## 9. Regression test results

No Stage C test suite was run. The missing standard PostgreSQL environment triggered the task's stop condition before migrations, ETL, role tests, analytics queries, or database-backed regression tests. Accordingly, Stage C has no regression pass claim.

Prior-stage test results are historical evidence only and do not substitute for Stage C: the Phase 3.3 request reported backend 25/25, frontend 5/5, Playwright 9/9, Python analytics 7/7, TypeScript checks, and production builds passing. Stage B also recorded its then-current Python ETL suite as 10/10. None proves compatibility or behavior on standard PostgreSQL.

## 10. Known limitations and remaining actions

1. Make a disposable standard PostgreSQL 17+ instance available (local server or isolated container/CI service) without pointing it at existing data. Provide `psql`, `pg_dump`, and `pg_restore` if export/restore verification is included.
2. Create a new empty disposable database and run the existing `npm run db:migrate` path using a local-only URL. Verify ledger/checksum results, schema objects, constraints, indexes, views, and a deliberately failing migration in a disposable database.
3. Run the guarded ETL against that same disposable database, reconcile every count and metric, exercise a same-fingerprint retry, and verify that a different or nonempty dataset is rejected without changes.
4. Run all 25 catalog queries and four dashboard API contracts against that PostgreSQL database; test the proposed role permissions with allowed and denied operations.
5. Add and test dashboard-appropriate rate limits and a separate safe readiness check before production deployment. Preserve `/api/health` as non-sensitive.
6. Run the requested regression suite and verify local PGlite remains functional after any subsequent code changes.
7. Perform and restore a logical backup only into a separate disposable target. No backup or restore was performed in Stage C.

No production operation, account setup, credential handling, or cloud deployment is required to resolve the immediate blocker. Do not run a production migration or data load until the fresh standard-PostgreSQL rehearsal and role checks pass.

## 11. Explicit Stage C verdict

**BLOCKED — Stage C is incomplete and not production-ready.** The repository's migration and ETL paths appear designed for standard PostgreSQL based on static review, but no real PostgreSQL instance was available, so schema migration, full import, exact record counts, analytics, role restrictions, TLS, database readiness, and standard-PostgreSQL regression results remain unverified. The missing rate limiter and ongoing readiness endpoint are additional open deployment gates. Do not mark Stage C complete or proceed to Stage D deployment on the evidence in this report.

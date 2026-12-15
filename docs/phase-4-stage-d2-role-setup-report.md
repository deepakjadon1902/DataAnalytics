# Phase 4 Stage D2 — Neon role and connection setup

**Date:** 2026-12-14  
**Verdict:** **STAGE D2 COMPLETE**  
**Target:** Neon project `lively-firefly-15100031`, branch `production`, database `neondb`, Singapore, PostgreSQL 18.7

## Scope and safety

Stage D1 had confirmed the target empty. Stage D2 used the refreshed direct owner connection only for role provisioning and verification. It created three restricted roles, updated the ignored `backend/.env.neon`, and verified each connection. It did **not** create application tables, apply a migration, import data, change Neon project or compute settings, deploy services, or modify local PGlite data. The target was confirmed to still have no application relations at the end.

The direct SQL connection authenticated to `neondb` as `neondb_owner` with TLS certificate verification and channel binding. The Neon CLI branch context remained `production`. `neondb_owner` is a provider-admin account and was not assigned as the API runtime account.

## Roles and permission plan

All three were SQL-created with `LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT`, `NOREPLICATION`, and `NOBYPASSRLS`. No role is a member of `neon_superuser` or another role. Each has explicit `CONNECT` on `neondb` and `USAGE` on `public`. `CREATE` on `public` was revoked from `PUBLIC`; only `schema_migrator` has `CREATE` there. None has database `CREATE` or role-creation privileges.

| Role | Configured connection | Limit | Current privileges | Object permissions after canonical schema migration |
|---|---|---:|---|---|
| `schema_migrator` | `DATABASE_MIGRATION_URL`, direct | 2 | `CONNECT`; `USAGE, CREATE` on `public` | Owns objects it creates through the checksummed migrator, including the migration ledger. No database creation, role creation, superuser, or Neon admin membership. |
| `etl_loader` | `ETL_DATABASE_URL`, direct | 3 | `CONNECT`; `USAGE` on `public`; no schema `CREATE` | `SELECT` on nine source tables, `import_runs`, `order_facts`, `analytics_orders`, and `schema_migrations`; `INSERT` only on nine source tables and `import_runs`; `USAGE` on the three generated sequences; `MAINTAIN` only on `analytics_orders`. No DDL, `UPDATE`, `DELETE`, or `TRUNCATE`. |
| `app_runtime` | `DATABASE_URL`, pooled | 10 | `CONNECT`; `USAGE` on `public`; no schema `CREATE` | `SELECT` on nine source tables, `import_runs`, `order_facts`, and `analytics_orders`; no writes, sequence access, or materialized-view maintenance. |

The latter object-level rights cannot yet be present or tested because this stage intentionally leaves the database without relations. The production migrator now checks role attributes and schema grants before any production DDL. After migrations, it grants the exact allowlists above and queries PostgreSQL privileges to fail if runtime can write/maintain data or ETL can update, delete, truncate, insert outside its allowlist, or access unapproved sequences. New relation names require an explicit allowlist change.

The owner role itself is privileged by Neon and is a member of `neon_superuser`; it remains limited to administrative inspection and role provisioning. This provider fact does not apply to the three new SQL-created application roles.

## Connection validation

All four variables are present in ignored `backend/.env.neon`; values are intentionally omitted. Each URL matched the intended database and Singapore endpoint, required `sslmode=require` and `channel_binding=require`, and authenticated successfully with a certificate-verified TLS connection.

| Variable | Expected role | Endpoint | Authentication | TLS / channel binding |
|---|---|---|---|---|
| `DATABASE_URL_UNPOOLED` | `neondb_owner` | Direct | Passed | Passed |
| `DATABASE_MIGRATION_URL` | `schema_migrator` | Direct | Passed | Passed |
| `ETL_DATABASE_URL` | `etl_loader` | Direct | Passed | Passed |
| `DATABASE_URL` | `app_runtime` | Pooled | Passed | Passed |

The backend production environment parser accepted the pooled `app_runtime` URL. `backend/.env` remains without `DATABASE_URL`, so local mode continues to select PGlite. Root `.gitignore` patterns `.env.*` and `.neon` cover `.env.neon`; the checkout has no `.git` metadata, so tracked status could not be checked. No environment values were printed or written to documentation.

## Permission verification

Authenticated role checks confirmed all three logins can connect and use `public`; among the three application roles, only the migrator can create objects there. The database owner retains its provider ownership privileges and is not used as the runtime login. All three application roles are non-superuser, cannot create databases or roles, do not inherit privileges, have no role memberships, and are not members of `neon_superuser`. Database-level negative checks passed for `CREATE DATABASE`; schema-level negative checks passed for runtime and ETL `CREATE`.

The actual database is empty, so relation-level `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `MAINTAIN`, and sequence ACL checks for future application tables could not be executed without violating the no-schema-change boundary. These checks are encoded in the post-migration grant verifier and must pass during the later production migration, before data import or backend deployment. Stage D2 authenticated the migrator preflight helper against Neon in read-only mode; it passed.

## Code and environment changes

- Added `backend/src/database/production-role-grants.ts` for the role preflight, narrowly scoped production grants, and post-migration ACL verification.
- Updated `backend/src/scripts/migrate-database.ts` to refuse production DDL unless the dedicated role model is valid, then apply and verify object grants after migrations.
- Added `backend/scripts/run-production-migration.mjs`, which reads only the migration URL from `.env.neon` and requires the explicit production migration authorization flag.
- Added `backend/scripts/run-production-etl.mjs`, which reads only the ETL URL from `.env.neon`, requires production target and authorization flags, and removes other database URLs from the Python process environment.
- Updated the deployment architecture, production runbook, final report, and this Stage D2 report. No credential values are included.
- Updated ignored `backend/.env.neon`; did not modify `backend/.env`.

## Verification evidence

- Neon authentication/TLS checks: all four configured variables passed.
- Live production role preflight helper: passed read-only.
- Production backend environment validation: passed; runtime role was `app_runtime` on the Singapore pooler with TLS and channel binding required.
- Backend typecheck: passed.
- Backend tests: 32/32 passed.
- Backend production build: passed.
- Wrapper syntax checks: both passed. Calling either wrapper without its explicit authorization flags refused to start; no migration or ETL was run.

## Remaining gates

1. Run the checksummed schema migration and verify the helper's object-level permission checks before importing data. Prior authorization for schema setup and the initial Olist import remains valid.
2. Run the initial-only ETL, reconcile all established counts and metrics, and record actual Neon storage/compute/network use.
3. Only after database validation, proceed with the separately blocked repository and Render/Vercel setup. No live service or URL is verified.

The separate disposable PostgreSQL rehearsal remains skipped as previously directed; no claim is made that this helper or migration has been rehearsed on a standard PostgreSQL database.

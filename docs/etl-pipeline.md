# ETL pipeline

The project has two load paths that share the canonical PostgreSQL schema:

```text
backend/data/raw/*.csv
        |
        v
backend/analytics/pipeline.py ---> backend/data/cleaned/*.csv
        |                                  |
        +--> validation report             +--> initial-only guarded PostgreSQL load

backend/src/services/import.service.ts ---> local PGlite only
```

## Source files and load order

The Python pipeline expects the nine original Olist files in `backend/data/raw/`
and loads parent tables before child tables: customers, product-category
translations, products, sellers, orders, order items, payments, reviews, and
geolocation.

Raw files are read-only inputs. They are never edited or deleted. Cleaned CSVs
are written to `backend/data/cleaned/`, and reports to `backend/data/reports/`;
these are ignored data artifacts.

## Python preparation and validation

From `backend/analytics`:

```powershell
uv sync --group dev
uv run python pipeline.py --api-url http://localhost:5001
uv run pytest
```

The preparation stage reads identifiers and ZIP prefixes as strings, normalizes
column names, parses timestamps and integers, and preserves decimal values as
their original text until PostgreSQL `NUMERIC` receives them. It reports
missing values, duplicates, invalid dates and numbers, primary-key uniqueness,
foreign-key relationships, timestamp ordering, and exact `Decimal` revenue.
No records are silently removed. The on-time denominator includes only
delivered orders with both actual and estimated timestamps; calendar dates are
compared for on-time status. Missing timestamp rows and carrier-before-purchase
anomalies are retained and reported.

Every input file is hashed with SHA-256. The dataset fingerprint also includes
an ETL format version. Increment that version when transformation semantics
change.

## Schema and migrations

The canonical DDL is `backend/src/database/schema.sql`. The versioned migration
runner treats it as `0001_initial_schema`, stores checksums in
`schema_migrations`, and applies later `NNNN_description.sql` files in order.
PGlite initialization uses the same migration manifest. The production API
does not apply schema changes, and Prisma is not a migration authority.

From `backend/`, configure a protected `DATABASE_MIGRATION_URL` for a direct
PostgreSQL endpoint, then run:

```powershell
npm.cmd run db:migrate
```

Remote URLs require an explicit `--target=staging` or `--target=production`.
Production additionally requires `--authorize-production-migration`. Neon
migrations use the direct TLS endpoint, not the transaction pooler. Rehearse
the migration on a fresh disposable PostgreSQL database when a safe instance is
available. For this deployment, the user explicitly chose to skip the separate
rehearsal and use the existing Neon production branch only after a read-only
empty-target inspection. That shortcut is not evidence that a standard
PostgreSQL rehearsal passed. Run `npm run db:inspect-target` from `backend/`;
it reads a private `DATABASE_INSPECTION_URL` or the direct URL in ignored
`backend/.env.neon`. Stop if the project/branch is wrong or any user
schema/object is found. Obtain explicit user confirmation immediately before
the first database write, including role creation, schema migration, or data
import.

## PostgreSQL loading

The Python loader reads only `ETL_DATABASE_URL`; it does not use the backend
runtime credential, execute DDL, or truncate data. Configure the URL in a
protected operator environment, not on the command line. A local loopback
PostgreSQL target defaults to `local`. Remote URLs require an explicit staging
or production target. A production load requires both explicit flags:

```powershell
uv run python pipeline.py --target production --authorize-production-import
```

The production authorization allows only an initial import into a migrated,
empty database. It does not enable replacement. The loader hashes the inputs,
bulk-copies all tables in one transaction, refreshes `analytics_orders`, checks
expected counts and established metrics, and inserts the fingerprint into
`import_runs`. A failed transaction rolls back. A retry after a successful
commit validates that fingerprint and returns without changing rows. A
different or unrecorded non-empty target fails closed.

For Neon, use the direct endpoint with TLS and channel binding, not the pooled
runtime endpoint. The restricted ETL role needs table `SELECT`/`INSERT`, the
three generated-sequence `USAGE` grants, and PostgreSQL 17+ `MAINTAIN` on
`analytics_orders`. Exact grants and production environment names are in the
[Phase 4 Stage B readiness report](phase-4-stage-b-free-tier-readiness.md).

The Node `data:import` process preserves local PGlite development but rejects
managed PostgreSQL. Its local truncate-and-replace behavior cannot be used as a
production import path.

## Data-quality policy

Duplicate observations are counted and retained, nullable timestamps remain
null, and negative delivery durations are reported and excluded only from
duration averages. Reviews remain at source-row grain; the order fact view
selects the latest review for order-level analytics. Missing category
translations fall back to source category names, while products with no
category remain nullable.

The production loader also validates the established figures: BRL
13,221,498.11 delivered revenue, 99,441 orders, 96,478 delivered orders, 96,470
eligible deliveries, 89,936 on-time deliveries, 6,534 delayed deliveries,
93.23% on-time, eight delivered orders excluded because required delivery
timestamps are missing, and 166 carrier-before-purchase anomalies. These values
are checks, never targets to modify source data to force a match.

## Reproducibility and verification

The canonical DDL is `backend/src/database/schema.sql`; the Prisma model is
descriptive only. The generated business analyses are under `backend/sql/`.
Backend tests exercise joins, payment fan-out protection, review selection,
nullable dates, and all 25 SQL analyses. The owner explicitly chose to skip a
separate disposable PostgreSQL rehearsal for this deployment. PGlite tests do
not prove standard-PostgreSQL migration compatibility; before the first
production write, perform the documented read-only Neon connection, version,
and empty-target inspection, then pause for fresh explicit authorization.

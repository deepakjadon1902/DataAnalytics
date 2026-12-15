# Phase 4 Stage D6 — Release preparation and backup/restore readiness

**Date:** 2026-12-15
**Project:** `F:/Data Analytics`
**Repository:** `deepakjadon1902/DataAnalytics`, branch `main`
**Verdict:** **STAGE D6 COMPLETE WITH DOCUMENTED LIMITATIONS**

## Summary

The full release diff, ignore rules, tracked-file state, backup/restore constraints, and deployment configuration were reviewed. The approved release changes were later committed and pushed to the existing `main` branch after a fresh remote check and secret scan. No files were deleted and no deployment occurred. The local pattern scan found no credential-like values.

An independent Neon logical backup could not be created because neither `pg_dump` nor `pg_restore` is installed. No standard PostgreSQL client installation, Docker runtime, or configured WSL distribution is available. No tools were installed. The Neon project has only its production branch, and there is no already-authorized disposable PostgreSQL restore destination. The production database and local PGlite data were not modified. Backup creation and restore testing remain pending.

## A. Release diff review

At the start of the D6 review, the current checkout was `F:/Data Analytics` on `main`, with local `HEAD` and cached `origin/main` at `00de26988b55df3e7bd5e79cdcab5d5ee531ce65`. The first network attempt failed in the sandbox. Later, using the authorized network path, `git ls-remote origin refs/heads/main` succeeded and confirmed that exact baseline. The reviewed release was then staged, committed, and pushed without rewriting history. The final commit and remote verification are recorded under **Final execution update** below.

The complete local diff against `HEAD` was inspected. Current release files are:

| Status | File | Purpose |
|---|---|---|
| Modified | `README.md` | D4/D5 verification status and report links |
| Modified | `backend/sql/delivery/17-on-time-delivery.sql` | Full-precision percentage arithmetic |
| Modified | `backend/sql/delivery/18-delayed-delivery-by-state.sql` | Full-precision percentage arithmetic |
| Modified | `backend/sql/delivery/20-delivery-review-relationship.sql` | Full-precision percentage arithmetic |
| Modified | `backend/src/services/sql-catalog.ts` | Catalog copies of the three corrected analyses |
| Modified | `backend/tests/analytics.test.ts` | Fractional-ratio API regression |
| Modified | `database/queries/delivery/17-on-time-delivery.sql` | Canonical analysis 17 correction |
| Modified | `database/queries/delivery/18-delayed-delivery-by-state.sql` | Canonical analysis 18 correction |
| Modified | `database/queries/delivery/20-delivery-review-relationship.sql` | Canonical analysis 20 correction |
| Modified | `docs/deployment/production-runbook.md` | D4/D5 results and D6 backup/deployment procedure |
| Modified | `docs/phase-4-deployment-architecture.md` | Previously prepared Phase 4 architecture documentation |
| Modified | `docs/phase-4-final-deployment-report.md` | D4/D5 evidence and current Phase 4 status |
| Modified | `docs/portfolio-case-study.md` | Corrected production-data and deployment status |
| Modified | `docs/resume-project-description.md` | Current verified test and production-data evidence |
| Added | `docs/phase-4-stage-d4-analytics-verification.md` | D4 query-level report, retained as historical evidence |
| Added | `docs/phase-4-stage-d5-sql-percentage-fixes.md` | D5 corrected-query verification |
| Added | `docs/phase-4-stage-d6-release-and-backup-readiness.md` | This release review and backup/restore status |

There are no deleted files. The D5 SQL fixes and regression are present in both canonical and generated SQL locations and the backend catalog. D4/D5 historical findings remain intact and are marked as superseded by the later verification. No Stage D1–D5 source data, ETL source, credentials, or local database files are included in the release diff.

### Ignore and secret checks

- `.gitignore` excludes `.env`, `.env.*`, `.neon`, `backend/data/`, `node_modules/`, build output, and test output; only safe `.env.example` templates are explicitly allowed back into Git.
- `backend/.env` and `backend/.env.neon` both pass `git check-ignore` and are not tracked. `backend/data/raw/olist_orders_dataset.csv` also passes `git check-ignore`; the other source CSVs and local PGlite files are under the same ignored `backend/data/` tree.
- `git ls-files` contains no real `.env`, Neon connection file, source CSV, database, dump, or key file. The environment templates are the only tracked `.env*` files.
- No dedicated secret scanner is installed. A local scan over every modified and added release file checked for credential-bearing PostgreSQL URLs, Neon password-token patterns, GitHub tokens, AWS access keys, private-key headers, and long secret assignments. It found zero matches. No ignored environment file was read into the release diff or copied into source control.
- No files were reset, discarded, or overwritten.

## B. Production backup attempt

The target is the existing Neon project `lively-firefly-15100031`, production branch `br-spring-dream-bik9bf4j`, database `neondb` in Singapore. The existing direct connection variable for a later controlled export is `DATABASE_URL_UNPOOLED`; use it only through a protected libpq service/passfile setup. The restricted pooled runtime URL is not the dump connection. No connection values appear in this report.

Tool inventory:

| Tool/target | Result |
|---|---|
| `pg_dump` | Not installed or on `PATH` |
| `pg_restore` | Not installed or on `PATH` |
| Standard PostgreSQL installation | Not found |
| Docker | Not installed or on `PATH` |
| WSL | Executable exists, but no Linux distribution is configured |
| Existing backup file | None created |
| Production data writes | None |

The absence of `pg_dump` prevented export, file-size measurement, archive listing, and checksum creation. The backup was not represented as complete. No global or local PostgreSQL tools were installed.

Neon's current published documentation says the Free plan has a six-hour instant-restore history window. This is provider-managed point-in-time recovery, not an independent logical export archive or a completed restore drill. The Console recovery setting/history was not inspected in this task, so account-specific availability was not verified. See [Neon's current FAQ](https://neon.com/faqs). The six-hour recovery window does not remove the need for an independent export and isolated restore test.

### Prepared safe backup method

When PostgreSQL 18 client tools are available on a controlled backup host:

1. Use the direct Neon endpoint and `DATABASE_URL_UNPOOLED` through a temporary protected libpq service file plus a protected passfile. Do not place the URL/password in command arguments, terminal output, or documentation. Require channel binding and TLS certificate verification (`sslmode=verify-full` with a trusted CA bundle); do not weaken verification to make a connection work.
2. Write the archive to an encrypted backup location outside this repository and its tracked project files. Keep the temporary service/passfile outside the repository and restrict its ACL; remove it after the operation.
3. Create a complete custom-format archive without `--schema-only`, table filters, or exclusion options. A custom archive preserves database schema/data, sequence values, constraints, indexes, and object definitions and is inspected/restored with `pg_restore`. PostgreSQL 18 documentation describes custom format and archive listing in the [`pg_dump` reference](https://www.postgresql.org/docs/18/app-pgdump.html) and [`pg_restore` reference](https://www.postgresql.org/docs/18/app-pgrestore.html).
4. Verify a nonzero plausible file size, run `pg_restore --list` to confirm its table of contents, calculate a SHA-256 checksum, and encrypt/store the archive outside the repository. Listing validates the archive structure; it is not proof of a successful restore.

Example commands once the secure service and passfile have been prepared locally (the names below are service labels, not credentials):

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

The client must be PostgreSQL 18 or newer for the PostgreSQL 18.7 server; PostgreSQL documents that `pg_dump` cannot dump a server with a newer major version than its own. The one-time logical dump is an independent export, not a substitute for scheduled disaster-recovery backups. `pg_dump` provides a consistent single-database export while users may be active, but PostgreSQL does not recommend it as the only routine production-backup strategy; see the [PostgreSQL SQL dump guide](https://www.postgresql.org/docs/18/backup-dump.html).

The database dump does not create cluster-wide role definitions. Do not export or copy production role passwords into the restore environment. The `analytics_orders` materialized view definition is included, but materialized view contents are not; refresh it after restoring the source tables. PostgreSQL documents this limitation in [`pg_dump` table filtering/contents behavior](https://www.postgresql.org/docs/18/app-pgdump.html#APP-PGDUMP-OPTIONS). Recreate only the required disposable roles and grants on the isolated target as needed.

## C. Restore destination and procedure

The Neon CLI read-only branch listing returned only the existing production branch. No disposable Neon branch, database, PostgreSQL service, or local PostgreSQL server is available. The persistent PGlite database is not a native PostgreSQL archive restore destination and must remain untouched. Creating any new Neon resource is outside this stage and requires explicit user authorization. No restore was attempted.

Prepared restore sequence for a separately authorized disposable PostgreSQL 18 target:

1. Confirm the destination is a separate disposable database, is not the production branch, and contains no user objects or data. Store its connection in a protected libpq service/passfile separate from the production source credentials.
2. Confirm the dump archive checksum and inspect its table of contents with `pg_restore --list`.
3. Restore without `--clean` or `--create`, using `--exit-on-error --no-owner --no-privileges` against the explicitly selected disposable service. This prevents overwrite behavior and avoids transferring production ACLs/ownership into the test destination.
4. Refresh the derived materialized view and analyze the restored data:

   ```sql
   REFRESH MATERIALIZED VIEW public.analytics_orders;
   ANALYZE public.analytics_orders;
   ```

5. Verify all nine source counts, primary/foreign-key constraints, indexes, import audit, delivered revenue BRL 13,221,498.11, 99,441 total orders, 96,478 delivered orders, 89,936 / 96,470 = 93.23% on-time delivery, the 166 carrier timestamp anomalies, and the eight timestamp-incomplete orders excluded from the on-time denominator. Run the 25 read-only analyses under the restored restricted runtime role.
6. Record destination identity, PostgreSQL version, archive checksum, restore result, counts, metrics, and any ownership/role differences. Keep the disposable target until verification is reviewed; remove it only with explicit authorization.

This remains a plan only. **There is no backup archive and no tested restore.**

## D. Deployment readiness checklist

No deployment or provider project/service change occurred. Configuration reviewed:

### Render backend

| Setting | Required value or rule |
|---|---|
| Service | Web Service, Free plan, Singapore region |
| Root directory | `backend` |
| Node | Node 24 (`NODE_VERSION=24`) |
| Build command | `npm ci && npm run build` |
| Start command | `npm start` |
| Health-check path | `/api/health/live` (process liveness) |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Required: restricted `app_runtime` Neon **pooled** Singapore URL; TLS and `channel_binding=require` required |
| `FRONTEND_URL` | Required: exact public Vercel HTTPS origin, root only, no path/query |
| `TRUST_PROXY_HOPS` | `2` as declared in `render.yaml`; verify actual proxy chain after deployment |
| `API_RATE_LIMIT_WINDOW_MS` | `60000` (default declared in `render.yaml`) |
| `API_RATE_LIMIT_MAX_REQUESTS` | `120` (default declared in `render.yaml`) |
| `PORT` | Supplied by Render; do not hardcode |

Do not set `DATABASE_URL_UNPOOLED`, `DATABASE_MIGRATION_URL`, or `ETL_DATABASE_URL` on the backend runtime service. Owner, migration, and ETL connections remain in protected operator configuration and are not runtime secrets. `/api/health` performs a database readiness query; `/api/health/live` is the configured liveness probe. Production startup rejects a missing or invalid pooled Neon URL, incorrect region, missing TLS/channel binding, non-HTTPS frontend origin, or invalid proxy-hop setting. The Render Free service may sleep and cold-start; this limitation remains.

### Vercel frontend

| Setting | Required value or rule |
|---|---|
| Project root | `frontend` |
| Build command | `npm run build:vercel` |
| Output directory | `dist` |
| SPA routing | Existing `frontend/vercel.json` fallback to `/index.html` |
| `VITE_API_BASE_URL` | Required public HTTPS URL for the verified Render API ending in `/api`; no credentials or database URL |
| Environment scope | Production; add Preview only if a matching authorized backend origin is configured |

The D5 frontend build used a non-production placeholder HTTPS URL to exercise the validator and asset scan. No actual Render URL exists yet, so connectivity, CORS, and Vercel browser checks remain pending. The Vercel Hobby project must remain within its personal, non-commercial terms.

## Remaining manual actions

1. Run the documented export on a host with PostgreSQL 18 client tools and secure external storage; verify archive listing, size, encryption, and checksum.
2. Provide or authorize a separate disposable PostgreSQL 18 restore destination; do not use production or PGlite.
3. Perform the restore and verify counts/metrics and the materialized-view refresh. Until then, independent restore remains untested.
4. Configure Render and Vercel using the checklists above, then complete deployed API, dashboard, browser, CORS, rate-limit, and health verification.

## Final execution update — 2026-12-15

The current final verification run passed backend tests (33/33), frontend unit tests (5/5), Python ETL tests (10/10), and local Playwright tests (9/9). Backend and frontend TypeScript checks passed; backend and frontend standard production builds passed; both full `npm audit` runs reported zero vulnerabilities. The frontend's Vercel-specific build guard was not run successfully because `VITE_API_BASE_URL` requires a verified Render URL, which does not exist. Browser/provider-control tooling failed to start in this environment, so no account projects were inspected or deployed.

The final release review staged only the reviewed application and documentation files, confirmed `git diff --cached --check` passed, scanned all changed and added files for credential patterns (zero matches), and rechecked ignored environment files and tracked sensitive paths. No `.env.neon`, `.env`, CSV dataset, database, dump, or private key was staged. The verified release was pushed to `origin/main`; the final commit and remote-head verification are reported in the Phase 4 final deployment report.

The Neon production database and local PGlite data were not modified during this final release task. No PostgreSQL backup archive was created because `pg_dump`/`pg_restore` are unavailable; independent restore testing remains pending for lack of an authorized disposable destination. Render/Vercel deployment and live production verification remain outstanding.

**Stage verdict: STAGE D6 COMPLETE WITH DOCUMENTED LIMITATIONS.** The release review, GitHub release, tests, and deployment configuration preparation are complete. Backup creation/restore testing and provider deployments remain unverified. No production or local database data was modified.

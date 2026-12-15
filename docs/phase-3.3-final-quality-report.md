# Phase 3.3 — Final quality audit and production readiness

**Audit date:** 2026-12-09  
**Scope:** Frontend, API, import/ETL, database startup behavior, SQL catalog, dependencies, documentation, and dashboard browser flows.  
**Deployment:** None. This audit makes the code safer to deploy after infrastructure and data provisioning are completed.

## Readiness verdict

**Application code: ready for a controlled production deployment. Environment: not yet production-ready.** The production path now requires managed PostgreSQL, a provisioned schema, loaded data, an already-populated analytics materialized view, a public HTTPS frontend origin, and an appropriately restricted database role. Those deployment resources and credentials are not configured here. The public historical-data API also needs platform-level rate limits and operational monitoring before broad exposure. No production deployment was attempted.

## Findings and disposition

| Priority | Finding | Disposition |
|---|---|---|
| High | Production startup could rely on local defaults and startup-side database work, making storage and readiness assumptions too easy to miss. | Production now requires a valid non-local PostgreSQL URL and public HTTPS frontend origin. Startup skips schema DDL and import/refresh work, and fails if the dataset or materialized view is not ready. Deployment documentation assigns schema creation and import to controlled jobs. |
| High | Imported column names were interpolated into SQL, and spreadsheet exports could interpret formula-leading text as executable formulas. | Import headers must be unique safe SQL identifiers. CSV output quotes fields and neutralizes formula-leading values. |
| Medium | The Python delivery reconciliation did not independently compute the dashboard’s eligible/on-time/delayed counts using the same calendar-date rule, and missing timestamps needed explicit reporting. | ETL now applies the calendar-date cutoff, reports missing delivery timestamps, and reconciles delivery counts and rate to the API. |
| Medium | Unused packages expanded the dependency surface and the package audit found advisories in those packages. | Removed unused form/multipart/Prisma tooling and Nodemon. The frontend uses Vite’s host watcher; the backend uses its TypeScript watcher. Final npm audits reported zero vulnerabilities in both packages. |
| Low | Setup examples and operations guidance did not fully describe production provisioning and readiness requirements. | Added backend and frontend `.env.example` files and updated deployment, architecture, ETL, README, and API guidance. Corrected the SQL catalog count to 25 and startup behavior descriptions. |

## Changes made

- Hardened environment parsing and error reporting. Invalid configuration errors name fields without echoing secret values. Production rejects missing/local PostgreSQL configuration and non-public or non-HTTPS frontend origins.
- Made production API startup read-only by skipping schema DDL, import, materialized-view refresh, and analysis work. Production checks that orders exist and the view is populated. Local development can still initialize an empty view. Failed database initialization and managed import connections now close cleanly.
- Kept the PGlite FIFO query queue and existing schema intact. No schema or source-data changes were made.
- Prevented unsafe import column identifiers and removed local source-directory paths from import reports returned by the API.
- Added spreadsheet-formula neutralization and standards-compliant quoting for CSV export.
- Aligned Python delivery eligibility with the dashboard’s date comparison and added missing-timestamp reconciliation.
- Kept analytical queries parameterized and the SQL catalog restricted to its fixed read-only entries; added coverage for bound filter inputs and report-path sanitization.
- Preserved lazy-loaded pages/charts and five-minute server aggregation caching. Added browser coverage for combined filters, clear-all behavior, reversed dates, empty results, responsive widths, accessible chart labels, and a real chart tooltip.
- Merged chart-specific tooltip options with shared defaults so item tooltips retain the common styling and testable class.

## Data and visual reconciliation

The API, SQL catalog checks, source reconciliation, and Python preparation were compared against the full Olist dataset. Reference values are:

| Measure | Full-data value |
|---|---:|
| Delivered merchandise revenue | BRL 13,221,498.11 |
| Orders | 99,441 |
| Delivered orders | 96,478 |
| Delivery-eligible orders | 96,470 |
| On-time / delayed eligible orders | 89,936 / 6,534 |
| On-time rate | 93.23% |
| Delivered orders missing delivery timestamps | 8 |
| Carrier timestamps earlier than purchase | 166 |
| Mean valid elapsed delivery time | 12.5582 days (about 12.6) |

The eight missing timestamps are excluded from the eligibility denominator; the 166 carrier-before-purchase source anomalies are reported without silently rewriting the source. The API and catalog delivery totals reconcile to the ETL output. The refreshed [Operations screenshot](screenshots/operations.png) shows the delivery measures and exceptions. Other captures: [Overview](screenshots/overview.png), [Sales](screenshots/sales.png), and [Customers](screenshots/customers.png).

## Security and data handling

- Helmet headers, exact-origin CORS, Zod environment/filter validation, parameterized dashboard filters, and the fixed read-only SQL catalog remain in place.
- Production startup refuses local database defaults, does not run DDL, and fails on unready data. Use a separate controlled migration/import identity; the API runtime identity can be read-only.
- CSV fields are quoted and formula-prefixed text is neutralized. Unsafe source headers are rejected before SQL construction.
- Import paths are omitted from public report payloads, including legacy persisted reports.
- No user authentication is implemented because the intended dataset is public and anonymized. Do not use this setup for private/customer-owned data. Put rate limiting, TLS, and monitoring at the hosting edge before broad public exposure.
- The npm advisory scans completed with **0 vulnerabilities** for backend and frontend dependency trees after unused tooling was removed.

## Validation evidence

- Backend: typecheck passed; production build passed; **25 tests passed** across five files, including all 25 SQL catalog entries.
- Frontend: typecheck passed; production build passed; **5 unit tests passed**; Playwright browser suite **9/9 passed**, covering all dashboard routes, filter behavior, CSV download, chart accessible text and hover tooltip, responsive layout, and screenshots.
- Python analytics: **7 tests passed** during this audit. A full preparation run against the source CSVs reproduced the delivery counts, 93.23% rate, eight missing timestamps, and 166 carrier-before-purchase records.
- Frontend production bundle: main entry 399.09 kB (124.50 kB gzip); chart engine is a separate lazy chunk at 397.10 kB (137.73 kB gzip). Rollup reported non-blocking annotation-position warnings in the installed Zod package; build completed successfully.
- E2E viewport checks at 390px and 768px found no document-level horizontal overflow. Narrow tables remain horizontally scrollable by design. Status-chart legends may paginate at narrower widths.

## Remaining production gates

1. Provision managed PostgreSQL, run the canonical schema with a migration role, import the source dataset through a controlled job, and verify the materialized view is populated.
2. Configure production `DATABASE_URL`, the public HTTPS `FRONTEND_URL`, and the frontend API base URL through the hosting secret/configuration store.
3. Grant the API role only the read permissions it needs. Keep import and schema permissions separate.
4. Configure platform rate limits, logs, and monitoring for the unauthenticated public API; validate host-specific TLS and database connection behavior in the chosen environment.
5. Complete a deployment smoke test against the provisioned environment. This was intentionally not performed in this local audit.

This review included responsive checks, chart labels/tooltips, and keyboard-accessible KPI help controls. It is not a formal WCAG conformance audit or a production load test.

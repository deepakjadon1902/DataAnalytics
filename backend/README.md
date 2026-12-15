# Backend

Express + TypeScript + PostgreSQL analytics API on <http://localhost:5001/api/health>.

```powershell
npm.cmd install
npm.cmd run dev
```

TSX watch restarts the API when source, environment, or schema files change. Local PostgreSQL persists under `data/postgres` through PGlite. Set DATABASE_URL to switch to managed PostgreSQL. Do not open the same local database directory from two processes.

- `npm run build`: compile server and copy the canonical schema and SQL migration resources.
- `npm run db:migrate`: apply the checksummed SQL migration manifest using `DATABASE_MIGRATION_URL`.
- `npm start`: run the compiled service.
- `npm test`: API and isolated database tests.
- `npm run data:import`: transactional import of the nine source CSV files from `data/raw`; stop the API first in PGlite mode, or use Data management to import through the existing process.
- `npm run sql:generate`: regenerate the 25 annotated SQL analyses in `backend/sql/` and `database/queries/` from the API catalog.

In development, the API imports original source files on first startup if the PGlite database is empty. Production does not import during server startup and fails fast if the database has no orders. The Node replace importer rejects managed PostgreSQL; use the guarded Python initial-only loader with `ETL_DATABASE_URL` after the versioned schema migration. Source files are never changed. Parameterized services aggregate one row per order before combining items, payments, and latest reviews. Aggregate responses are cached for five minutes and invalidated when local imports complete.

See repository-level `docs/api-documentation.md` for endpoints, filters, response formats, and validation. Python preparation and reconciliation live in `analytics/`. Canonical PostgreSQL DDL is `src/database/schema.sql`; the Prisma relational model is `prisma/schema.prisma`.

# Architecture

```mermaid
flowchart LR
  Browser[React + TypeScript] -->|REST /api| API[Express + Zod]
  API --> Queries[Parameterized analytical SQL]
  Queries --> PG[(PostgreSQL)]
  CSV[Immutable Olist CSV files] --> Pipeline[Python cleaning and validation]
  Pipeline --> PG
  CSV --> LocalImport[Transactional Node importer]
  LocalImport --> PG
```

The frontend runs on port 8081 and the backend on 5001. Vite proxies `/api` to the backend. TanStack Query manages requests, cancellation, loading, errors, and cached responses. React Router keeps pages and filters in shareable URLs. Apache ECharts renders responsive, labeled charts.

The Express API validates all filters with Zod. Controllers handle HTTP responses; services contain analytical SQL; the database module owns connections. Heavy cleaning runs in a controlled import, never as part of a dashboard request.

Local development uses persistent PGlite, a PostgreSQL WebAssembly distribution, under `backend/data/postgres/`. Setting `DATABASE_URL` switches to a PostgreSQL connection pool. The same schema, constraints, views, and queries run in both modes. Production must use managed PostgreSQL; the local filesystem is not production storage.

`order_facts` aggregates items and payments separately before joining one row per order. A materialized `analytics_orders` view avoids redoing that work for each chart. Controlled imports refresh the view transactionally. In local development, startup populates an empty view; production startup requires an already-populated view and does not run schema DDL or import/refresh data. Prisma documents the relational models; analytical queries use parameterized PostgreSQL SQL rather than loading full datasets through the ORM.

No authentication is implemented. The dataset is public and anonymized. Do not load private customer data or expose a private deployment without adding appropriate authentication. Re-import HTTP controls are disabled in production.

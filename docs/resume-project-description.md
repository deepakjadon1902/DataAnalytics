# Resume project description

## E-Commerce Intelligence Dashboard | Data Analytics Portfolio Project

- Built an interactive React, TypeScript, and Vite dashboard over the Olist Brazilian e-commerce dataset, covering **99,441 orders** and four views for executive KPIs, sales, customer/product behavior, and delivery operations.
- Developed a Python ETL workflow with Pandas and NumPy for type normalization, relationship and data-quality checks, SHA-256 source fingerprinting, Decimal-safe revenue reconciliation, and restart-safe PostgreSQL loading.
- Designed a normalized PostgreSQL schema and an order-grain analytical view to prevent item/payment fan-out; authored **25 SQL BI analyses** across sales, customers, products, delivery, payments, and sellers.
- Reported verified historical results including **BRL 13.22M** delivered merchandise revenue, **BRL 137.04** average delivered order value, **3.00%** observed repeat purchasing, and **93.23%** on-time delivery across eligible deliveries, with denominator and timestamp exceptions documented.
- Added URL-persistent dashboard filters, interactive charts/tooltips, loading and empty states, and filtered-cohort CSV export.

**Technology:** Python, Pandas, NumPy, PostgreSQL, SQL, Node.js, Express, TypeScript, React, Vite, PGlite.

**Testing evidence (2026-12-15):** Backend 33/33, frontend unit 5/5, Python ETL 10/10, and local Playwright 9/9 passed; backend and frontend TypeScript checks and standard production builds passed. Backend and frontend `npm audit` each reported zero vulnerabilities. Neon production import, all nine table-count reconciliations, all 25 SQL analyses and API routes, and restricted runtime-role checks were verified. The Vercel-specific build guard and deployed browser checks remain pending because no verified Render API URL or live deployment exists.

**Deployment wording:** Neon production database and analytics are live and verified. Do not list Render or Vercel as deployed experience until their live setup and production verification are complete.

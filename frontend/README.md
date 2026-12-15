# Frontend

React + TypeScript + Vite analytics application on <http://localhost:8081>.

```powershell
npm.cmd install
npm.cmd run dev
```

Nodemon watches server configuration. Vite updates React and CSS without restarting the browser. The application includes overview, sales, customer/product, operations, data management, SQL Insights, and documentation pages.

- `npm run build`: type-check and build production assets.
- `npm test`: component/API integration tests.
- `npm run test:e2e`: real browser tests against the running frontend and backend; uses Microsoft Edge.
- `npm run preview`: inspect the production build locally; configure the API URL or proxy appropriately.

`VITE_API_BASE_URL=/api` uses the development proxy to port 5001. Production should set the public backend API URL at build time. Never put secrets in VITE_ variables.

Source: `src/app/DashboardApp.tsx`, `src/pages/`, `src/components/`, and `src/services/client.ts`. The source currency is BRL. Dashboard values come from the backend; there are no hardcoded analytical KPI values.

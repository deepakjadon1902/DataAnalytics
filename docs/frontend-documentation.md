# Frontend dashboard guide

The React application is a route-based analytics workspace. It uses the
existing Express API through TanStack Query and keeps the shared dashboard
filters in the URL so a view can be bookmarked or shared.

## Application shell

`frontend/src/app/DashboardApp.tsx` owns the responsive sidebar, topbar,
breadcrumb, route-level lazy loading, refresh action, skip link, and mobile
navigation. The shell intentionally has no authentication or fake profile
controls because this local product has no identity service yet.

## Dashboard routes

- `/overview` is the six-KPI executive sales view.
- `/sales` provides the full sales and category analysis.
- `/customers` combines customer metrics, RFM, geography, purchase frequency,
  top customers, category contribution, and product performance.
- `/operations` covers delivery duration, on-time performance, states, sellers,
  statuses, and review experience.
- `/sql` exposes the validated read-only SQL catalog.
- `/documentation` explains metric definitions, RFM scoring, and limitations.

## Data and state conventions

`useAnalytics` creates a query key from the endpoint and serialized URL
parameters. React Query deduplicates concurrent requests and caches historical
responses. `FilterBar` writes category, status, payment type, and Brazilian
state to the URL; date ranges are managed by the header date control. The API
also accepts the legacy `region` parameter for existing links.

Every page handles pending, error, and empty states. Tables use database-side
aggregation and pagination for product results. Product and seller identifiers
are displayed as source IDs because the dataset does not provide reliable
names.

## Charts and accessibility

`components/charts/Chart.tsx` wraps Apache ECharts with the shared palette,
tooltip styling, responsive resize handling, and `aria-label` descriptions.
Charts are supplementary: the underlying tables remain available for exact
values. KPI help markers use native tooltips, all primary controls have labels,
the app has a keyboard skip link, visible focus styles, and mobile navigation.

## Local development

Run the backend on port 5001 and the frontend on port 8081. The frontend uses
`VITE_API_BASE_URL=/api`; Vite proxies requests to the backend. Production
builds are generated with `npm.cmd run build` from `frontend/`.


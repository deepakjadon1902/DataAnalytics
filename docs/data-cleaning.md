# Data preparation and validation

1. Download the nine original CSV files from the official Olist Kaggle dataset into `backend/data/raw/`. These are ignored by Git and never modified.
2. The Python pipeline normalizes column names, converts dates, distinguishes invalid dates from missing dates, reports duplicate observations, and writes cleaned CSVs to `backend/data/cleaned/`.
3. All source rows are retained. Invalid date values in cleaned outputs become null and are counted in the report. PostgreSQL constraints reject invalid mandatory identifiers, negative item prices, invalid review scores, and broken relationships. A failed load rolls back.
4. Missing category translations use the Portuguese source name; missing product categories display as Uncategorized. No sales values or timestamps are fabricated.
5. Geolocation duplicates and multiple reviews are retained. The latest order review is selected with a documented deterministic ordering. Negative delivery durations remain in source tables but are excluded from duration averages.
6. Order items and payment records are aggregated independently. Revenue is the sum of item prices for delivered orders, excluding freight. The count of fact rows must equal the count of orders; fact revenue must equal a direct source-item aggregation.

Node local import: `cd backend; npm run data:import`. Stop the API first when using local PGlite, or use Data management → Re-import source data while the API is running.

Python preparation and independent API reconciliation:

```powershell
cd backend/analytics
uv sync --group dev
uv run python pipeline.py --api-url http://localhost:5001
uv run pytest
```

Alternatively, create a Python 3.11+ virtual environment and install the dependencies in `pyproject.toml`. For managed PostgreSQL, add `--database-url` with a connection URL supplied securely in your local environment. Do not commit credentials or raw datasets.

Node report: `backend/data/reports/cleaning-report.json`. Python report: `backend/data/reports/python-report.json`. The Data management screen exposes row-count and revenue checks, with a downloadable report.

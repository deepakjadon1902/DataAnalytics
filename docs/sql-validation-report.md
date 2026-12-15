# SQL validation report

Validation date: 2026-11-16. Database: local persistent PGlite PostgreSQL.

## Execution result

All 25 catalog queries were executed through the live API against the imported
database. Every query returned HTTP 200, a non-error result envelope, and the
declared result columns. No query was mocked or skipped.

| Query range | Result |
|---|---|
| Sales 01–05 | 5/5 passed |
| Customers 06–10 | 5/5 passed |
| Products 11–15 | 5/5 passed |
| Delivery 16–20 | 5/5 passed |
| Payments & Sellers 21–25 | 5/5 passed |
| Total | **25/25 passed** |

Representative result sizes were 25 monthly rows, 1 AOV row, 74 category rows,
20 top-product rows, 6 RFM segments, 23 delivery months, 4 payment methods,
and 25 seller rows for each bounded seller ranking.

## Reconciliations

- Query 03 AOV returned 96,478 delivered orders, BRL 13,221,498.11 delivered merchandise revenue, and AOV BRL 137.0416. This matches the Python/API KPI reconciliation.
- Query 07 returned 93,358 unique delivered customers, 2,801 repeat customers, and a 3.00% observed repeat rate.
- Query 17 returned 96,470 eligible deliveries, 89,936 on time, 6,534 delayed, and 93.00% on time. The eligibility definition matches the order-level API metric.
- Query 21 preserves payment value separately from merchandise revenue; credit card represented BRL 12,101,094.88 and 78.46% of delivered payment value.
- Query 10 returned six RFM segments using the documented one-day-after-maximum-purchase reference date.

## Correctness checks

- Item and payment tables are never joined raw for revenue calculations.
- Multi-item orders are aggregated at order or seller/order grain before joining.
- Multi-payment orders are counted distinctly where the metric is order-based.
- Category and product review calculations deduplicate order/category or order/product pairs.
- Null timestamps remain null and are excluded only from metrics whose denominator requires them.
- Canceled and unavailable statuses remain separate source populations.

## Performance observations

Most order-grain queries completed in under one second after the materialized
view was warm. Category/product queries scan larger item populations and took
approximately 0.7–2.5 seconds locally. Existing purchase-date, status, product,
seller, review, payment, and materialized-view indexes support the common joins.
No additional index was added solely for a single query.

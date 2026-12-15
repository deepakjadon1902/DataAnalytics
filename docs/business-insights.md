# Business insights and interpretation

The application computes findings directly from the current database. The full Olist source loaded for local development contains 99,441 orders; boundaries are September 2016 through October 2018. These include incomplete orders and incomplete boundary months.

Use the sales dashboard to identify leading merchandise categories and compare order volume with delivered merchandise value. Payment composition is based on actual payment records and includes freight in payment amounts; it is deliberately separate from merchandise revenue.

The Overview derives its executive findings from the selected dashboard response: the highest-revenue purchase month, leading category and revenue share, most-used payment method by distinct orders, latest observed month-over-month delivered revenue change, and cancellation rate with a prior-interval percentage-point comparison when dates are explicitly selected. Payment method order counts can overlap when an order used split payments. Monthly comparisons can include incomplete boundary months.

Customer intelligence links identities with customer_unique_id and measures observed repeat purchasing. A predominance of one-time customers is plausible in this historical marketplace window and must not be interpreted as a complete lifetime retention measurement.

Operations compares promised and actual calendar delivery dates, regional performance, and the latest review per order. The delivery/review comparison shows association, not causal impact. Seller comparisons require minimum samples and can also reflect geography and carrier effects.

The Operations view shows how many delivered orders lack either delivery timestamp and how many selected source records have a carrier timestamp before purchase. These source exceptions remain retained. Only delivered orders with both customer delivery and estimate timestamps enter the on-time denominator; carrier handoff anomalies do not change the final-delivery definition.

The validated SQL library also surfaces several directional findings from the
current local load: observed repeat purchasing is 3.00% of unique delivered
customers, delivered AOV is BRL 137.04, and eligible on-time delivery is 93.23%.
These are descriptive historical results, not targets or causal claims.

No profit, procurement cost, inventory availability, stockout, actual customer
lifetime value, or future revenue is inferred from absent source fields. The
SQL library's month-over-month and next-period comparisons use observed months;
they are not forecasts. Delivery/review relationships and seller rankings are
associations that should be reviewed with sample size, geography, and carrier
context.

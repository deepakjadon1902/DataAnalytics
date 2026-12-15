# Metric definitions

These definitions are the contract used by the 25-query SQL library and the
existing REST dashboard. Unless stated otherwise, monetary values are BRL.

## Revenue and order value

- **Delivered merchandise revenue:** `SUM(order_items.price)` for orders whose source `order_status = 'delivered'`. Freight is excluded.
- **Item value:** sum of item prices at order grain, regardless of status. It is useful for lifecycle context but is not recognized delivered revenue.
- **Payment value:** sum of `payments.payment_value`. It is an independent source measure and may include freight, vouchers, or payment adjustments.
- **Average order value:** delivered merchandise revenue divided by delivered order count. The numerator and denominator are both order-grain and are never produced by a raw item/payment fan-out join.
- **Order volume:** count of source orders. `canceled` and `unavailable` remain distinct statuses.

## Customer metrics

- **Customer record:** source `customer_id`, which is attached to an order.
- **Unique customer:** `customer_unique_id`, used to link observed purchases across source customer records.
- **Repeat customer:** a unique customer with more than one delivered order in the dataset.
- **Purchase frequency:** delivered order count per unique customer; the SQL distribution groups five or more orders into `5+`.
- **RFM reference date:** one day after the maximum purchase timestamp in the analyzed dataset.
- **RFM recency:** days from the latest delivered purchase to the reference date; scores are 5/4/3/2/1 at 30/60/120/240-day thresholds.
- **RFM frequency:** delivered-order count scored 1 through 5, with 5 representing five or more orders.
- **RFM monetary:** delivered merchandise value scored into five equal-sized customer buckets using a deterministic customer-ID tie-breaker.

## Product and seller metrics

- **Units sold:** `COUNT(*)` of delivered `order_items`; each Olist order-item row represents one purchased unit.
- **Category revenue:** delivered item price attributed to the product category, excluding freight.
- **Product review score:** the latest review score selected for the order containing the product. It is an order-experience proxy, not an independently collected product rating.
- **Seller sales value:** delivered item price attributed to the seller recorded on each order-item row.
- **Seller attributed order:** one `(seller_id, order_id)` pair, deduplicated before seller lifecycle or delivery rates are calculated. This prevents a multi-item or multi-seller order from being counted repeatedly for the same seller.

## Delivery metrics

- **Delivery duration:** `order_delivered_customer_date - order_purchase_timestamp`, expressed in fractional days. Carrier handoff is not used as final delivery.
- **Eligible on-time delivery:** a delivered order with both actual customer delivery and estimated delivery timestamps present.
- **On time:** actual delivery calendar date is on or before the estimated delivery calendar date.
- **On-time percentage:** on-time eligible deliveries divided by all eligible deliveries.
- **Estimated duration:** estimated delivery timestamp minus purchase timestamp.
- **Actual-minus-estimated duration:** actual delivery duration minus estimated duration. Positive values mean actual delivery took longer than the original estimate.
- **Timestamp anomalies:** source timestamp sequences are reported, not silently deleted. Carrier-before-purchase anomalies do not redefine final delivery duration.
- **Delivery timestamp coverage:** delivered orders missing either actual customer delivery or estimated delivery are counted explicitly and excluded from on-time eligibility.
- **Carrier timestamp anomaly:** an order whose carrier handoff timestamp precedes purchase is retained and counted. Final delivery duration and on-time status use customer delivery and estimated delivery timestamps, so this exception does not silently change either metric.

## Filter and population rules

The dashboard API applies date, category, payment, status, and state filters to
complete order cohorts. The standalone SQL catalog intentionally runs against
the full historical dataset so that each analysis remains reproducible and
comparable. Opening and closing months are incomplete. No metric claims profit,
inventory, procurement cost, stockout, or customer lifetime value because those
source fields are unavailable.

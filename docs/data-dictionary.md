# Data dictionary

The names below match the source CSV headers (including the original `lenght`
spellings). PostgreSQL types are the canonical storage types.

## Core source tables

| Table | Grain / key | Columns and PostgreSQL types |
|---|---|---|
| customers | One source customer row; `customer_id` PK | `customer_id text`, `customer_unique_id text NOT NULL`, `customer_zip_code_prefix text`, `customer_city text`, `customer_state text` |
| orders | One order; `order_id` PK | `order_id text`, `customer_id text FK`, `order_status text`, `order_purchase_timestamp timestamp`, `order_approved_at timestamp NULL`, `order_delivered_carrier_date timestamp NULL`, `order_delivered_customer_date timestamp NULL`, `order_estimated_delivery_date timestamp` |
| order_items | One purchased unit; (`order_id`, `order_item_id`) PK | `order_id text FK`, `order_item_id integer`, `product_id text FK`, `seller_id text FK`, `shipping_limit_date timestamp NULL`, `price numeric(14,2)`, `freight_value numeric(14,2)` |
| products | One source product; `product_id` PK | `product_id text`, `product_category_name text FK NULL`, `product_name_lenght integer NULL`, `product_description_lenght integer NULL`, `product_photos_qty integer NULL`, `product_weight_g numeric NULL`, `product_length_cm numeric NULL`, `product_height_cm numeric NULL`, `product_width_cm numeric NULL` |
| product_categories | One Portuguese category; `product_category_name` PK | `product_category_name text`, `product_category_name_english text` |
| sellers | One source seller; `seller_id` PK | `seller_id text`, `seller_zip_code_prefix text`, `seller_city text`, `seller_state text` |
| payments | One payment allocation; (`order_id`, `payment_sequential`) PK | `order_id text FK`, `payment_sequential integer`, `payment_type text`, `payment_installments integer NULL`, `payment_value numeric(14,2)` |
| reviews | One source review row; generated `row_id` PK | `row_id bigserial`, `review_id text`, `order_id text FK`, `review_score integer 1–5`, `review_comment_title text NULL`, `review_comment_message text NULL`, `review_creation_date timestamp NULL`, `review_answer_timestamp timestamp NULL` |
| geolocation | One source geographic observation; generated `row_id` PK | `row_id bigserial`, `geolocation_zip_code_prefix text`, `geolocation_lat double precision`, `geolocation_lng double precision`, `geolocation_city text`, `geolocation_state text` |

## Audit and analytical objects

| Object | Grain / purpose | Main fields |
|---|---|---|
| import_runs | One successful import transaction | `id bigserial`, `imported_at timestamptz`, `source text`, `report jsonb` |
| order_facts | View; one row per order | order/customer attributes, independently aggregated item/payment values, item/payment counts, latest review score, delivered-order revenue, delivery days, on-time flag |
| analytics_orders | Materialized copy of `order_facts` | Same columns as `order_facts`, indexed for dashboard queries |

`order_facts` and `analytics_orders` expose order-level merchandise, freight, payment, item-count, latest review, revenue, delivery duration, and eligible on-time flags. Source spellings `product_name_lenght` and `product_description_lenght` are intentionally retained for CSV compatibility.

Review score belongs to an order. Product/category review displays summarize the reviews of orders containing those products; they are not independently collected product ratings.

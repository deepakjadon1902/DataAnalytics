# Database design

```mermaid
erDiagram
  customers ||--o{ orders : places
  orders ||--o{ order_items : contains
  orders ||--o{ payments : pays
  orders ||--o{ reviews : receives
  products ||--o{ order_items : includes
  sellers ||--o{ order_items : fulfills
  product_categories ||--o{ products : classifies
  geolocation }o..o customers : "ZIP reference only"
  import_runs {
    bigint id PK
    timestamptz imported_at
    text source
    jsonb report
  }
```

Canonical DDL: `backend/src/database/schema.sql`. Prisma model: `backend/prisma/schema.prisma`.

Customers retain the source per-order `customer_id` and cross-order `customer_unique_id`. Source customer rows already contain order-specific address fields; a separate duplicated address table is unnecessary. Geolocation retains source observations without asserting that each ZIP prefix is unique.

Order items use `(order_id, order_item_id)` as the primary key. Payments use `(order_id, payment_sequential)`. Reviews use a generated row ID because source review identifiers are not reliably unique. Raw review records are retained; the fact view uses the latest review per order.

Monetary fields use PostgreSQL NUMERIC. Purchase/delivery dates are timestamp without time zone because the source does not supply timezone offsets. ZIP prefixes are text to preserve leading zeros. Foreign keys validate every imported relationship. Indexes support purchase dates, order status, customer identity, product, seller, and review joins.

`geolocation` is intentionally not connected by a foreign key: the source contains repeated observations per ZIP prefix and customer/seller ZIP fields are prefixes rather than geolocation row identifiers. `import_runs` stores timestamps and JSON cleaning reports. The import transaction truncates and replaces source tables atomically. Failure rolls back all changes. No process should open the same PGlite directory concurrently; use the running API for re-imports, or stop it before running the standalone import script.

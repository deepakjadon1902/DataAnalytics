"""Reproducible Olist preparation, validation, and optional PostgreSQL import.

Raw files are never changed. Dates retain their source local wall-clock convention.
Run: python pipeline.py --api-url http://localhost:5001
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from decimal import Decimal
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    "customers": "olist_customers_dataset.csv",
    "product_categories": "product_category_name_translation.csv",
    "products": "olist_products_dataset.csv",
    "sellers": "olist_sellers_dataset.csv",
    "orders": "olist_orders_dataset.csv",
    "order_items": "olist_order_items_dataset.csv",
    "payments": "olist_order_payments_dataset.csv",
    "reviews": "olist_order_reviews_dataset.csv",
    "geolocation": "olist_geolocation_dataset.csv",
}
ETL_FORMAT_VERSION = "1"

# The source files are read as strings first so that identifiers, ZIP prefixes,
# and money values are not coerced by pandas before we can audit them.  These
# explicit maps are the only columns that are type-cast during preparation.
INTEGER_COLUMNS = {
    "products": ("product_name_lenght", "product_description_lenght", "product_photos_qty"),
    "order_items": ("order_item_id",),
    "payments": ("payment_sequential", "payment_installments"),
    "reviews": ("review_score",),
}
DECIMAL_COLUMNS = {
    "products": ("product_weight_g", "product_length_cm", "product_height_cm", "product_width_cm"),
    "order_items": ("price", "freight_value"),
    "payments": ("payment_value",),
    "geolocation": ("geolocation_lat", "geolocation_lng"),
}
PRIMARY_KEYS = {
    "customers": ("customer_id",),
    "product_categories": ("product_category_name",),
    "products": ("product_id",),
    "sellers": ("seller_id",),
    "orders": ("order_id",),
    "order_items": ("order_id", "order_item_id"),
    "payments": ("order_id", "payment_sequential"),
}
EXPECTED_COUNTS = {
    "customers": 99_441,
    "orders": 99_441,
    "order_items": 112_650,
    "products": 32_951,
    "sellers": 3_095,
    "payments": 103_886,
    "reviews": 99_224,
    "geolocation": 1_000_163,
    "product_categories": 73,
}
TABLES = tuple(EXPECTED_COUNTS)
EXPECTED_REFERENCE_METRICS = {
    "revenue": Decimal("13221498.11"),
    "orders": 99_441,
    "delivered_orders": 96_478,
    "eligible_deliveries": 96_470,
    "on_time_deliveries": 89_936,
    "delayed_deliveries": 6_534,
    "on_time_rate": 93.23,
    "carrier_before_purchase": 166,
    "delivered_missing_timestamps": 8,
}
REQUIRED_INDEXES = {
    "orders_purchase_idx", "orders_customer_idx", "orders_status_idx",
    "customers_unique_idx", "customers_state_idx", "items_product_idx",
    "items_seller_idx", "reviews_order_idx", "payments_type_idx",
    "analytics_order_id_idx", "analytics_purchase_idx", "analytics_unique_customer_idx",
}


def normalize_columns(frame: pd.DataFrame) -> pd.DataFrame:
    result = frame.copy()
    result.columns = [re.sub(r"[^a-z0-9]+", "_", c.strip().lower()).strip("_") for c in frame.columns]
    return result


def clean_frame(frame: pd.DataFrame, table: str | None = None) -> tuple[pd.DataFrame, dict]:
    result = normalize_columns(frame)
    duplicate_count = int(result.duplicated(keep=False).sum())
    invalid_dates: dict[str, int] = {}
    invalid_numbers: dict[str, int] = {}
    for column in result.columns:
        if column.endswith("_timestamp") or column.endswith("_date") or column == "order_approved_at":
            original = result[column]
            parsed = pd.to_datetime(original, errors="coerce", format="ISO8601")
            invalid_dates[column] = int((original.notna() & parsed.isna()).sum())
            result[column] = parsed
    for column in (*INTEGER_COLUMNS.get(table or "", ()), *DECIMAL_COLUMNS.get(table or "", ())):
        if column not in result.columns:
            continue
        original = result[column]
        populated = original.notna() & original.astype("string").str.strip().ne("")
        parsed = pd.to_numeric(original, errors="coerce")
        invalid_numbers[column] = int((populated & parsed.isna()).sum())
        if column in INTEGER_COLUMNS.get(table or "", ()):
            result[column] = parsed.astype("Int64")
        else:
            # Keep valid source numerics as their original decimal text.  A
            # binary float round-trip can change a value before PostgreSQL's
            # NUMERIC column sees it, even when displayed values look equal.
            original_text = original.astype("string").str.strip()
            result[column] = original_text.where(parsed.notna(), pd.NA)
    return result, {
        "source_rows": len(frame), "cleaned_rows": len(result),
        "duplicate_observations_retained": duplicate_count,
        "missing_values": {c: int(v) for c, v in result.isna().sum().items()},
        "invalid_dates_converted_to_null": invalid_dates,
        "invalid_numbers_converted_to_null": invalid_numbers,
        "dtypes": {c: str(v) for c, v in result.dtypes.items()},
    }


def orphan_count(child: pd.Series, parent: pd.Series) -> int:
    return int((child.notna() & ~child.isin(parent)).sum())


def money_sum(values: pd.Series) -> Decimal:
    return sum((Decimal(str(v)) for v in values.dropna()), Decimal("0")).quantize(Decimal("0.01"))


def calculate_metrics(orders: pd.DataFrame, items: pd.DataFrame) -> dict:
    delivered = orders.loc[orders.order_status.eq("delivered"), "order_id"]
    revenue = money_sum(items.loc[items.order_id.isin(delivered), "price"])
    return {
        "orders": len(orders),
        "delivered": len(delivered),
        "revenue": str(revenue),
    }


def calculate_delivery_metrics(orders: pd.DataFrame) -> dict:
    delivered = orders.order_status.eq("delivered")
    actual = pd.to_datetime(orders.order_delivered_customer_date, errors="coerce", format="ISO8601")
    estimated = pd.to_datetime(orders.order_estimated_delivery_date, errors="coerce", format="ISO8601")
    eligible = delivered & actual.notna() & estimated.notna()
    on_time = eligible & (actual.dt.normalize() <= estimated.dt.normalize())
    eligible_count = int(eligible.sum())
    on_time_count = int(on_time.sum())
    return {
        "eligible_deliveries": eligible_count,
        "on_time_deliveries": on_time_count,
        "delayed_deliveries": eligible_count - on_time_count,
        "on_time_rate": round(100 * on_time_count / eligible_count, 2) if eligible_count else None,
        "missing_delivery_timestamps": int((delivered & (actual.isna() | estimated.isna())).sum()),
    }


def duplicate_key_report(frames: dict[str, pd.DataFrame]) -> dict[str, dict[str, int]]:
    report: dict[str, dict[str, int]] = {}
    for table, columns in PRIMARY_KEYS.items():
        frame = frames[table]
        duplicated = frame.duplicated(subset=list(columns), keep=False)
        report[table] = {
            "key_columns": list(columns),
            "duplicate_key_rows": int(duplicated.sum()),
            "duplicate_key_groups": int(frame.loc[duplicated, list(columns)].drop_duplicates().shape[0]),
        }
    return report


def timestamp_report(orders: pd.DataFrame) -> dict[str, int]:
    def count_before(left: str, right: str) -> int:
        mask = orders[left].notna() & orders[right].notna()
        return int((orders.loc[mask, left] < orders.loc[mask, right]).sum())

    actual = pd.to_datetime(orders.order_delivered_customer_date, errors="coerce", format="ISO8601")
    purchase = pd.to_datetime(orders.order_purchase_timestamp, errors="coerce", format="ISO8601")
    duration = (actual - purchase).dt.total_seconds() / 86400
    return {
        "approved_before_purchase": count_before("order_approved_at", "order_purchase_timestamp"),
        "carrier_before_purchase": count_before("order_delivered_carrier_date", "order_purchase_timestamp"),
        "delivered_before_purchase": count_before("order_delivered_customer_date", "order_purchase_timestamp"),
        "negative_delivery_durations": int(duration.lt(0).sum()),
        "missing_delivery_timestamps": calculate_delivery_metrics(orders)["missing_delivery_timestamps"],
    }


def prepare(raw: Path, output: Path) -> tuple[dict[str, pd.DataFrame], dict]:
    output.mkdir(parents=True, exist_ok=True)
    frames: dict[str, pd.DataFrame] = {}
    report: dict = {"source": "Olist / Kaggle", "currency": "BRL", "tables": {}, "raw_files_unchanged": True}
    for table, filename in FILES.items():
        print(f"Preparing {filename}", flush=True)
        frame = pd.read_csv(raw / filename, dtype="string")
        cleaned, audit = clean_frame(frame, table)
        cleaned.to_csv(output / filename, index=False)
        report["tables"][table] = audit
        frames[table] = cleaned
    file_audit: dict[str, dict[str, str | int]] = {}
    dataset_hash = hashlib.sha256(f"etl_format:{ETL_FORMAT_VERSION}\n".encode("utf-8"))
    for table, filename in FILES.items():
        path = raw / filename
        file_hash = hashlib.sha256()
        with path.open("rb") as source:
            while chunk := source.read(1024 * 1024):
                file_hash.update(chunk)
        digest = file_hash.hexdigest()
        file_audit[filename] = {"table": table, "size_bytes": path.stat().st_size, "sha256": digest}
        dataset_hash.update(f"{filename}:{digest}\n".encode("utf-8"))
    report["source_files"] = file_audit
    report["source_fingerprint"] = dataset_hash.hexdigest()
    report["etl_format_version"] = ETL_FORMAT_VERSION
    relations = [
        ("orders", "customer_id", "customers", "customer_id"),
        ("order_items", "order_id", "orders", "order_id"),
        ("order_items", "product_id", "products", "product_id"),
        ("order_items", "seller_id", "sellers", "seller_id"),
        ("payments", "order_id", "orders", "order_id"),
        ("reviews", "order_id", "orders", "order_id"),
    ]
    report["referential_integrity"] = {
        f"{child}.{column}": orphan_count(frames[child][column], frames[parent][parent_column])
        for child, column, parent, parent_column in relations
    }
    if any(report["referential_integrity"].values()):
        raise ValueError("Foreign-key validation failed; source records have been retained.")
    report["validation"] = {
        "primary_key_uniqueness": duplicate_key_report(frames),
        "timestamp_ordering": timestamp_report(frames["orders"]),
        "payment_rows_without_orders": report["referential_integrity"]["payments.order_id"],
        "order_item_rows_without_orders": report["referential_integrity"]["order_items.order_id"],
        "order_item_rows_without_products": report["referential_integrity"]["order_items.product_id"],
        "order_item_rows_without_sellers": report["referential_integrity"]["order_items.seller_id"],
        "review_rows_without_orders": report["referential_integrity"]["reviews.order_id"],
    }
    report["metrics"] = calculate_metrics(frames["orders"], frames["order_items"])
    report["metrics"].update(calculate_delivery_metrics(frames["orders"]))
    report["metrics"]["order_status_counts"] = {
        str(key): int(value) for key, value in frames["orders"].order_status.value_counts(dropna=False).items()
    }
    orders = frames["orders"]
    duration = (orders.order_delivered_customer_date - orders.order_purchase_timestamp).dt.total_seconds() / 86400
    eligible = orders.order_status.eq("delivered") & duration.ge(0)
    report["negative_delivery_durations_retained"] = int(duration.lt(0).sum())
    report["metrics"]["delivery_days"] = float(np.mean(duration[eligible])) if eligible.any() else None
    print("Reconciled metrics:", report["metrics"], flush=True)
    return frames, report


def validate_postgres_import_target(url: str, target: str, authorized_production: bool) -> str:
    parsed = urlsplit(url)
    if parsed.scheme not in {"postgres", "postgresql"} or not parsed.hostname:
        raise ValueError("ETL_DATABASE_URL must point to PostgreSQL.")
    hostname = parsed.hostname.lower()
    is_neon = hostname.endswith(".neon.tech")
    is_loopback = hostname in {"localhost", "127.0.0.1", "::1"}
    if target == "local" and not is_loopback:
        raise ValueError("A remote database URL requires an explicit --target=staging or --target=production.")
    if target == "production" and not is_neon:
        raise ValueError("The production import target must use a Neon PostgreSQL endpoint.")
    if target == "production" and not authorized_production:
        raise ValueError("Production data import requires --authorize-production-import.")
    if target != "local":
        query = parse_qs(parsed.query)
        ssl_modes = query.get("sslmode", [])
        channel_bindings = query.get("channel_binding", [])
        if len(ssl_modes) != 1 or ssl_modes[0] not in {"require", "verify-ca", "verify-full"}:
            raise ValueError("Non-local ETL targets require PostgreSQL TLS with certificate verification.")
        if len(channel_bindings) != 1 or channel_bindings[0] != "require":
            raise ValueError("Non-local ETL targets require TLS channel binding.")
        if "-pooler." in hostname:
            raise ValueError("Dataset imports require the Neon direct endpoint, not the pooled endpoint.")
    if target not in {"local", "staging", "production"}:
        raise ValueError("Import target must be local, staging, or production.")
    return hostname


def _database_counts(connection) -> dict[str, int]:
    return {
        table: int(connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])
        for table in TABLES
    }


def _verify_postgres_dataset(connection) -> dict:
    counts = _database_counts(connection)
    mismatches = {table: {"expected": expected, "actual": counts[table]}
                  for table, expected in EXPECTED_COUNTS.items() if counts[table] != expected}
    if mismatches:
        raise ValueError(f"PostgreSQL table counts do not match the validated source: {mismatches}")

    primary_keys = connection.execute("""
        SELECT c.relname, BOOL_OR(k.contype = 'p' AND k.convalidated)
        FROM pg_class c
        LEFT JOIN pg_constraint k ON k.conrelid = c.oid
        WHERE c.relnamespace = current_schema()::regnamespace
          AND c.relkind IN ('r', 'p') AND c.relname = ANY(%s)
        GROUP BY c.relname
    """, (list(TABLES),)).fetchall()
    valid_primary_keys = {name for name, validated in primary_keys if validated}
    missing_primary_keys = sorted(set(TABLES) - valid_primary_keys)
    if missing_primary_keys:
        raise ValueError(f"Validated primary-key constraints are missing: {missing_primary_keys}")

    orphan_checks = {
        "orders.customer_id": "SELECT COUNT(*) FROM orders x LEFT JOIN customers p USING(customer_id) WHERE p.customer_id IS NULL",
        "products.product_category_name": "SELECT COUNT(*) FROM products x LEFT JOIN product_categories p USING(product_category_name) WHERE x.product_category_name IS NOT NULL AND p.product_category_name IS NULL",
        "order_items.order_id": "SELECT COUNT(*) FROM order_items x LEFT JOIN orders p USING(order_id) WHERE p.order_id IS NULL",
        "order_items.product_id": "SELECT COUNT(*) FROM order_items x LEFT JOIN products p USING(product_id) WHERE p.product_id IS NULL",
        "order_items.seller_id": "SELECT COUNT(*) FROM order_items x LEFT JOIN sellers p USING(seller_id) WHERE p.seller_id IS NULL",
        "payments.order_id": "SELECT COUNT(*) FROM payments x LEFT JOIN orders p USING(order_id) WHERE p.order_id IS NULL",
        "reviews.order_id": "SELECT COUNT(*) FROM reviews x LEFT JOIN orders p USING(order_id) WHERE p.order_id IS NULL",
    }
    orphan_counts = {key: int(connection.execute(sql).fetchone()[0]) for key, sql in orphan_checks.items()}
    if any(orphan_counts.values()):
        raise ValueError(f"PostgreSQL foreign-key orphan checks failed: {orphan_counts}")

    view = connection.execute("""
        SELECT ispopulated FROM pg_matviews
        WHERE schemaname = current_schema() AND matviewname = 'analytics_orders'
    """).fetchone()
    if not view or not view[0]:
        raise ValueError("The analytics_orders materialized view is missing or unpopulated.")

    metrics = connection.execute("""
        SELECT
          COUNT(*) AS orders,
          COUNT(*) FILTER (WHERE order_status = 'delivered') AS delivered_orders,
          COALESCE(SUM(revenue), 0) AS revenue,
          COUNT(*) FILTER (WHERE order_status = 'delivered'
            AND order_delivered_customer_date IS NOT NULL AND order_estimated_delivery_date IS NOT NULL) AS eligible_deliveries,
          COUNT(*) FILTER (WHERE order_status = 'delivered'
            AND order_delivered_customer_date IS NOT NULL AND order_estimated_delivery_date IS NOT NULL
            AND order_delivered_customer_date::date <= order_estimated_delivery_date::date) AS on_time_deliveries,
          COUNT(*) FILTER (WHERE order_status = 'delivered'
            AND (order_delivered_customer_date IS NULL OR order_estimated_delivery_date IS NULL)) AS delivered_missing_timestamps
        FROM analytics_orders
    """).fetchone()
    anomalies = int(connection.execute("""
        SELECT COUNT(*) FROM orders
        WHERE order_delivered_carrier_date < order_purchase_timestamp
    """).fetchone()[0])
    metric_values = {
        "orders": int(metrics[0]),
        "delivered_orders": int(metrics[1]),
        "revenue": Decimal(str(metrics[2])).quantize(Decimal("0.01")),
        "eligible_deliveries": int(metrics[3]),
        "on_time_deliveries": int(metrics[4]),
        "delayed_deliveries": int(metrics[3]) - int(metrics[4]),
        "on_time_rate": round(100 * int(metrics[4]) / int(metrics[3]), 2) if metrics[3] else None,
        "delivered_missing_timestamps": int(metrics[5]),
        "carrier_before_purchase": anomalies,
    }
    for key, expected in EXPECTED_REFERENCE_METRICS.items():
        if metric_values[key] != expected:
            raise ValueError(f"PostgreSQL reference metric mismatch for {key}.")
    indexes = {row[0] for row in connection.execute("""
        SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()
    """).fetchall()}
    missing_indexes = sorted(REQUIRED_INDEXES - indexes)
    if missing_indexes:
        raise ValueError(f"Required PostgreSQL indexes are missing: {missing_indexes}")
    return {"table_counts": counts, "primary_key_constraints_validated": sorted(valid_primary_keys),
            "foreign_key_orphans": orphan_counts,
            "metrics": {key: str(value) if isinstance(value, Decimal) else value
                                                   for key, value in metric_values.items()},
            "required_indexes_present": sorted(REQUIRED_INDEXES), "analytics_view_populated": True,
            "duplicate_key_assessment": "validated primary-key constraints prevent duplicates"}


def load_postgres(url: str, frames: dict[str, pd.DataFrame], output: Path, report: dict,
                  target: str = "local", authorized_production: bool = False) -> None:
    import psycopg

    hostname = validate_postgres_import_target(url, target, authorized_production)
    fingerprint = report.get("source_fingerprint")
    if not fingerprint:
        raise ValueError("The source dataset fingerprint is missing; run the preparation step again.")
    with psycopg.connect(url) as connection:
        connection.execute("SELECT pg_advisory_xact_lock(731205, 1)")
        server_version = int(connection.execute("SELECT current_setting('server_version_num')").fetchone()[0])
        if server_version < 170000:
            raise ValueError("The restricted ETL refresh role requires PostgreSQL 17 or newer for MAINTAIN on the materialized view.")
        applied = connection.execute("""
            SELECT checksum FROM schema_migrations WHERE id = '0001_initial_schema'
        """).fetchone()
        if not applied:
            raise ValueError("Production schema is not initialized; run the controlled SQL migration first.")
        prior = connection.execute("""
            SELECT report FROM import_runs
            WHERE report->>'source_fingerprint' = %s
            ORDER BY id DESC LIMIT 1
        """, (fingerprint,)).fetchone()
        if prior:
            verification = _verify_postgres_dataset(connection)
            report["database_load"] = {"status": "already_imported", "host_kind": "Neon direct" if hostname.endswith(".neon.tech") else "PostgreSQL",
                                       "source_fingerprint": fingerprint}
            report["database_verification"] = verification
            print("Matching dataset fingerprint is already imported and reconciled; no rows were changed.", flush=True)
            return

        initial_counts = _database_counts(connection)
        if any(initial_counts.values()):
            raise ValueError("Target database contains data from another or unrecorded import; refusing to replace it.")

        for table, filename in FILES.items():
            if table == "products":
                names = frames[table].product_category_name.dropna().unique().tolist()
                connection.execute("INSERT INTO product_categories SELECT x,x FROM unnest(%s::text[]) x ON CONFLICT DO NOTHING", (names,))
            columns = ",".join(frames[table].columns)
            with connection.cursor().copy(f"COPY {table} ({columns}) FROM STDIN WITH (FORMAT csv, HEADER true, NULL '')") as copy:
                with (output / filename).open("rb") as source:
                    while chunk := source.read(1024 * 1024):
                        copy.write(chunk)
            loaded = connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            if table != "product_categories" and loaded != len(frames[table]):
                raise ValueError(f"Loaded row-count mismatch: {table}")
        report["database_load"] = {
            "database": "PostgreSQL",
            "server_version_num": server_version,
            "status": "imported",
            "host_kind": "Neon direct" if hostname.endswith(".neon.tech") else "PostgreSQL",
            "source_fingerprint": fingerprint,
            "source_rows": {table: len(frame) for table, frame in frames.items()},
        }
        connection.execute("REFRESH MATERIALIZED VIEW analytics_orders")
        verification = _verify_postgres_dataset(connection)
        actual = Decimal(verification["metrics"]["revenue"])
        if actual != Decimal(report["metrics"]["revenue"]):
            raise ValueError("PostgreSQL and Python revenue totals differ.")
        join_rows = connection.execute("""
            SELECT COUNT(*) FROM order_items oi
            JOIN orders o ON o.order_id = oi.order_id
            JOIN products p ON p.product_id = oi.product_id
            JOIN sellers s ON s.seller_id = oi.seller_id
        """).fetchone()[0]
        top_states = connection.execute("""
            SELECT customer_state, COUNT(*) AS orders, COALESCE(SUM(revenue), 0)
            FROM analytics_orders GROUP BY customer_state ORDER BY SUM(revenue) DESC NULLS LAST LIMIT 5
        """).fetchall()
        report["database_verification"] = {
            **verification,
            "sample_join_rows": int(join_rows),
            "revenue": str(actual),
            "top_customer_states": [
                {"state": row[0], "orders": int(row[1]), "revenue": str(row[2])} for row in top_states
            ],
        }
        connection.execute("INSERT INTO import_runs(source,report) VALUES(%s,%s::jsonb)", ("Python Olist pipeline", json.dumps(report)))


def reconcile_api(api_url: str, report: dict) -> None:
    with urlopen(api_url.rstrip("/") + "/api/overview/kpis", timeout=120) as response:
        actual = json.load(response)["data"]["current"]
    expected = report["metrics"]
    for key in ("orders", "delivered"):
        if int(actual[key]) != expected[key]:
            raise ValueError(f"API/Python mismatch for {key}")
    if Decimal(str(actual["revenue"])) != Decimal(expected["revenue"]):
        raise ValueError("API/Python revenue mismatch")
    report["api_reconciliation"] = {"passed": True, "orders": actual["orders"], "revenue": str(actual["revenue"])}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=ROOT / "data/raw")
    parser.add_argument("--output", type=Path, default=ROOT / "data/cleaned")
    parser.add_argument("--report", type=Path, default=ROOT / "data/reports/python-report.json")
    parser.add_argument("--target", choices=("local", "staging", "production"), default=os.getenv("ETL_TARGET", "local"))
    parser.add_argument("--authorize-production-import", action="store_true",
                        help="Required for the one-time guarded initial load to Neon production; never enables replacement.")
    parser.add_argument("--api-url", help="Optional running backend base URL for reconciliation")
    args = parser.parse_args()
    frames, report = prepare(args.raw, args.output)
    database_url = os.getenv("ETL_DATABASE_URL")
    if database_url:
        load_postgres(database_url, frames, args.output, report, args.target, args.authorize_production_import)
    elif args.target != "local" or args.authorize_production_import:
        raise ValueError("ETL_DATABASE_URL is required for staging or production imports.")
    if args.api_url:
        reconcile_api(args.api_url, report)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Validation report: {args.report}")


if __name__ == "__main__":
    main()

from decimal import Decimal
import pandas as pd
import pytest
from pipeline import (normalize_columns, clean_frame, orphan_count, calculate_metrics,
                      calculate_delivery_metrics, money_sum, validate_postgres_import_target)

def test_column_normalization():
    assert normalize_columns(pd.DataFrame(columns=[" Order ID ", "Customer-State"])).columns.tolist() == ["order_id", "customer_state"]

def test_duplicates_are_retained_and_reported():
    frame = pd.DataFrame({"order_id": ["a", "a", "b"]})
    cleaned, report = clean_frame(frame)
    assert len(cleaned) == 3
    assert report["duplicate_observations_retained"] == 2

def test_bad_dates_and_missing_dates_are_distinguished():
    frame = pd.DataFrame({"order_purchase_timestamp": ["2018-01-01 10:00:00", "bad", None]})
    cleaned, report = clean_frame(frame)
    assert report["invalid_dates_converted_to_null"]["order_purchase_timestamp"] == 1
    assert cleaned.order_purchase_timestamp.isna().sum() == 2

def test_foreign_key_detection_ignores_nullable_values():
    assert orphan_count(pd.Series(["a", "missing", None]), pd.Series(["a"])) == 1

def test_revenue_counts_items_once_and_excludes_canceled_orders():
    orders = pd.DataFrame({"order_id": ["a", "b"], "order_status": ["delivered", "canceled"]})
    items = pd.DataFrame({"order_id": ["a", "a", "b"], "price": ["100.10", "20.20", "999.99"]})
    assert calculate_metrics(orders, items) == {"orders": 2, "delivered": 1, "revenue": "120.30"}

def test_decimal_reconciliation_is_exact():
    assert money_sum(pd.Series(["0.10", "0.20", None])) == Decimal("0.30")


def test_decimal_source_text_is_preserved_for_postgres_numeric_import():
    cleaned, _ = clean_frame(pd.DataFrame({"price": ["0.10", "0.20"]}), "order_items")
    assert cleaned.price.astype(str).tolist() == ["0.10", "0.20"]
    assert money_sum(cleaned.price) == Decimal("0.30")


def test_production_import_requires_explicit_target_and_authorization():
    neon = "postgresql://user:secret@ep-example.ap-southeast-1.aws.neon.tech/db?sslmode=require&channel_binding=require"
    with pytest.raises(ValueError, match="requires an explicit --target=staging or --target=production"):
        validate_postgres_import_target(neon, "local", False)
    with pytest.raises(ValueError, match="requires --authorize-production-import") as error:
        validate_postgres_import_target(neon, "production", False)
    assert "secret" not in str(error.value)
    assert validate_postgres_import_target(neon, "production", True).endswith(".neon.tech")


def test_cloud_import_requires_tls_and_direct_neon_connection():
    no_tls = "postgresql://user:secret@ep-example.ap-southeast-1.aws.neon.tech/db"
    with pytest.raises(ValueError, match="require PostgreSQL TLS"):
        validate_postgres_import_target(no_tls, "staging", False)
    pooled = "postgresql://user:secret@ep-example-pooler.ap-southeast-1.aws.neon.tech/db?sslmode=require&channel_binding=require"
    with pytest.raises(ValueError, match="direct endpoint"):
        validate_postgres_import_target(pooled, "staging", False)


def test_delivery_metrics_match_calendar_date_eligibility_and_disclose_missing_dates():
    orders = pd.DataFrame({
        "order_status": ["delivered", "delivered", "delivered", "canceled"],
        "order_delivered_customer_date": ["2018-01-02 23:00:00", "2018-01-04 00:00:00", None, "2018-01-01 00:00:00"],
        "order_estimated_delivery_date": ["2018-01-02 09:00:00", "2018-01-03 23:59:00", "2018-01-05 00:00:00", "2018-01-02 00:00:00"],
    })
    assert calculate_delivery_metrics(orders) == {
        "eligible_deliveries": 2,
        "on_time_deliveries": 1,
        "delayed_deliveries": 1,
        "on_time_rate": 50.0,
        "missing_delivery_timestamps": 1,
    }

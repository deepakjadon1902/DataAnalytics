"""Create reproducible exploratory plots from cleaned Olist source files."""
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
cleaned = ROOT / "data/cleaned"
output = ROOT / "data/reports/figures"
output.mkdir(parents=True, exist_ok=True)
orders = pd.read_csv(cleaned / "olist_orders_dataset.csv", parse_dates=["order_purchase_timestamp", "order_delivered_customer_date"])
items = pd.read_csv(cleaned / "olist_order_items_dataset.csv")
order_value = items.groupby("order_id").price.sum().rename("merchandise_value")
facts = orders.merge(order_value, on="order_id", how="left", validate="one_to_one")
delivered = facts.loc[facts.order_status.eq("delivered")].copy()
monthly = delivered.groupby(delivered.order_purchase_timestamp.dt.to_period("M")).merchandise_value.sum()
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10, "axes.spines.top": False, "axes.spines.right": False})
fig, ax = plt.subplots(figsize=(11, 4.5))
ax.plot(monthly.index.astype(str), monthly.values, color="#2563eb", linewidth=2)
ax.set(title="Olist delivered merchandise value by purchase month", ylabel="Brazilian real (BRL)", xlabel="Purchase month")
ax.tick_params(axis="x", rotation=60)
ax.grid(axis="y", color="#edf0f4")
fig.tight_layout()
fig.savefig(output / "monthly-revenue.png", dpi=180)
plt.close(fig)
duration = (delivered.order_delivered_customer_date - delivered.order_purchase_timestamp).dt.total_seconds() / 86400
fig, ax = plt.subplots(figsize=(9, 4.5))
ax.hist(duration[duration.ge(0)].dropna(), bins=60, range=(0, 90), color="#2563eb", edgecolor="white")
ax.set(title="Olist actual delivery duration", xlabel="Days from purchase to customer delivery", ylabel="Delivered orders")
ax.text(0.99, 0.96, "Display range: 0–90 days; longer deliveries remain in the data.", transform=ax.transAxes, ha="right", va="top", fontsize=8, color="#667085")
fig.tight_layout()
fig.savefig(output / "delivery-duration.png", dpi=180)
plt.close(fig)
monthly.to_csv(ROOT / "data/reports/monthly-revenue.csv")
print(f"Saved analytical figures and monthly values to {output}")

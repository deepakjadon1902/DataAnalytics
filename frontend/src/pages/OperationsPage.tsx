import { PackageCheck, Timer, Truck, Clock3, ClipboardCheck, TriangleAlert } from 'lucide-react';
import { useAnalytics } from '../hooks/useAnalytics';
import type { OperationsData } from '../types/analytics';
import { PageHeader } from '../components/dashboard/PageHeader';
import { KpiCard } from '../components/dashboard/KpiCard';
import { Panel } from '../components/dashboard/Panel';
import { Chart } from '../components/charts/Chart';
import { FilterBar } from '../components/filters/Filters';
import { EmptyState, ErrorState, LoadingState } from '../components/dashboard/States';
import { decimal, monthLabel, number, title } from '../utils/format';

export function OperationsPage() {
  const { data, isPending, error, refetch } = useAnalytics<OperationsData>('/dashboard/operations');
  if (isPending) return <LoadingState />;
  if (error) return <ErrorState error={error} retry={() => void refetch()} />;
  if (!data) return null;

  const metrics = data.kpis.current;
  const quality = data.quality || { missing_delivery_timestamps: 0, carrier_before_purchase: 0 };
  return <>
    <PageHeader title="Operations & delivery" description="Find the friction between an order placed and a customer delighted." />
    <FilterBar />
    <div className="kpi-grid six">
      <KpiCard label="Delivered orders" value={number(metrics.delivered)} icon={PackageCheck} note="Orders marked delivered" definition="Count of orders with source status delivered." />
      <KpiCard label="Eligible deliveries" value={number(metrics.eligible_deliveries)} icon={ClipboardCheck} note="Both actual and estimated dates" definition="Delivered orders with both actual customer delivery and estimated delivery dates." />
      <KpiCard label="On-time deliveries" value={number(metrics.on_time_deliveries)} icon={Timer} note="Actual date on or before estimate" definition="Eligible deliveries where the actual customer delivery date is on or before the estimated calendar date." />
      <KpiCard label="On-time delivery rate" value={`${decimal(metrics.on_time_rate, 2)}%`} icon={Timer} note="On-time / eligible deliveries" definition="On-time deliveries divided by eligible deliveries; the validated full-dataset denominator is 96,470." />
      <KpiCard label="Delayed deliveries" value={number(metrics.delayed_deliveries)} icon={Clock3} note="Actual date after estimate" definition="Eligible deliveries that arrived after the estimated calendar date." />
      <KpiCard label="Average delivery duration" value={`${decimal(metrics.delivery_days)} days`} icon={Truck} note="Purchase to actual delivery" definition="Average valid elapsed days from purchase to actual customer delivery." />
    </div>
    <section className="data-quality-note" aria-label="Delivery timestamp coverage and source exceptions">
      <span className="data-quality-icon"><TriangleAlert size={18} /></span>
      <div><h2>Delivery timestamp coverage</h2><p>
        <strong>{number(quality.missing_delivery_timestamps)}</strong> delivered orders in this selection are missing an actual or estimated delivery timestamp and are excluded from on-time eligibility. <strong>{number(quality.carrier_before_purchase)}</strong> source records have a carrier timestamp earlier than purchase; they are retained, and this anomaly does not change measures based on the final customer delivery timestamp.
      </p></div>
    </section>
    {!Number(metrics.orders) ? <EmptyState /> : <>
      <div className="chart-grid equal">
        <Panel title="Delivery performance" subtitle="On-time and delayed orders by purchase month"><Chart label="Monthly on-time and delayed delivered orders" option={{ legend: { top: 0, right: 8, icon: 'circle', itemWidth: 8, textStyle: { fontSize: 11 } }, grid: { left: 12, right: 12, top: 40, bottom: 12, containLabel: true }, xAxis: { type: 'category', data: data.monthly.map(row => monthLabel(row.month)), axisLine: { show: false }, axisTick: { show: false } }, yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f0f2f5' } } }, series: [{ name: 'On time', type: 'bar', stack: 'orders', data: data.monthly.map(row => Number(row.on_time)), barMaxWidth: 20, itemStyle: { color: '#2563eb' } }, { name: 'Delayed', type: 'bar', stack: 'orders', data: data.monthly.map(row => Number(row.late_orders)), barMaxWidth: 20, itemStyle: { color: '#d97706', borderRadius: [3, 3, 0, 0] } }] }} /></Panel>
        <Panel title="Expected vs. actual delivery" subtitle="Average duration in days"><Chart label="Estimated and actual delivery duration by month" option={{ legend: { top: 0, right: 0, textStyle: { fontSize: 11 } }, grid: { left: 12, right: 12, top: 40, bottom: 12, containLabel: true }, xAxis: { type: 'category', data: data.monthly.map(row => monthLabel(row.month)), axisLine: { show: false }, axisTick: { show: false } }, yAxis: { type: 'value', name: 'Days', nameLocation: 'middle', nameGap: 34, splitLine: { lineStyle: { color: '#f0f2f5' } } }, tooltip: { trigger: 'axis', valueFormatter: (value: unknown) => `${decimal(value, 1)} days` }, series: [{ name: 'Estimated', type: 'line', data: data.monthly.map(row => row.estimated_days), smooth: true, showSymbol: false, lineStyle: { type: 'dashed', width: 2 }, itemStyle: { color: '#a3b4d1' } }, { name: 'Actual', type: 'line', data: data.monthly.map(row => row.actual_days), smooth: true, showSymbol: false, lineStyle: { width: 2.5 }, itemStyle: { color: '#2563eb' } }] }} /></Panel>
      </div>
      <div className="chart-grid three">
        <Panel title="Order status" subtitle="All selected orders"><Chart height={250} label="Order status distribution" option={{ tooltip: { trigger: 'item' }, legend: { bottom: 0, type: 'scroll', textStyle: { fontSize: 10 } }, series: [{ type: 'pie', radius: ['43%', '69%'], center: ['50%', '42%'], label: { show: false }, data: data.statuses.map(row => ({ name: title(row.status), value: Number(row.orders) })) }] }} /></Panel>
        <Panel title="Customer reviews" subtitle="Latest review per order"><Chart height={250} label="Review score distribution" option={{ xAxis: { type: 'category', data: data.reviews.distribution.map(row => `${row.score} ★`), axisLine: { show: false }, axisTick: { show: false } }, yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f0f2f5' } } }, series: [{ type: 'bar', name: 'Orders', data: data.reviews.distribution.map(row => Number(row.orders)), barMaxWidth: 30, itemStyle: { borderRadius: [4, 4, 0, 0] } }] }} /></Panel>
        <Panel title="Delivery & satisfaction" subtitle="Average review by delivery experience"><div className="experience-list">{data.reviews.experience.map(row => <div key={String(row.label)}><span className={`experience-icon ${row.label === 'On time' ? 'positive' : 'negative'}`}>{row.label === 'On time' ? <PackageCheck size={20} /> : <Clock3 size={20} />}</span><div><strong>{row.label}</strong><p>{number(row.orders)} reviewed orders</p></div><span className="experience-score">{decimal(row.review_score, 2)}<small>/ 5</small></span></div>)}</div><p className="panel-note">Observed association; this does not establish causation.</p></Panel>
      </div>
      <Panel title="Delivery by state" subtitle="Customer states · sorted by delivered-order volume"><div className="table-scroll"><table><thead><tr><th>State</th><th>Delivered orders</th><th>Eligible</th><th>Avg. delivery</th><th>On-time rate</th><th>Review score</th></tr></thead><tbody>{data.regions.map(row => <tr key={String(row.state)}><td><span className="state-code">{row.state}</span></td><td>{number(row.delivered)}</td><td>{number(row.eligible_deliveries || row.delivered)}</td><td>{decimal(row.delivery_days)} days</td><td><span className={`rate-pill ${Number(row.on_time_rate) >= 90 ? 'good' : 'warning'}`}>{decimal(row.on_time_rate)}%</span></td><td><span className="review-star">★</span> {decimal(row.review_score, 2)}</td></tr>)}</tbody></table></div></Panel>
      <Panel title="Seller delivery opportunities" subtitle="Lowest on-time rates · sellers with at least 10 delivered orders"><div className="table-scroll"><table><thead><tr><th>Seller identifier</th><th>State</th><th>Orders</th><th>Avg. duration</th><th>On time</th><th>Review</th></tr></thead><tbody>{data.sellers.map(row => <tr key={String(row.seller)}><td><code title={String(row.seller)}>{String(row.seller).slice(0, 16)}…</code></td><td>{row.state}</td><td>{number(row.orders)}</td><td>{decimal(row.delivery_days)} days</td><td>{decimal(row.on_time_rate)}%</td><td>{decimal(row.review_score, 2)}</td></tr>)}</tbody></table></div></Panel>
    </>}
  </>;
}

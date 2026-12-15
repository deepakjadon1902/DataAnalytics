import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Banknote, Ban, CalendarClock, CreditCard, Layers3, PackageCheck, ReceiptText, ShoppingBag, TrendingUp, Truck, ArrowRight } from 'lucide-react';
import { useAnalytics } from '../hooks/useAnalytics';
import type { SalesData } from '../types/analytics';
import { decimal, money, monthLabel, number, title } from '../utils/format';
import { PageHeader } from '../components/dashboard/PageHeader';
import { KpiCard } from '../components/dashboard/KpiCard';
import { Panel } from '../components/dashboard/Panel';
import { EmptyState, ErrorState, LoadingState } from '../components/dashboard/States';
import { Chart, palette } from '../components/charts/Chart';
import { FilterBar } from '../components/filters/Filters';

export function SalesPage({ overview = false }: { overview?: boolean }) {
  const { data, isPending, error, refetch } = useAnalytics<SalesData>('/dashboard/sales');
  const [metric, setMetric] = useState<'revenue' | 'orders'>('revenue');
  const location = useLocation();
  if (isPending) return <LoadingState />;
  if (error) return <ErrorState error={error} retry={() => void refetch()} />;
  if (!data) return null;

  const current = data.kpis.current;
  const previous = data.kpis.previous;
  const payments = data.payments || [];
  const categories = data.categories || [];
  const trends = data.trends || [];
  const statuses = data.statuses || [];
  const paid = payments.reduce((sum, row) => sum + Number(row.value), 0);
  const topCategory = categories[0];
  const bestMonth = trends.filter(row => Number(row.revenue) > 0).reduce<(typeof trends)[number] | undefined>(
    (best, row) => !best || Number(row.revenue) > Number(best.revenue) ? row : best,
    undefined,
  );
  const recentMonths = trends.slice(-2);
  const recentRevenueChange = recentMonths.length === 2 && Number(recentMonths[0].revenue) !== 0
    ? 100 * (Number(recentMonths[1].revenue) - Number(recentMonths[0].revenue)) / Number(recentMonths[0].revenue)
    : null;
  const mostUsedPayment = payments.reduce<(typeof payments)[number] | undefined>(
    (best, row) => !best || Number(row.orders) > Number(best.orders) ? row : best,
    undefined,
  );
  const cancellationPointChange = previous
    ? Number(current.cancellation_rate || 0) - Number(previous.cancellation_rate || 0)
    : null;

  const trendOption = {
    xAxis: {
      type: 'category' as const,
      data: trends.map(row => monthLabel(row.month)),
      boundaryGap: false,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { margin: 14 },
    },
    yAxis: {
      type: 'value' as const,
      splitNumber: 4,
      splitLine: { lineStyle: { color: '#f0f2f5', type: 'dashed' as const } },
      axisLabel: {
        formatter: (value: number) => metric === 'revenue'
          ? `R$${value >= 1000000 ? `${(value / 1000000).toFixed(1)}m` : `${(value / 1000).toFixed(0)}k`}`
          : number(value),
      },
    },
    tooltip: { trigger: 'axis' as const, valueFormatter: (value: unknown) => metric === 'revenue' ? money(value) : number(value) },
    series: [{
      name: metric === 'revenue' ? 'Revenue (BRL)' : 'Orders',
      type: 'line' as const,
      data: trends.map(row => Number(row[metric])),
      smooth: 0.2,
      symbol: 'circle',
      symbolSize: 5,
      showSymbol: false,
      lineStyle: { width: 2.5 },
      areaStyle: { color: 'rgba(37,99,235,.06)' },
    }],
  };

  return <>
    <PageHeader
      title={overview ? 'Business overview' : 'Sales analytics'}
      description={overview ? 'A clear view of your sales, customers, and business performance.' : 'Explore revenue trends, buying patterns, and category performance.'}
    />
    <FilterBar />
    <div className="kpi-grid six">
      <KpiCard label="Delivered revenue" value={money(current.revenue, true)} icon={Banknote} current={current.revenue} previous={previous?.revenue} note="Delivered merchandise · BRL" definition="Sum of item prices for delivered orders. Freight and profit are excluded." />
      <KpiCard label="Delivered orders" value={number(current.delivered)} icon={PackageCheck} current={current.delivered} previous={previous?.delivered} note="Orders marked delivered" definition="Count of orders with source status delivered." />
      <KpiCard label="Average order value" value={money(current.aov)} icon={ReceiptText} current={current.aov} previous={previous?.aov} note="Delivered merchandise per order" definition="Delivered merchandise revenue divided by delivered-order count." />
      <KpiCard label="Cancellation rate" value={`${decimal(current.cancellation_rate, 2)}%`} icon={Ban} current={current.cancellation_rate} previous={previous?.cancellation_rate} inverse note="Canceled / all orders" definition="Canceled orders divided by all selected orders." />
      <KpiCard label="Total customers" value={number(current.customers)} icon={ShoppingBag} note="Unique customer identities" definition="Distinct customer_unique_id values in the selected order cohort." />
      <KpiCard label="Average delivery time" value={`${decimal(current.delivery_days)} days`} icon={Truck} note="Purchase to customer delivery" definition="Average valid elapsed days from purchase to actual customer delivery." />
    </div>
    {!Number(current.orders) ? <EmptyState /> : <>
      <div className="chart-grid primary-chart-grid">
        <Panel
          title="Revenue overview"
          subtitle="Monthly performance by purchase date"
          action={<div className="segmented" role="group" aria-label="Revenue chart metric">
            <button className={metric === 'revenue' ? 'active' : ''} aria-pressed={metric === 'revenue'} onClick={() => setMetric('revenue')}>Revenue</button>
            <button className={metric === 'orders' ? 'active' : ''} aria-pressed={metric === 'orders'} onClick={() => setMetric('orders')}>Orders</button>
          </div>}
        >
          <div className="chart-summary"><strong>{metric === 'revenue' ? money(current.revenue) : number(current.orders)}</strong><span className="legend-label"><span className="legend-dot" />{metric === 'revenue' ? 'Delivered merchandise value' : 'All order statuses'}</span></div>
          <Chart option={trendOption} label={`Monthly ${metric}, ${trends.length} months. Total ${metric === 'revenue' ? money(current.revenue) : number(current.orders)}.`} height={260} />
        </Panel>
        <Panel title="Payment methods" subtitle="Share of delivered-order payment value">
          {payments.length ? <>
            <div className="donut-wrap"><Chart
              height={205}
              label={`Payment value ${money(paid)}. ${payments.map(row => `${title(row.method)}: ${money(row.value)}`).join(', ')}`}
              option={{
                tooltip: { trigger: 'item', formatter: '{b}: BRL {c} ({d}%)' },
                series: [{ type: 'pie', radius: ['64%', '83%'], center: ['50%', '50%'], label: { show: false }, itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 4 }, data: payments.map(row => ({ name: title(row.method), value: Number(row.value) })) }],
                graphic: [
                  { type: 'text', left: 'center', top: '40%', style: { text: money(paid, true), fontSize: 22, fontWeight: 600, fill: '#101828', fontFamily: 'Inter, sans-serif' } },
                  { type: 'text', left: 'center', top: '55%', style: { text: 'payment value', fontSize: 11, fill: '#667085' } },
                ],
              }}
            /></div>
            <div className="chart-legend">{payments.map((row, index) => <div key={String(row.method)}><span className="legend-dot" style={{ background: palette[index % palette.length] }} /><span>{title(row.method)}</span><strong>{paid ? decimal(100 * Number(row.value) / paid) : '0'}%</strong></div>)}</div>
          </> : <EmptyState text="No payments for delivered orders in this selection." />}
        </Panel>
      </div>
      <div className="chart-grid three">
        <Panel title="Order volume" subtitle="Monthly placed orders"><Chart label="Monthly order counts" option={{ xAxis: { type: 'category', data: trends.map(row => monthLabel(row.month)), axisLine: { show: false }, axisTick: { show: false } }, yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f0f2f5' } } }, series: [{ type: 'bar', name: 'Orders', data: trends.map(row => Number(row.orders)), barMaxWidth: 24, itemStyle: { borderRadius: [4, 4, 0, 0] } }] }} /></Panel>
        <Panel title="Revenue by category" subtitle="Top 8 · delivered merchandise value"><Chart label="Top categories by revenue in Brazilian real" option={{ tooltip: { trigger: 'axis', valueFormatter: (value: unknown) => money(value) }, grid: { left: 10, right: 40, top: 8, bottom: 4, containLabel: true }, xAxis: { type: 'value', axisLabel: { formatter: (value: number) => `${Math.round(value / 1000)}k` }, splitLine: { lineStyle: { color: '#f0f2f5' } } }, yAxis: { type: 'category', inverse: true, data: categories.slice(0, 8).map(row => title(row.category)), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { width: 125, overflow: 'truncate' } }, series: [{ type: 'bar', data: categories.slice(0, 8).map(row => Number(row.revenue)), barMaxWidth: 14, itemStyle: { borderRadius: [0, 4, 4, 0] } }] }} /></Panel>
        <Panel title="Order status" subtitle="All selected orders"><Chart height={270} label="Order status distribution" option={{ tooltip: { trigger: 'item' }, legend: { bottom: 0, type: 'scroll', textStyle: { fontSize: 10 } }, series: [{ type: 'pie', radius: ['43%', '69%'], center: ['50%', '42%'], label: { show: false }, data: statuses.map(row => ({ name: title(row.status), value: Number(row.orders) })) }] }} /></Panel>
      </div>
      {overview && <>
        <div className="insights-heading"><div><h2>Executive business insights</h2><p>Calculated from actual results in the selected order cohort.</p></div></div>
        <div className="insight-grid">
          <div className="insight-card"><span className="insight-icon blue"><CalendarClock size={18} /></span><div><h3>Best revenue month</h3><p><strong>{bestMonth ? monthLabel(bestMonth.month) : 'No delivered revenue'}</strong>{bestMonth ? ` · ${money(bestMonth.revenue)} delivered merchandise.` : ' for this selection.'}</p></div></div>
          <div className="insight-card"><span className="insight-icon teal"><Layers3 size={18} /></span><div><h3>Highest-revenue category</h3><p><strong>{topCategory ? title(topCategory.category) : 'No delivered category'}</strong>{topCategory ? ` · ${money(topCategory.revenue)} (${decimal(Number(current.revenue) ? 100 * Number(topCategory.revenue) / Number(current.revenue) : 0)}% of revenue).` : ' for this selection.'}</p></div></div>
          <div className="insight-card"><span className="insight-icon blue"><CreditCard size={18} /></span><div><h3>Most-used payment method</h3><p><strong>{mostUsedPayment ? title(mostUsedPayment.method) : 'No payment records'}</strong>{mostUsedPayment ? ` · used on ${number(mostUsedPayment.orders)} delivered orders.` : ' for this selection.'} Split-payment orders can appear under more than one method.</p></div></div>
          <div className="insight-card"><span className="insight-icon amber"><TrendingUp size={18} /></span><div><h3>Latest observed revenue movement</h3><p>{recentMonths.length === 2 ? <><strong>{recentRevenueChange === null ? 'No prior-month baseline' : `${recentRevenueChange >= 0 ? 'Up' : 'Down'} ${Math.abs(recentRevenueChange).toFixed(1)}%`}</strong>{recentRevenueChange === null ? ` · ${monthLabel(recentMonths[1].month)} compared with ${monthLabel(recentMonths[0].month)}.` : ` · ${monthLabel(recentMonths[1].month)} vs. ${monthLabel(recentMonths[0].month)}.`}</> : <><strong>Not enough observed months</strong> for a month-over-month comparison.</>} Monthly values can include incomplete boundary months.</p></div></div>
          <div className="insight-card"><span className="insight-icon amber"><Ban size={18} /></span><div><h3>Cancellation performance</h3><p><strong>{decimal(current.cancellation_rate, 2)}%</strong> of selected orders were canceled.{cancellationPointChange !== null ? ` ${cancellationPointChange > 0 ? 'Up' : cancellationPointChange < 0 ? 'Down' : 'Unchanged'} ${Math.abs(cancellationPointChange).toFixed(2)} percentage points vs. the prior interval.` : ' The denominator is all selected orders.'}</p></div></div>
        </div>
      </>}
      <Panel title="Top-performing categories" subtitle="Ranked by delivered merchandise value" action={overview ? <Link className="text-link" to={`/sales${location.search}`}>View sales analytics<ArrowRight size={14} /></Link> : <span className="small muted">{categories.length} categories</span>}>
        <div className="table-scroll"><table><thead><tr><th>Product category</th><th>Revenue</th><th>Orders</th><th>Units sold</th><th>Avg. review</th><th>Revenue share</th></tr></thead><tbody>{categories.slice(0, overview ? 6 : 10).map((row, index) => <tr key={String(row.category)}><td><span className="rank">{String(index + 1).padStart(2, '0')}</span><span className={`category-icon category-${index % 4}`}><Layers3 size={15} /></span><strong>{title(row.category)}</strong></td><td className="numeric">{money(row.revenue)}</td><td className="numeric">{number(row.orders)}</td><td className="numeric">{number(row.quantity)}</td><td><span className="review-star">★</span> {decimal(row.review_score)}</td><td><div className="share-cell"><div className="bar-track"><span style={{ width: `${Number(current.revenue) ? 100 * Number(row.revenue) / Number(current.revenue) : 0}%` }} /></div><span>{decimal(Number(current.revenue) ? 100 * Number(row.revenue) / Number(current.revenue) : 0)}%</span></div></td></tr>)}</tbody></table></div>
        <div className="panel-foot">Revenue excludes freight, canceled orders, and unavailable orders. All values are in Brazilian real (BRL).</div>
      </Panel>
    </>}
  </>;
}

import { useState } from 'react';
import { UsersRound, Repeat2, ShoppingBag, Banknote, ChevronLeft, ChevronRight, UserRound } from 'lucide-react';
import { useAnalytics, useFilters } from '../hooks/useAnalytics';
import type { CustomerData } from '../types/analytics';
import { PageHeader } from '../components/dashboard/PageHeader';
import { KpiCard } from '../components/dashboard/KpiCard';
import { Panel } from '../components/dashboard/Panel';
import { Chart } from '../components/charts/Chart';
import { FilterBar } from '../components/filters/Filters';
import { EmptyState, ErrorState, LoadingState } from '../components/dashboard/States';
import { Button } from '../components/ui/Button';
import { decimal, money, number, title } from '../utils/format';

type ProductSort = 'revenue' | 'quantity';

export function CustomersPage() {
  const [productSort, setProductSort] = useState<ProductSort>('revenue');
  const { data, isPending, error, refetch } = useAnalytics<CustomerData>('/dashboard/customers');
  const rankedProducts = useAnalytics<CustomerData['products']>('/products/performance', { productSort: 'quantity' }, productSort === 'quantity');
  const { params, setFilter } = useFilters();
  if (isPending) return <LoadingState />;
  if (error) return <ErrorState error={error} retry={() => void refetch()} />;
  if (!data) return null;

  const metrics = data.metrics;
  const products = productSort === 'quantity' ? rankedProducts.data : data.products;
  const productPage = products?.page ?? Number(params.get('page') || 1);
  const productLimit = products?.limit ?? 10;
  const productTotal = products?.total ?? 0;
  function changeProductSort(value: ProductSort) {
    setProductSort(value);
    if (params.has('page')) setFilter('page', '');
  }

  return <>
    <PageHeader title="Customers & products" description="Understand who buys, what they love, and what brings them back." />
    <FilterBar />
    <div className="kpi-grid five">
      <KpiCard label="Unique customers" value={number(metrics.customers)} icon={UsersRound} note="Delivered-order identities" definition="Distinct customer_unique_id values with delivered orders." />
      <KpiCard label="Repeat customers" value={number(metrics.repeat_customers)} icon={Repeat2} note="More than one delivered order" definition="Customers with at least two delivered orders in the selected cohort." />
      <KpiCard label="Repeat purchase rate" value={`${decimal(metrics.repeat_rate)}%`} icon={UserRound} note="Repeat customers / unique customers" definition="Repeat customers divided by all unique delivered customers." />
      <KpiCard label="Orders per customer" value={decimal(metrics.orders_per_customer, 2)} icon={ShoppingBag} note="Delivered orders per customer" definition="Delivered-order count divided by unique customer count." />
      <KpiCard label="Customer purchase value" value={money(metrics.revenue, true)} icon={Banknote} note="Observed value · not lifetime value" definition="Delivered merchandise value attributed to customers, not profit or lifetime value." />
    </div>
    {!Number(metrics.customers) ? <EmptyState /> : <>
      <div className="chart-grid equal">
        <Panel title="Customer segments" subtitle="RFM segments based on observed purchasing behavior"><Chart height={290} label={`Customer segments: ${data.segments.map(row => `${row.segment}, ${row.customers} customers`).join('; ')}`} option={{ tooltip: { trigger: 'item' }, legend: { bottom: 0, type: 'scroll', textStyle: { fontSize: 11, color: '#667085' } }, series: [{ type: 'pie', radius: ['45%', '70%'], center: ['50%', '43%'], label: { show: false }, itemStyle: { borderWidth: 3, borderColor: '#fff', borderRadius: 4 }, data: data.segments.map(row => ({ name: String(row.segment), value: Number(row.customers) })) }] }} /></Panel>
        <Panel title="Customer geography" subtitle="Top states by unique purchasing customers"><Chart height={290} label="Purchasing customers by Brazilian state" option={{ xAxis: { type: 'category', data: data.geography.slice(0, 10).map(row => String(row.state)), axisTick: { show: false }, axisLine: { show: false } }, yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f0f2f5' } } }, series: [{ name: 'Customers', type: 'bar', barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] }, data: data.geography.slice(0, 10).map(row => Number(row.customers)) }] }} /></Panel>
      </div>
      <div className="chart-grid equal">
        <Panel title="Segment value" subtitle="Observed revenue and recency · delivered orders"><div className="table-scroll"><table><thead><tr><th>Segment</th><th>Customers</th><th>Revenue</th><th>Recency</th></tr></thead><tbody>{data.segments.map(row => <tr key={String(row.segment)}><td><span className="segment-pill">{row.segment}</span></td><td>{number(row.customers)}</td><td>{money(row.revenue, true)}</td><td>{decimal(row.recency, 0)} days</td></tr>)}</tbody></table></div><div className="panel-foot">Recency uses the latest selected purchase date + 1 day. <a href="/documentation#rfm">Scoring methodology →</a></div></Panel>
        <Panel title="Purchase frequency" subtitle="How often customers placed delivered orders"><Chart height={270} label="Number of customers by purchase frequency" option={{ xAxis: { type: 'category', data: data.frequency.map(row => String(row.label)), axisLine: { show: false }, axisTick: { show: false } }, yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f0f2f5' } } }, series: [{ type: 'bar', name: 'Customers', barMaxWidth: 56, itemStyle: { borderRadius: [5, 5, 0, 0] }, data: data.frequency.map(row => Number(row.customers)) }] }} /></Panel>
      </div>
      <div className="chart-grid equal">
        <Panel title="Top customers by purchase value" subtitle="Observed delivered merchandise value"><div className="table-scroll"><table><thead><tr><th>Rank</th><th>Customer identity</th><th>State</th><th>Orders</th><th>Purchase value</th><th>Last purchase</th></tr></thead><tbody>{data.top.map(row => <tr key={String(row.customer_unique_id)}><td>{number(row.value_rank)}</td><td><code title={String(row.customer_unique_id)}>{String(row.customer_unique_id).slice(0, 14)}…</code></td><td><span className="state-code">{row.state}</span></td><td>{number(row.delivered_orders)}</td><td className="numeric">{money(row.monetary_value)}</td><td>{String(row.last_purchase)}</td></tr>)}</tbody></table></div></Panel>
        <Panel title="Category contribution" subtitle="Product demand and value"><div className="table-scroll"><table><thead><tr><th>Category</th><th>Revenue</th><th>Orders</th><th>Units</th><th>Avg. review</th></tr></thead><tbody>{data.categories.slice(0, 10).map(row => <tr key={String(row.category)}><td><strong>{title(row.category)}</strong></td><td>{money(row.revenue)}</td><td>{number(row.orders)}</td><td>{number(row.quantity)}</td><td><span className="review-star">★</span> {decimal(row.review_score)}</td></tr>)}</tbody></table></div></Panel>
      </div>
      <Panel
        title="Product performance"
        subtitle={`Top products by ${productSort === 'revenue' ? 'delivered revenue' : 'units sold'} · source IDs are anonymized`}
        action={<label className="ranking-control"><span>Rank by</span><select aria-label="Rank products by" value={productSort} onChange={event => changeProductSort(event.target.value as ProductSort)}><option value="revenue">Revenue</option><option value="quantity">Units sold</option></select></label>}
      >
        {rankedProducts.error && productSort === 'quantity' && <p role="alert" className="error-banner">{rankedProducts.error.message} <button className="text-link" onClick={() => void rankedProducts.refetch()}>Try again</button></p>}
        <div className="table-scroll"><table><thead><tr><th>Product identifier</th><th>Category</th><th>Revenue</th><th>Units sold</th><th>Order review</th></tr></thead><tbody>{rankedProducts.isPending && productSort === 'quantity' ? <tr><td colSpan={5} role="status">Updating product ranking…</td></tr> : products?.rows.length ? products.rows.map(row => <tr key={String(row.product)}><td><code title={String(row.product)}>{String(row.product).slice(0, 16)}…</code></td><td>{title(row.category)}</td><td className="numeric">{money(row.revenue)}</td><td>{number(row.quantity)}</td><td><span className="review-star">★</span> {decimal(row.review_score)}</td></tr>) : <tr><td colSpan={5}>No products for this selection.</td></tr>}</tbody></table></div>
        <div className="pagination"><span>{number(productTotal)} products · page {productPage} of {Math.max(1, Math.ceil(productTotal / productLimit))}</span><div><Button aria-label="Previous product page" disabled={productPage <= 1 || (productSort === 'quantity' && rankedProducts.isPending)} onClick={() => setFilter('page', String(productPage - 1))}><ChevronLeft size={15} /></Button><Button aria-label="Next product page" disabled={productPage * productLimit >= productTotal || (productSort === 'quantity' && rankedProducts.isPending)} onClick={() => setFilter('page', String(productPage + 1))}><ChevronRight size={15} /></Button></div></div>
      </Panel>
    </>}
  </>;
}

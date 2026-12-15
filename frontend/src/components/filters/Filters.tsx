import { useState } from 'react';
import { CalendarDays, ChevronDown, Filter, RotateCcw, X } from 'lucide-react';
import { useFilters, useMetadata } from '../../hooks/useAnalytics';
import { title } from '../../utils/format';
import { Button } from '../ui/Button';

export function DateFilter() {
  const { params, setParams } = useFilters();
  const { data } = useMetadata();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const selectedFrom = params.get('from') || data?.range?.min || '';
  const selectedTo = params.get('to') || data?.range?.max || '';
  const label = selectedFrom && selectedTo
    ? `${new Date(`${selectedFrom}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${new Date(`${selectedTo}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
    : 'All available dates';

  function apply(start: string, end: string) {
    if (start && end && start > end) {
      setError('Start date must be on or before the end date.');
      return;
    }
    const min = data?.range.min;
    const max = data?.range.max;
    const outsideRange = [start, end].some(value => value && min && max && (value < min || value > max));
    if (outsideRange) {
      setError(`Choose dates between ${min} and ${max}.`);
      return;
    }
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (start) next.set('from', start); else next.delete('from');
      if (end) next.set('to', end); else next.delete('to');
      next.delete('page');
      return next;
    });
    setOpen(false);
    setError('');
  }

  function applyYear(year: number) {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    apply(data?.range?.min && start < data.range.min ? data.range.min : start,
      data?.range?.max && end > data.range.max ? data.range.max : end);
  }

  return <div className="date-filter">
    <Button aria-expanded={open} aria-haspopup="dialog" onClick={() => {
      setFrom(selectedFrom);
      setTo(selectedTo);
      setError('');
      setOpen(!open);
    }}>
      <CalendarDays size={15} /><span>{label}</span><ChevronDown size={13} />
    </Button>
    {open && <div className="date-popover" role="dialog" aria-label="Purchase date range">
      <div className="popover-title">Purchase date range<Button variant="ghost" aria-label="Close date selector" onClick={() => setOpen(false)}><X size={15} /></Button></div>
      <div className="date-presets">
        <Button onClick={() => apply('', '')}>All time</Button>
        <Button disabled={!data} onClick={() => applyYear(2018)}>2018</Button>
        <Button disabled={!data} onClick={() => applyYear(2017)}>2017</Button>
      </div>
      <label>Start date<input type="date" min={data?.range.min} max={data?.range.max} value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label>End date<input type="date" min={data?.range.min} max={data?.range.max} value={to} onChange={event => setTo(event.target.value)} /></label>
      {error && <p role="alert" className="error-text">{error}</p>}
      <Button variant="primary" onClick={() => apply(from, to)}>Apply date range</Button>
      <p className="small muted">Olist is a historical dataset from 2016–2018.</p>
    </div>}
  </div>;
}

export function FilterBar() {
  const { params, setParams, setFilter } = useFilters();
  const { data } = useMetadata();
  const active = ['category', 'status', 'payment', 'state', 'region'].filter(key => params.has(key)).length
    + (params.has('from') || params.has('to') ? 1 : 0);
  const selectedState = params.get('state') || params.get('region') || '';

  function clearAll() {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      ['from', 'to', 'category', 'status', 'payment', 'state', 'region', 'page'].forEach(key => next.delete(key));
      return next;
    });
  }

  return <div className="filter-bar">
    <span className="filter-label"><Filter size={15} />Filters</span>
    <select aria-label="Product category" value={params.get('category') || ''} onChange={event => setFilter('category', event.target.value)}>
      <option value="">All categories</option>{data?.categories.map(category => <option key={category} value={category}>{title(category)}</option>)}
    </select>
    <select aria-label="Order status" value={params.get('status') || ''} onChange={event => setFilter('status', event.target.value)}>
      <option value="">All statuses</option>{data?.statuses.map(status => <option key={status} value={status}>{title(status)}</option>)}
    </select>
    <select aria-label="Payment method" value={params.get('payment') || ''} onChange={event => setFilter('payment', event.target.value)}>
      <option value="">All payments</option>{data?.payments.map(payment => <option key={payment} value={payment}>{title(payment)}</option>)}
    </select>
    <select aria-label="Customer state" value={selectedState} onChange={event => setFilter('state', event.target.value)}>
      <option value="">All states</option>{data?.regions.map(state => <option key={state} value={state}>{state}</option>)}
    </select>
    {active > 0 && <Button variant="ghost" aria-label="Clear all filters" onClick={clearAll}><RotateCcw size={13} />Clear all ({active})</Button>}
    <span className="filter-source"><span className="live-dot" />Olist dataset</span>
  </div>;
}

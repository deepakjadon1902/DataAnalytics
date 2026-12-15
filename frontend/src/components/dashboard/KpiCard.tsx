import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { pctChange } from '../../utils/format';
export function KpiCard({ label, value, icon: Icon, current, previous, note, inverse = false, definition }: {
  label: string; value: string; icon: LucideIcon; current?: unknown; previous?: unknown; note?: string; inverse?: boolean; definition?: string;
}) {
  const change = pctChange(current, previous), positive = change !== null && (inverse ? change <= 0 : change >= 0);
  const tooltip = definition || note || label;
  return <article className="kpi-card"><div className="kpi-label"><span className="kpi-label-text">{label}<button type="button" className="kpi-help" title={tooltip} aria-label={tooltip}>?</button></span><Icon size={16}/></div><div className="kpi-value">{value}</div><div className="kpi-foot">{change !== null ? <><span className={`change ${positive ? 'positive':'negative'}`}>{change>=0?<ArrowUpRight size={13}/>:<ArrowDownRight size={13}/>} {Math.abs(change).toFixed(1)}%</span><span>vs. previous period</span></> : <><Minus size={12}/><span>{note || 'Selected purchase period'}</span></>}</div></article>;
}

export const number = (v: unknown) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(v || 0));
export const money = (v: unknown, compact = false) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'BRL', notation: compact ? 'compact' : 'standard', minimumFractionDigits: compact ? 0 : 2, maximumFractionDigits: 2 }).format(Number(v || 0));
export const decimal = (v: unknown, digits = 1) => v === null || v === undefined ? '—' : Number(v).toFixed(digits);
export const title = (v: unknown) => String(v || 'Uncategorized').replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase());
export const monthLabel = (v: unknown) => new Date(String(v) + '-02T00:00:00').toLocaleDateString('en-US',{ month: 'short', year: '2-digit' });
export const pctChange = (now: unknown, previous: unknown) => previous === null || previous === undefined || Number(previous) === 0 ? null : 100 * (Number(now)-Number(previous))/Number(previous);

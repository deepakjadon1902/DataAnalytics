export type Row = Record<string, string | number | null>;
export interface Kpis { current: Row; previous: Row | null }
export interface Metadata {
  range: { min: string; max: string; orders: number };
  categories: string[]; statuses: string[]; payments: string[]; regions: string[];
  currency: string; source: string; database: string;
}
export interface SalesData { kpis: Kpis; trends: Row[]; categories: Row[]; payments: Row[]; statuses: Row[] }
export interface CustomerData {
  metrics: Row; frequency: Row[]; geography: Row[]; segments: Row[]; categories: Row[];
  top: Row[];
  products: { rows: Row[]; total: number; page: number; limit: number };
}
export interface OperationsData {
  kpis: Kpis; monthly: Row[]; regions: Row[]; statuses: Row[]; sellers: Row[];
  quality: { missing_delivery_timestamps: number; carrier_before_purchase: number };
  reviews: { distribution: Row[]; experience: Row[] };
}
export interface DataStatus {
  tables: Row[]; database: string; importsEnabled: boolean;
  timestampQuality: { missing_delivery_timestamps: number; carrier_before_purchase: number };
  importState: { status: string; step: string; error?: string };
  lastImport: { imported_at: string; source: string; report: {
    tables: { table: string; sourceRows: number; loadedRows: number; passed: boolean }[];
    validation: Record<string, number | string>; notes: string[];
  } } | null;
}
export interface SqlEntry { id: string; group: string; folder?: string; question: string; objective?: string; sql: string; concepts?: string[]; metricDefinitions?: string; outputColumns?: string[]; explanation: string; interpretation: string; limitations?: string }

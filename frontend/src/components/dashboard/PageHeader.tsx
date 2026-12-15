import { useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { useFilters } from '../../hooks/useAnalytics';
import { downloadOrders } from '../../services/client';
export function PageHeader({ title, description, exportable = true }: { title: string; description: string; exportable?: boolean }) {
  const { params } = useFilters(), [exporting,setExporting] = useState(false), [error,setError] = useState('');
  async function handleExport() { setExporting(true);setError('');try { await downloadOrders(params); } catch(e) { setError(e instanceof Error?e.message:'Export failed.'); } finally { setExporting(false); } }
  return <><div className="page-heading"><div><div className="eyebrow">YOUR BUSINESS, IN FOCUS</div><h1>{title}</h1><p>{description}</p></div>{exportable&&<Button onClick={handleExport} disabled={exporting}>{exporting?<LoaderCircle size={15} className="spin"/>:<Download size={15}/>}Export report</Button>}</div>{error&&<p role="alert" className="error-banner">{error}</p>}</>;
}

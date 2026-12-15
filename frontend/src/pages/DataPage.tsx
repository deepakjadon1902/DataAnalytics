import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, FileCheck2, CheckCircle2, RefreshCw, ExternalLink, ShieldCheck, Download, TriangleAlert } from 'lucide-react';
import { api } from '../services/client';
import type { DataStatus } from '../types/analytics';
import { number, title } from '../utils/format';
import { PageHeader } from '../components/dashboard/PageHeader';
import { Panel } from '../components/dashboard/Panel';
import { Button } from '../components/ui/Button';
import { LoadingState, ErrorState } from '../components/dashboard/States';

export function DataPage() {
  const client=useQueryClient(), [running,setRunning]=useState(false), [message,setMessage]=useState('');
  const {data,isPending,error,refetch}=useQuery({queryKey:['data-status'],queryFn:()=>api<DataStatus>('/data/status')});
  useQuery({queryKey:['import-progress',running],enabled:running,queryFn:async()=>{
    const progress=await api<{status:string;step:string;error?:string}>('/data/import-progress');
    setMessage(progress.error || progress.step);
    if(progress.status!=='running'){setRunning(false);void client.invalidateQueries();}
    return progress;
  },refetchInterval:1500});
  async function reimport(){setRunning(true);setMessage('Starting import…');try{await api('/data/import',undefined,{method:'POST'});}catch(e){setRunning(false);setMessage(e instanceof Error?e.message:'Import failed.');}}
  function downloadReport(){if(!data?.lastImport)return;const url=URL.createObjectURL(new Blob([JSON.stringify(data.lastImport.report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='olist-cleaning-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  if(isPending)return <LoadingState/>;
  if(error)return <ErrorState error={error} retry={()=>void refetch()}/>;
  if(!data)return null;
  const total=data.tables.reduce((a,r)=>a+Number(r.count),0),report=data.lastImport?.report;
  return <><PageHeader title="Data management" description="Know your source, validate your records, and trust your analysis." exportable={false}/>
    <div className="data-source-card"><div className="source-icon"><Database size={30}/></div><div><span className="source-tag">CONNECTED DATASET</span><h2>Brazilian E-Commerce by Olist</h2><p>Historical public marketplace data · 2016–2018 · Brazilian real (BRL)</p><a className="text-link" href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" target="_blank" rel="noreferrer">View dataset on Kaggle<ExternalLink size={13}/></a></div><span className="status-pill"><span className="live-dot"/> {total?'Data loaded':'Not imported'}</span></div>
    <div className="kpi-grid three-cards"><div className="kpi-card"><div className="kpi-label">Source tables<Database size={16}/></div><div className="kpi-value">{data.tables.length}</div><p className="small muted">Normalized relational schema</p></div><div className="kpi-card"><div className="kpi-label">Loaded records<FileCheck2 size={16}/></div><div className="kpi-value">{number(total)}</div><p className="small muted">All source records retained</p></div><div className="kpi-card"><div className="kpi-label">Reconciliation<ShieldCheck size={16}/></div><div className="kpi-value">{report?'Passed':'Pending'}</div><p className="small muted">Order counts and revenue totals</p></div></div>
    <Panel title="Source inventory" subtitle={`Database: ${data.database}`} action={<Button onClick={downloadReport} disabled={!report}><Download size={14}/>Cleaning report</Button>}><div className="table-scroll"><table><thead><tr><th>Table</th><th>Source rows</th><th>Loaded records</th><th>Validation</th></tr></thead><tbody>{data.tables.map(r=>{const source=report?.tables.find(t=>t.table===r.name);return <tr key={String(r.name)}><td><span className="table-icon"><Database size={14}/></span><strong>{title(r.name)}</strong></td><td>{source?number(source.sourceRows):'—'}</td><td>{number(r.count)}</td><td><span className="validation-status"><CheckCircle2 size={14}/>{source?.passed?'Passed':'Loaded'}</span></td></tr>;})}</tbody></table></div><div className="panel-foot">Untranslated product categories are added with their source names. All raw CSV files remain unchanged.</div></Panel>
    <section className="data-quality-note" aria-label="Timestamp coverage and source exceptions"><span className="data-quality-icon"><TriangleAlert size={18}/></span><div><h2>Timestamp coverage and source exceptions</h2><p><strong>{number(data.timestampQuality.missing_delivery_timestamps)}</strong> delivered orders are missing an actual or estimated delivery timestamp and are excluded from on-time eligibility. <strong>{number(data.timestampQuality.carrier_before_purchase)}</strong> records have a carrier timestamp earlier than purchase. The source rows are retained; delivery duration and on-time status use the final customer delivery timestamp.</p></div></section>
    <div className="chart-grid equal"><Panel title="Validation & cleaning" subtitle="Explicit rules, reproducible results"><ul className="check-list">{(report?.notes || ['Import the source dataset to generate a cleaning report.']).map(note=><li key={note}><CheckCircle2 size={16}/><span>{note}</span></li>)}</ul></Panel><Panel title="Import controls" subtitle="Controlled local data preparation"><p className="body-copy">Re-run the transactional importer against the original files in <code>backend/data/raw/</code>. A failed import rolls back and retains the previous dataset.</p><p className="small muted">Last import: {data.lastImport?new Date(data.lastImport.imported_at).toLocaleString():'Never'}</p><Button disabled={running||!data.importsEnabled} onClick={()=>void reimport()}><RefreshCw size={15} className={running?'spin':''}/>{running?'Importing…':'Re-import source data'}</Button>{message&&<p role="status" className="small import-message">{message}</p>}{!data.importsEnabled&&<p className="small muted">Production imports run as controlled deployment jobs.</p>}</Panel></div>
  </>;
}

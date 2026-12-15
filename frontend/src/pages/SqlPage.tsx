import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Code2, Play, Search, Clock3, Rows3 } from 'lucide-react';
import { api } from '../services/client';
import type { SqlEntry, Row } from '../types/analytics';
import { PageHeader } from '../components/dashboard/PageHeader';
import { Button } from '../components/ui/Button';
import { LoadingState, ErrorState } from '../components/dashboard/States';
import { title, number } from '../utils/format';

export function SqlPage() {
  const [selected,setSelected]=useState(''),[search,setSearch]=useState('');
  const catalog=useQuery({queryKey:['sql-catalog'],queryFn:()=>api<SqlEntry[]>('/insights/queries')});
  const entry=catalog.data?.find(q=>q.id===selected)||catalog.data?.[0];
  const result=useQuery({queryKey:['sql-result',entry?.id],queryFn:()=>api<{rows:Row[];durationMs:number;count:number}>('/insights/queries/'+entry!.id),enabled:!!entry});
  if(catalog.isPending)return <LoadingState/>;
  if(catalog.error)return <ErrorState error={catalog.error} retry={()=>void catalog.refetch()}/>;
  const groups=[...new Set(catalog.data?.map(q=>q.group))];
  return <><PageHeader title="SQL insights" description="25 real business questions. Transparent SQL. Answers from your database." exportable={false}/><div className="sql-workspace"><aside className="sql-sidebar"><div className="sql-search"><Search size={15}/><input aria-label="Search SQL analyses" placeholder="Find an analysis…" value={search} onChange={e=>setSearch(e.target.value)}/></div>{groups.map(group=>{const entries=catalog.data?.filter(q=>q.group===group&&q.question.toLowerCase().includes(search.toLowerCase()));return entries?.length?<div key={group}><h3>{group}</h3>{entries.map(q=><button key={q.id} className={entry?.id===q.id?'selected':''} onClick={()=>setSelected(q.id)}><Code2 size={14}/><span>{q.question}</span></button>)}</div>:null;})}</aside><div className="sql-main">{entry&&<><div className="sql-description"><span className="tag">{entry.group} analysis</span><h2>{entry.question}</h2><p>{entry.explanation}</p><p className="small muted">SQL insights use the full historical dataset. Dashboard filters do not apply here.</p></div><div className="code-panel"><div className="code-toolbar"><span><Code2 size={14}/>PostgreSQL</span><span className="small">Read-only analysis</span></div><pre><code>{entry.sql.split(/ (?=SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|LEFT JOIN|JOIN)/g).join('\n')}</code></pre></div><div className="query-actions"><span className="small muted">{result.data&&<><Clock3 size={13}/> {result.data.durationMs} ms <Rows3 size={13}/> {result.data.count} rows</>}</span><Button variant="primary" onClick={()=>void result.refetch()} disabled={result.isFetching}><Play size={14}/>{result.isFetching?'Running…':'Run analysis'}</Button></div>{result.error?<ErrorState error={result.error} retry={()=>void result.refetch()}/>:result.data&&<><div className="table-scroll sql-results"><table><thead><tr>{Object.keys(result.data.rows[0]||{}).map(key=><th key={key}>{title(key)}</th>)}</tr></thead><tbody>{result.data.rows.map((row,i)=><tr key={i}>{Object.values(row).map((value,j)=><td key={j}>{value===null?'—':typeof value==='number'?Number.isInteger(value)?number(value):value.toLocaleString('en-US',{maximumFractionDigits:2}):String(value)}</td>)}</tr>)}</tbody></table>{!result.data.count&&<p className="body-copy">No matching records for this analysis.</p>}</div><div className="interpretation"><strong>How to read this</strong><p>{entry.interpretation}</p></div></>}</>}</div></div></>;
}


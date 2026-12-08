'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AppHeader from '../../components/AppHeader';
import { useAuth } from '../../context/AuthContext';
import { API_BASE, apiRequest } from '../../lib/api';
const statuses=['new','open','pending','resolved','closed'];
const priorities=['urgent','high','medium','low'];
const shortId=value=>value?String(typeof value==='object'?value._id:value).slice(-7):'Unassigned';
function QueueContent(){
  const {user,token,ready}=useAuth(); const router=useRouter(); const path=usePathname(); const params=useSearchParams(); const queryString=params.toString(); const qc=useQueryClient();
  const [q,setQ]=useState(params.get('q')||''); const [status,setStatus]=useState(params.get('status')||''); const [priority,setPriority]=useState(params.get('priority')||''); const [category,setCategory]=useState(params.get('category')||''); const [archived,setArchived]=useState(params.get('archived')||''); const [assignee,setAssignee]=useState(params.get('assignee')||''); const [sort,setSort]=useState(params.get('sort')||'created');
  const [selected,setSelected]=useState([]); const [results,setResults]=useState(null); const [bulkError,setBulkError]=useState(''); const [agent,setAgent]=useState(''); const [exportError,setExportError]=useState(''); const [exporting,setExporting]=useState(false);
  useEffect(()=>{if(ready&&!user)router.replace('/login')},[ready,user,router]);
  useEffect(()=>{const p=new URLSearchParams(queryString);setQ(p.get('q')||'');setStatus(p.get('status')||'');setPriority(p.get('priority')||'');setCategory(p.get('category')||'');setArchived(p.get('archived')||'');setAssignee(p.get('assignee')||'');setSort(p.get('sort')||'created');setSelected([]);setResults(null)},[queryString]);
  const queue=useQuery({queryKey:['tickets',user?.id,queryString],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets${queryString?`?${queryString}`:''}`,{token})});
  const agents=useQuery({queryKey:['agents',user?.id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest('/users/agents',{token})});
  const agentEmails=useMemo(()=>new Map((agents.data?.agents||[]).map(a=>[String(a._id),a.email])),[agents.data?.agents]);
  const agentName=value=>{const id=String(typeof value==='object'?value?._id||'':value||'');return id?agentEmails.get(id)||shortId(id):'Unassigned'};
  const tickets=queue.data?.tickets||[];const total=queue.data?.total||0;const page=queue.data?.page||1;const pages=queue.data?.pages||0;const ids=useMemo(()=>tickets.map(t=>String(t._id)),[tickets]);const all=ids.length>0&&ids.every(id=>selected.includes(id));
  const bulk=useMutation({mutationFn:action=>apiRequest(`/tickets/bulk/${action}`,{method:'POST',token,body:action==='reassign'?{ticketIds:selected,assignee:agent}:{ticketIds:selected}}),onSuccess:data=>{setResults(data);setBulkError('');qc.invalidateQueries({queryKey:['tickets']})},onError:e=>setBulkError(e.message)});
  function apply(e){e.preventDefault();const p=new URLSearchParams();Object.entries({q,status,priority,category,archived,assignee,sort}).forEach(([k,v])=>v&&p.set(k,v));router.push(p.size?`${path}?${p}`:path)}
  function pageTo(n){const p=new URLSearchParams(queryString);if(n<=1)p.delete('page');else p.set('page',String(n));router.push(p.size?`${path}?${p}`:path)}
  function toggleAll(){setSelected(s=>all?s.filter(id=>!ids.includes(id)):[...new Set([...s,...ids])])}
  async function downloadCsv(){
    setExporting(true);setExportError('');
    try{
      const response=await fetch(`${API_BASE}/tickets/export.csv${queryString?`?${queryString}`:''}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
      if(!response.ok){const payload=await response.json().catch(()=>null);throw new Error(payload?.message||`Request failed (${response.status}).`)}
      const blob=await response.blob();const url=URL.createObjectURL(blob);const link=document.createElement('a');
      const filename=response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/i)?.[1]||'tickets.csv';
      link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
    }catch(error){setExportError(error.message)}finally{setExporting(false)}
  }
  if(!ready||!user)return <div className="loading">Loading workspace…</div>;
  return <div className="app-shell"><AppHeader/><main className="container">
    <div className="page-title"><div><div className="eyebrow">SUPPORT WORKSPACE</div><h1>Ticket queue</h1><p className="muted">Find the right conversation and keep it moving.</p></div><div className="queue-title-actions"><button className="button quiet" disabled={exporting} onClick={downloadCsv}>{exporting?'Exporting…':'Export CSV'}</button><Link className="button primary" href="/tickets/new">New ticket</Link><div className="total"><b>{total}</b><span>matching tickets</span></div></div></div>
    {exportError&&<div className="notice error" role="alert">{exportError}</div>}
    <section className="panel filters"><form className="filter-grid" onSubmit={apply}>
      <label className="search">Search tickets<input value={q} onChange={e=>setQ(e.target.value)} placeholder="Subject or description"/></label>
      <label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="">All priorities</option>{priorities.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Category<input value={category} onChange={e=>setCategory(e.target.value)} placeholder="Any category"/></label>
      <label className="archive-toggle"><input type="checkbox" checked={archived==='true'} onChange={e=>setArchived(e.target.checked?'true':'')}/> Show archived</label>
      <label>Assignee<select value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">All agents</option>{(agents.data?.agents||[]).map(a=><option key={a._id} value={a._id}>{a.email}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="created">Newest</option><option value="updated">Recently updated</option><option value="priority">Priority</option></select></label>
      <div className="filter-buttons"><button className="button primary">Apply filters</button><button className="button quiet" type="button" onClick={()=>router.push(path)}>Clear</button></div>
    </form></section>
    {user.role==='supervisor'&&<section className="bulk-bar"><span><b>{selected.length}</b> selected</span><div className="bulk-actions"><select aria-label="Reassign to agent" value={agent} onChange={e=>setAgent(e.target.value)}><option value="">Reassign to agent…</option>{(agents.data?.agents||[]).map(a=><option key={a._id} value={a._id}>{a.email}</option>)}</select><button className="button secondary" disabled={!selected.length||!agent||bulk.isPending} onClick={()=>{setResults(null);bulk.mutate('reassign')}}>Reassign</button><button className="button danger" disabled={!selected.length||bulk.isPending} onClick={()=>{setResults(null);bulk.mutate('close')}}>Close selected</button></div></section>}
    {bulkError&&<div className="notice error">{bulkError}</div>}
    {results&&<section className="panel results"><div className="result-heading"><b>Bulk action results</b><button className="text-button" onClick={()=>setResults(null)}>Dismiss</button></div>{results.map((r,i)=><div className="result" key={`${r.ticketId}-${i}`}><span className={r.ok?'dot good':'dot bad'}/><Link href={`/tickets/${r.ticketId}`}>Ticket {shortId(r.ticketId)}</Link><b>{r.ok?'Done':'Not changed'}</b><span className="reason">{r.reason||''}</span></div>)}</section>}
    <section className="panel table-panel"><div className="table-head"><h2>All tickets <small>{pages?`Page ${page} of ${pages}`:''}</small></h2><span className="live">● Live queue</span></div>
      {queue.isLoading?<div className="empty">Loading tickets…</div>:queue.isError?<div className="empty error-text">{queue.error.message}<button className="button quiet" onClick={()=>queue.refetch()}>Try again</button></div>:!tickets.length?<div className="empty"><b>No tickets match these filters</b><span>Try a broader search or clear a filter.</span></div>:<div className="table-scroll"><table><thead><tr><th><input aria-label="Select all on page" type="checkbox" checked={all} onChange={toggleAll}/></th><th>Ticket</th><th>Status</th><th>Priority</th><th>Category</th><th>Assignee</th><th>Updated</th></tr></thead><tbody>{tickets.map(t=><tr key={t._id}><td><input type="checkbox" aria-label={`Select ${t.subject}`} checked={selected.includes(String(t._id))} onChange={()=>setSelected(s=>s.includes(String(t._id))?s.filter(x=>x!==String(t._id)):[...s,String(t._id)])}/></td><td><Link className="ticket-link" href={`/tickets/${t._id}`}>{t.subject}</Link>{t.archived&&<small className="archived-tag">Archived</small>}<small className="description">{t.description}</small><small className="ticket-id">#{shortId(t._id)}</small></td><td><span className={`status status-${t.status}`}>{t.status}</span></td><td><span className={`priority priority-${t.priority}`}>● {t.priority}</span></td><td>{t.category}</td><td>{agentName(t.assignee)}</td><td>{new Date(t.updatedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</td></tr>)}</tbody></table></div>}
      <footer className="pagination"><span>{total?`Showing ${(page-1)*(queue.data?.limit||20)+1}–${Math.min(page*(queue.data?.limit||20),total)} of ${total}`:'No results'}</span><div><button className="button quiet small" disabled={page<=1} onClick={()=>pageTo(page-1)}>← Previous</button><button className="button quiet small" disabled={!pages||page>=pages} onClick={()=>pageTo(page+1)}>Next →</button></div></footer>
    </section>
  </main></div>
}
export default function QueuePage(){return <Suspense fallback={<div className="loading">Loading queue…</div>}><QueueContent/></Suspense>}


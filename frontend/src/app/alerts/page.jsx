'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AppHeader from '../../components/AppHeader';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
function duration(ms){const h=Math.floor(ms/3600000);const m=Math.floor((ms%3600000)/60000);return h?`${h}h ${m}m`:`${m}m`}
export default function AlertsPage(){
  const {user,token,ready}=useAuth();const router=useRouter();const qc=useQueryClient();const [error,setError]=useState('');
  useEffect(()=>{if(ready&&!user)router.replace('/login')},[ready,user,router]);
  const query=useQuery({queryKey:['alerts',user?.id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest('/tickets/alerts',{token}),refetchInterval:60000,refetchOnWindowFocus:true});
  const acknowledge=useMutation({mutationFn:id=>apiRequest(`/tickets/${id}/alerts/acknowledge`,{method:'POST',token}),onSuccess:()=>{setError('');qc.invalidateQueries({queryKey:['alerts']});qc.invalidateQueries({queryKey:['dashboard']})},onError:e=>setError(e.message)});
  if(!ready||!user)return <div className="loading">Loading workspace…</div>;
  const alerts=query.data?.alerts||[];
  return <div className="app-shell"><AppHeader/><main className="container alerts-page">
    <div className="page-title"><div><div className="eyebrow">SLA MONITORING</div><h1>Alerts</h1><p className="muted">Tickets approaching or past their first-response target.</p></div><div className="alert-total"><b>{query.data?.count??0}</b><span>active alerts</span></div></div>
    {error&&<div className="notice error" role="alert">{error}</div>}
    <section className="panel alert-panel"><div className="alert-panel-head"><div><h2>Response time alerts</h2><p className="muted">Calculated from each ticket’s live SLA clock.</p></div><button className="button quiet small" onClick={()=>query.refetch()}>↻ Refresh</button></div>
      {query.isLoading?<div className="empty">Checking response times…</div>:query.isError?<div className="empty error-text">{query.error.message}<button className="button quiet small" onClick={()=>query.refetch()}>Retry</button></div>:alerts.length===0?<div className="empty alert-empty"><span className="clear-mark">✓</span><b>You’re all caught up</b><span>No tickets are currently at risk or past their response target.</span></div>:<div className="alert-list">{alerts.map(alert=>{const canAcknowledge=user.role==='agent'&&String(alert.assignee)===String(user.id);const isBreached=alert.alertType==='breached';return <article className={`alert-row ${isBreached?'breached':'at-risk'}`} key={alert._id}>
        <div className="alert-symbol">{isBreached?'!':'◷'}</div><div className="alert-content"><div className="alert-topline"><span className={`alert-kind ${isBreached?'kind-breached':'kind-risk'}`}>{isBreached?'Response breached':'At risk soon'}</span><span className={`priority priority-${alert.priority}`}>{alert.priority} priority</span></div><Link className="alert-title" href={`/tickets/${alert._id}`}>{alert.subject}</Link><div className="alert-meta"><span>{alert.status}</span><i>·</i><span>{alert.category}</span><i>·</i><span>Requester: {alert.requester}</span></div><div className="sla-meter"><div><span>Elapsed</span><b>{duration(alert.slaElapsedMs)}</b></div><div><span>Target</span><b>{duration(alert.slaTargetMs)}</b></div><div className="sla-track"><i style={{width:`${Math.min(100,(alert.slaElapsedMs/alert.slaTargetMs)*100)}%`}}/></div></div></div>
        <div className="alert-action">{canAcknowledge?<button className="button quiet" disabled={acknowledge.isPending} onClick={()=>acknowledge.mutate(String(alert._id))}>{acknowledge.isPending&&acknowledge.variables===String(alert._id)?'Acknowledging…':'Acknowledge'}</button>:<small>{user.role==='agent'?'Assigned agent can acknowledge':'Agent acknowledgement required'}</small>}</div>
      </article>})}</div>}
    </section>
  </main></div>;
}

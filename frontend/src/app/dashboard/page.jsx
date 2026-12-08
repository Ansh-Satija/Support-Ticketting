'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import AppHeader from '../../components/AppHeader';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
const statusOrder=['new','open','pending','resolved','closed'];
const fmtDate=value=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});
export default function DashboardPage(){
  const {user,token,ready}=useAuth();const router=useRouter();
  useEffect(()=>{if(ready&&!user)router.replace('/login')},[ready,user,router]);
  const query=useQuery({queryKey:['dashboard',user?.id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest('/dashboard',{token}),refetchInterval:60000});
  if(!ready||!user)return <div className="loading">Loading workspace…</div>;
  if(query.isLoading)return <div className="app-shell"><AppHeader/><main className="container"><div className="loading">Loading dashboard…</div></main></div>;
  if(query.isError)return <div className="app-shell"><AppHeader/><main className="container"><div className="notice error">{query.error.message}<button className="button quiet small" onClick={()=>query.refetch()}>Retry</button></div></main></div>;
  const data=query.data||{};const series=data.resolvedPerWeek||[];const maxWeek=Math.max(1,...series.map(w=>w.count||0));const statusCounts=data.countsByStatus||{};const statusMax=Math.max(1,...Object.values(statusCounts));const agents=data.countsByAgent||[];const agentMax=Math.max(1,...agents.map(a=>a.ticketCount||0));
  return <div className="app-shell"><AppHeader/><main className="container dashboard-page">
    <div className="page-title"><div><div className="eyebrow">OVERVIEW</div><h1>Dashboard</h1><p className="muted">A quick read on the work moving through support.</p></div><button className="button quiet" onClick={()=>query.refetch()}>↻ Refresh</button></div>
    <section className="metric-grid">
      <article className="metric-card"><span className="metric-icon green">↗</span><small>Open tickets</small><strong>{data.open??0}</strong><span className="metric-foot">Currently being worked</span></article>
      <article className="metric-card"><span className="metric-icon amber">◷</span><small>Waiting on customer</small><strong>{data.pending??0}</strong><span className="metric-foot">Pending response</span></article>
      <article className="metric-card"><span className="metric-icon violet">✓</span><small>Resolved this week</small><strong>{data.resolvedThisWeek??0}</strong><span className="metric-foot">Since Monday</span></article>
      <article className="metric-card metric-alert"><span className="metric-icon red">!</span><small>Past response target</small><strong>{data.breaching??0}</strong><span className="metric-foot">Active tickets breached</span></article>
    </section>
    <section className="dashboard-grid">
      <article className="panel dash-card chart-card"><div className="dash-card-head"><div><div className="eyebrow">THROUGHPUT</div><h2>Resolved per week</h2><p className="muted">Resolution events over the last eight weeks</p></div><span className="chart-period">8 weeks</span></div>
        <div className="chart"><div className="chart-y"><span>{maxWeek}</span><span>{Math.ceil(maxWeek/2)}</span><span>0</span></div><div className="chart-bars">{series.map((week,index)=><div className="chart-column" key={`${week.weekStart}-${index}`} title={`${fmtDate(week.weekStart)}: ${week.count} resolved`}><span className="bar-value">{week.count||''}</span><div className="bar-track"><div className="bar" style={{height:`${Math.max(week.count?8:2,(week.count/maxWeek)*100)}%`}}/></div><small>{fmtDate(week.weekStart)}</small></div>)}</div></div>
      </article>
      <article className="panel dash-card"><div className="dash-card-head"><div><div className="eyebrow">QUEUE MIX</div><h2>Tickets by status</h2><p className="muted">Current unarchived queue</p></div></div><div className="breakdown-list">{statusOrder.map(status=>{const count=statusCounts[status]||0;return <div className="breakdown-row" key={status}><span className={`status status-${status}`}>{status}</span><div className="progress-track"><i className={`progress status-fill-${status}`} style={{width:`${(count/statusMax)*100}%`}}/></div><b>{count}</b></div>})}</div></article>
      <article className="panel dash-card agents-card"><div className="dash-card-head"><div><div className="eyebrow">OWNERSHIP</div><h2>Tickets by agent</h2><p className="muted">Current tickets by primary assignee</p></div></div>{agents.length?<div className="agent-list">{agents.map(agent=><div className="agent-row" key={String(agent.agentId)}><span className="agent-avatar">{agent.email?.[0]?.toUpperCase()||'A'}</span><div className="agent-info"><strong>{agent.email||`Agent …${String(agent.agentId).slice(-7)}`}</strong><div className="progress-track"><i className="progress agent-progress" style={{width:`${(agent.ticketCount/agentMax)*100}%`}}/></div></div><b>{agent.ticketCount}</b></div>)}</div>:<div className="empty-inline">No assigned tickets yet.</div>}</article>
      <article className="panel dash-card status-total-card"><div className="dash-card-head"><div><div className="eyebrow">QUEUE SNAPSHOT</div><h2>At a glance</h2><p className="muted">All active and completed tickets</p></div></div><div className="snapshot-total"><strong>{Object.values(statusCounts).reduce((sum,n)=>sum+(Number(n)||0),0)}</strong><span>tickets in your view</span></div><div className="snapshot-line"><span>Active alerts</span><strong>{data.breaching??0}</strong></div><div className="snapshot-line"><span>Resolved this week</span><strong>{data.resolvedThisWeek??0}</strong></div><button className="text-button snapshot-link" onClick={()=>router.push('/alerts')}>Review SLA alerts →</button></article>
    </section>
  </main></div>;
}

'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AppHeader from '../../../components/AppHeader';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';
const statuses=['new','open','pending','resolved','closed'];
const date=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'—';
const actorName=a=>!a?'Unknown user':typeof a==='string'?`User ${a.slice(-7)}`:a.email||`User ${String(a._id).slice(-7)}`;
function TicketDetail(){
  const {id}=useParams();const {user,token,ready}=useAuth();const router=useRouter();const qc=useQueryClient();
  const [body,setBody]=useState('');const [internal,setInternal]=useState(false);const [fromCustomer,setFromCustomer]=useState(false);const [nextStatus,setNextStatus]=useState('');const [error,setError]=useState('');const [notice,setNotice]=useState('');
  useEffect(()=>{if(ready&&!user)router.replace('/login')},[ready,user,router]);
  const ticketQ=useQuery({queryKey:['ticket',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}`,{token})});
  const repliesQ=useQuery({queryKey:['replies',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}/replies`,{token})});
  const timelineQ=useQuery({queryKey:['timeline',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}/timeline`,{token})});
  function refresh(){qc.invalidateQueries({queryKey:['tickets']});qc.invalidateQueries({queryKey:['ticket',id]});qc.invalidateQueries({queryKey:['replies',id]});qc.invalidateQueries({queryKey:['timeline',id]})}
  const statusM=useMutation({mutationFn:status=>apiRequest(`/tickets/${id}/status`,{method:'PATCH',token,body:{status}}),onSuccess:r=>{setError('');setNotice(`Status changed to ${r.ticket.status}.`);setNextStatus('');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const replyM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}/replies`,{method:'POST',token,body:{body,isInternal:internal,fromCustomer}}),onSuccess:()=>{setError('');setNotice('Reply added to the conversation.');setBody('');setFromCustomer(false);refresh()},onError:e=>{setNotice('');setError(e.message)}});  const restoreM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}/restore`,{method:'POST',token}),onSuccess:()=>{setError('');setNotice('Ticket restored to the active queue.');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  if(!ready||!user)return <div className="loading">Loading ticket…</div>;
  const ticket=ticketQ.data?.ticket;
  return <div className="app-shell"><AppHeader/><main className="container detail-container"><Link className="back-link" href="/tickets">← Back to queue</Link>
    {ticketQ.isLoading?<section className="panel empty">Loading ticket…</section>:ticketQ.isError?<section className="panel empty error-text">{ticketQ.error.message}<button className="button quiet" onClick={()=>ticketQ.refetch()}>Try again</button></section>:ticket&&<>
      <div className="detail-title"><div><div className="eyebrow">TICKET #{String(ticket._id).slice(-7)}</div><h1>{ticket.subject}</h1><p className="muted">Opened {date(ticket.createdAt)} · Requester {ticket.requester}</p></div><span className={`status status-${ticket.status}`}>{ticket.status}</span></div>
      {(error||notice)&&<div className={`notice ${error?'error':'success'}`} role="status">{error||notice}</div>}
      <div className="detail-grid"><div className="detail-main">
        <section className="panel card"><div className="eyebrow">DESCRIPTION</div><p className="ticket-description">{ticket.description}</p><div className="metadata"><div><small>Priority</small><b className={`priority priority-${ticket.priority}`}>● {ticket.priority}</b></div><div><small>Category</small><b>{ticket.category}</b></div><div><small>Assignee</small><b>{ticket.assignee?`…${String(ticket.assignee).slice(-7)}`:'Unassigned'}</b></div><div><small>Collaborators</small><b>{ticket.collaborators?.length||0}</b></div></div></section>
        <section className="panel card"><div className="section-head"><div><div className="eyebrow">CONVERSATION</div><h2>Replies <span className="count">{repliesQ.data?.replies?.length||0}</span></h2></div><button className="text-button" onClick={()=>repliesQ.refetch()}>Refresh</button></div>
          {repliesQ.isLoading?<p className="muted">Loading replies…</p>:repliesQ.isError?<p className="error-text">{repliesQ.error.message}</p>:repliesQ.data?.replies?.length?<div className="reply-list">{repliesQ.data.replies.map(r=><article className={`reply ${r.isInternal?'internal':''}`} key={r._id}><div className="reply-meta"><span className="reply-avatar">{actorName(r.author)[0]?.toUpperCase()}</span><div><b>{actorName(r.author)}</b><small>{date(r.createdAt)}</small></div>{r.fromCustomer&&<span className="customer-tag">Customer reply</span>}{r.isInternal&&<span className="internal-tag">Internal note</span>}</div><p>{r.body}</p></article>)}</div>:<div className="empty-inline">No replies yet. Add the first response below.</div>}
          {!ticket.archived&&<form className="composer" onSubmit={e=>{e.preventDefault();replyM.mutate()}}><label htmlFor="reply">Write a reply</label><textarea id="reply" value={body} onChange={e=>setBody(e.target.value)} rows="4" placeholder="Share an update or add an internal note…" required/><div className="composer-foot"><div className="reply-options"><label className="check-label customer-check"><input type="checkbox" checked={fromCustomer} disabled={internal} onChange={e=>setFromCustomer(e.target.checked)}/> Customer reply</label><label className="check-label"><input type="checkbox" checked={internal} onChange={e=>{setInternal(e.target.checked);if(e.target.checked)setFromCustomer(false)}}/> Internal note</label></div><button className="button primary" disabled={!body.trim()||replyM.isPending}>{replyM.isPending?'Sending…':'Send reply'}</button></div></form>}
        </section>
      </div><aside className="detail-side">
        <section className="panel card action-card">{ticket.archived?<><div className="eyebrow">ARCHIVED TICKET</div><h2>Restore ticket</h2><p className="muted">This ticket is read-only while archived.</p><button className="button primary full" disabled={restoreM.isPending} onClick={()=>restoreM.mutate()}>{restoreM.isPending?'Restoring…':'Restore to queue'}</button></>:<><div className="eyebrow">TICKET ACTIONS</div><h2>Update status</h2><p className="muted">The server checks each lifecycle transition.</p><form onSubmit={e=>{e.preventDefault();if(nextStatus)statusM.mutate(nextStatus)}}><label className="sr-only" htmlFor="status">New status</label><select id="status" value={nextStatus} onChange={e=>setNextStatus(e.target.value)}><option value="">Choose a status…</option>{statuses.filter(s=>s!==ticket.status).map(s=><option key={s} value={s}>{s}</option>)}</select><button className="button primary full" disabled={!nextStatus||statusM.isPending}>{statusM.isPending?'Updating…':'Update status'}</button></form></>}</section>
        <section className="panel card"><div className="eyebrow">AUDIT TRAIL</div><h2 className="timeline-heading">Timeline</h2>{timelineQ.isLoading?<p className="muted">Loading activity…</p>:timelineQ.isError?<p className="error-text">{timelineQ.error.message}</p>:timelineQ.data?.events?.length?<ol className="timeline">{timelineQ.data.events.map(ev=><li key={ev._id}><i className={`timeline-dot ${ev.type}`}/><div><b>{ev.type==='status_changed'?`Status: ${ev.from} → ${ev.to}`:ev.type==='reassigned'?'Ticket reassigned':ev.type==='reply_added'?(ev.meta?.isInternal?'Internal note added':'Reply added'):ev.type}</b><small>{actorName(ev.actor)} · {date(ev.createdAt)}</small>{ev.type==='reassigned'&&<small>{ev.from?`From …${String(ev.from).slice(-7)}`:'From unassigned'} → {ev.to?`…${String(ev.to).slice(-7)}`:'unassigned'}</small>}</div></li>)}</ol>:<div className="empty-inline">No activity recorded yet.</div>}<button className="text-button" onClick={()=>timelineQ.refetch()}>Refresh timeline</button></section>
      </aside></div>
    </>}
  </main></div>
}
export default function TicketDetailPage(){return <TicketDetail/>}



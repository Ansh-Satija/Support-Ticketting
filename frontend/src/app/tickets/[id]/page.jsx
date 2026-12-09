'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AppHeader from '../../../components/AppHeader';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';
const statuses=['new','open','pending','resolved','closed'];
const ticketEditFields=['subject','description','requester','category','priority'];
const date=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'—';
const duration=value=>{const minutes=Math.floor(Math.max(0,value)/60000);const days=Math.floor(minutes/1440);const hours=Math.floor((minutes%1440)/60);const rest=minutes%60;return days?`${days}d${hours?`${hours}h`:''}`:hours?`${hours}h${rest?`${rest}m`:''}`:`${rest}m`};
const actorName=a=>!a?'Unknown user':typeof a==='string'?`User ${a.slice(-7)}`:a.email||`User ${String(a._id).slice(-7)}`;
const agentName=(value,agents)=>{if(!value)return 'Unassigned';const id=String(typeof value==='object'?value?._id||'':value);return agents.find(agent=>String(agent._id)===id)?.email||(id?`…${id.slice(-7)}`:'Unassigned')};
function SlaClock({sla,updatedAt}){
  const [tick,setTick]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setTick(Date.now()),1000);return()=>clearInterval(timer)},[]);
  if(!sla)return <div className="sla-loading">Loading SLA clock…</div>;
  const liveDelta=sla.state==='running'?Math.max(0,tick-(updatedAt||tick)):0;
  const elapsed=sla.elapsed+liveDelta;
  const consumed=sla.reconstructedConsumedMs+liveDelta;
  const segments=(sla.segments||[]).map(segment=>({from:new Date(segment.from).getTime(),to:new Date(segment.to).getTime(),state:segment.state}));
  if(liveDelta&&segments.length&&segments.at(-1).state==='running')segments.at(-1).to+=liveDelta;
  const start=segments[0]?.from||tick;
  const end=Math.max(start,...segments.map(segment=>segment.to));
  const wall=Math.max(0,end-start);
  let run=0;let targetWall;
  for(const segment of segments){
    const length=Math.max(0,segment.to-segment.from);
    if(segment.state==='running'){
      if(targetWall===undefined&&run+length>=sla.target)targetWall=segment.from-start+(sla.target-run);
      run+=length;
    }
  }
  if(targetWall===undefined)targetWall=wall+Math.max(0,sla.target-consumed);
  const horizon=Math.max(1,wall,targetWall);
  const shownSegments=segments.map((segment,index)=>({...segment,key:index,width:Math.max(0,segment.to-segment.from)/horizon*100}));
  const remaining=Math.max(0,sla.target-elapsed);
  return <section className={`panel card sla-card verdict-${sla.verdict}`}>
    <div className="sla-card-head"><div><div className="eyebrow">SERVICE LEVEL</div><h2>SLA clock</h2></div><span className={`sla-verdict ${sla.verdict}`}>{sla.verdict.replace('_',' ')}</span></div>
    <div className="sla-time"><strong>{sla.verdict==='breached'?`${duration(elapsed-sla.target)} overdue`:duration(elapsed)}</strong><span>of {duration(sla.target)} target</span></div>
    <div className="sla-timeline" role="img" aria-label={`SLA history: ${shownSegments.map(segment=>segment.state).join(', ')}`}>
      {shownSegments.map(segment=><i key={segment.key} className={`sla-segment ${segment.state}`} style={{width:`${segment.width}%`}} title={`${segment.state}: ${duration(segment.to-segment.from)}`}/>)}
      <i className="sla-target-marker" style={{left:`${Math.min(100,Math.max(0,targetWall/horizon*100))}%`}} title="SLA target"/>
    </div>
    <div className="sla-legend"><span><i className="running-key"/>Clock running</span><span><i className="paused-key"/>Paused</span><span><i className="stopped-key"/>Stopped</span></div>
    <div className="sla-clock-foot"><span>{sla.verdict==='breached'?`Target exceeded · ${duration(elapsed-sla.target)} overdue`:sla.state==='running'?`${duration(remaining)} remaining`:`${sla.state==='paused'?'Clock paused':'Clock stopped'}`}</span>{sla.state==='paused'&&<b className="paused-badge">Paused: waiting on customer</b>}</div>
    <p className="sla-explanation">{sla.explanation}</p>
  </section>;
}
function TicketDetail(){
  const {id}=useParams();const {user,token,ready}=useAuth();const router=useRouter();const qc=useQueryClient();
  const [body,setBody]=useState('');const [replyType,setReplyType]=useState('reply');const [nextStatus,setNextStatus]=useState('');const [error,setError]=useState('');const [notice,setNotice]=useState('');
  const [editForm,setEditForm]=useState({subject:'',description:'',requester:'',category:'',priority:'medium'});const [assignee,setAssignee]=useState('');const [collaboratorToAdd,setCollaboratorToAdd]=useState('');
  useEffect(()=>{if(ready&&!user)router.replace('/login')},[ready,user,router]);
  const ticketQ=useQuery({queryKey:['ticket',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}`,{token})});
  const repliesQ=useQuery({queryKey:['replies',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}/replies`,{token})});
  const timelineQ=useQuery({queryKey:['timeline',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}/timeline`,{token})});
  const slaQ=useQuery({queryKey:['ticket-sla',id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest(`/tickets/${id}/sla`,{token}),refetchInterval:30000});
  const statusPreviewQ=useQuery({queryKey:['status-preview',id,nextStatus],enabled:ready&&!!user&&!!token&&!!nextStatus&&!ticketQ.data?.ticket?.archived,queryFn:()=>apiRequest(`/tickets/${id}/status/preview`,{method:'POST',token,body:{status:nextStatus}}),retry:false});
  const agentsQ=useQuery({queryKey:['agents',user?.id],enabled:ready&&!!user&&!!token,queryFn:()=>apiRequest('/users/agents',{token})});
  const agents=agentsQ.data?.agents||[];
  useEffect(()=>{const ticket=ticketQ.data?.ticket;if(ticket){setEditForm({subject:ticket.subject||'',description:ticket.description||'',requester:ticket.requester||'',category:ticket.category||'',priority:ticket.priority||'medium'});setAssignee(String(ticket.assignee?._id||ticket.assignee||''))}},[ticketQ.data?.ticket]);
  function refresh(){qc.invalidateQueries({queryKey:['tickets']});qc.invalidateQueries({queryKey:['ticket',id]});qc.invalidateQueries({queryKey:['replies',id]});qc.invalidateQueries({queryKey:['timeline',id]});qc.invalidateQueries({queryKey:['ticket-sla',id]});qc.invalidateQueries({queryKey:['status-preview',id]})}
  const statusM=useMutation({mutationFn:status=>apiRequest(`/tickets/${id}/status`,{method:'PATCH',token,body:{status}}),onSuccess:r=>{setError('');setNotice(`Status changed to ${r.ticket.status}.`);setNextStatus('');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const replyM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}/replies`,{method:'POST',token,body:{body,isInternal:replyType==='internal',fromCustomer:replyType==='customer'}}),onSuccess:()=>{setError('');setNotice('Reply added to the conversation.');setBody('');setReplyType('reply');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const editM=useMutation({mutationFn:()=>{const original=ticketQ.data?.ticket||{};const changedFields=Object.fromEntries(ticketEditFields.filter(field=>editForm[field]!==original[field]).map(field=>[field,editForm[field]]));return apiRequest(`/tickets/${id}`,{method:'PATCH',token,body:changedFields})},onSuccess:()=>{setError('');setNotice('Ticket details saved.');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const reassignM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}`,{method:'PATCH',token,body:{assignee:assignee||null}}),onSuccess:()=>{setError('');setNotice('Ticket reassigned.');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const addCollaboratorM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}/collaborators`,{method:'POST',token,body:{userId:collaboratorToAdd}}),onSuccess:()=>{setError('');setNotice('Collaborator added.');setCollaboratorToAdd('');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const removeCollaboratorM=useMutation({mutationFn:userId=>apiRequest(`/tickets/${id}/collaborators/${userId}`,{method:'DELETE',token}),onSuccess:()=>{setError('');setNotice('Collaborator removed.');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const archiveM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}/archive`,{method:'POST',token}),onSuccess:()=>{setError('');setNotice('Ticket archived.');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  const restoreM=useMutation({mutationFn:()=>apiRequest(`/tickets/${id}/restore`,{method:'POST',token}),onSuccess:()=>{setError('');setNotice('Ticket restored to the active queue.');refresh()},onError:e=>{setNotice('');setError(e.message)}});
  if(!ready||!user)return <div className="loading">Loading ticket…</div>;
  const ticket=ticketQ.data?.ticket;
  const hasEditChanges=Boolean(ticket&&ticketEditFields.some(field=>editForm[field]!==ticket[field]));
  return <div className="app-shell"><AppHeader/><main className="container detail-container"><Link className="back-link" href="/tickets">← Back to queue</Link>
    {ticketQ.isLoading?<section className="panel empty">Loading ticket…</section>:ticketQ.isError?<section className="panel empty error-text">{ticketQ.error.message}<button className="button quiet" onClick={()=>ticketQ.refetch()}>Try again</button></section>:ticket&&<>
      <div className="detail-title"><div><div className="eyebrow">TICKET #{String(ticket._id).slice(-7)}</div><h1>{ticket.subject}</h1><p className="muted">Opened {date(ticket.createdAt)} · Requester {ticket.requester}</p></div><span className={`status status-${ticket.status}`}>{ticket.status}</span></div>
      {(error||notice)&&<div className={`notice ${error?'error':'success'}`} role="status">{error||notice}</div>}
      {ticket.archived&&<div className="notice archived-notice" role="status">This ticket is archived and read-only. Restore it to edit details, reply, or change its status.</div>}
      {slaQ.isError?<div className="notice error" role="alert">{slaQ.error.message}</div>:<SlaClock sla={slaQ.data} updatedAt={slaQ.dataUpdatedAt}/>}
      <div className="detail-grid"><div className="detail-main">
        <section className="panel card"><div className="eyebrow">DESCRIPTION</div><p className="ticket-description">{ticket.description}</p><div className="metadata"><div><small>Priority</small><b className={`priority priority-${ticket.priority}`}>● {ticket.priority}</b></div><div><small>Category</small><b>{ticket.category}</b></div><div><small>Assignee</small><b>{agentName(ticket.assignee,agents)}</b></div><div><small>Collaborators</small><b className="collaborator-names">{ticket.collaborators?.length?ticket.collaborators.map(value=>agentName(value,agents)).join(', '):'None'}</b></div></div></section>
        <section className="panel card"><div className="eyebrow">TICKET DETAILS</div><h2 className="form-heading">Edit ticket</h2><form className="ticket-form" onSubmit={event=>{event.preventDefault();if(ticket.archived||!hasEditChanges)return;setError('');setNotice('');editM.mutate()}}><fieldset className="form-fieldset" disabled={ticket.archived}><div className="ticket-form-grid"><label className="form-wide">Subject<input value={editForm.subject} onChange={event=>setEditForm({...editForm,subject:event.target.value})} required/></label><label className="form-wide">Description<textarea value={editForm.description} onChange={event=>setEditForm({...editForm,description:event.target.value})} rows="5" required/></label><label>Requester<input value={editForm.requester} onChange={event=>setEditForm({...editForm,requester:event.target.value})} required/></label><label>Category<input value={editForm.category} onChange={event=>setEditForm({...editForm,category:event.target.value})} required/></label><label>Priority<select value={editForm.priority} onChange={event=>setEditForm({...editForm,priority:event.target.value})}><option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label></div><div className="ticket-form-actions"><button className="button primary" disabled={ticket.archived||editM.isPending||!hasEditChanges}>{editM.isPending?'Saving…':'Save changes'}</button></div></fieldset></form></section>
        <section className="panel card"><div className="section-head"><div><div className="eyebrow">CONVERSATION</div><h2>Replies <span className="count">{repliesQ.data?.replies?.length||0}</span></h2></div><button className="text-button" onClick={()=>repliesQ.refetch()}>Refresh</button></div>
          {repliesQ.isLoading?<p className="muted">Loading replies…</p>:repliesQ.isError?<p className="error-text">{repliesQ.error.message}</p>:repliesQ.data?.replies?.length?<div className="reply-list">{repliesQ.data.replies.map(r=><article className={`reply ${r.isInternal?'internal':''}`} key={r._id}><div className="reply-meta"><span className="reply-avatar">{actorName(r.author)[0]?.toUpperCase()}</span><div><b>{actorName(r.author)}</b><small>{date(r.createdAt)}</small></div>{r.fromCustomer&&<span className="customer-tag">Customer reply</span>}{r.isInternal&&<span className="internal-tag">Internal note</span>}</div><p>{r.body}</p></article>)}</div>:<div className="empty-inline">No replies yet. Add the first response below.</div>}
          <form className="composer" onSubmit={e=>{e.preventDefault();replyM.mutate()}}><label htmlFor="reply">Message</label><textarea id="reply" value={body} onChange={e=>setBody(e.target.value)} rows="4" placeholder="Write a message…" required disabled={ticket.archived}/><fieldset className="composer-types" disabled={ticket.archived}><legend>Message type</legend><label><input type="radio" name="replyType" value="internal" checked={replyType==='internal'} onChange={()=>setReplyType('internal')}/> Internal note</label><label><input type="radio" name="replyType" value="reply" checked={replyType==='reply'} onChange={()=>setReplyType('reply')}/> Reply to customer</label><label><input type="radio" name="replyType" value="customer" checked={replyType==='customer'} onChange={()=>setReplyType('customer')}/> Customer replied</label></fieldset><small className="composer-hint">“Customer replied” returns a Pending ticket to Open and resumes the SLA clock.</small><div className="composer-foot"><span className="muted">{replyType==='internal'?'Only your team can see this note.':replyType==='customer'?'Recording a message received from the customer.':'Visible to the customer.'}</span><button className="button primary" disabled={ticket.archived||!body.trim()||replyM.isPending}>{replyM.isPending?'Sending…':'Send message'}</button></div></form>
        </section>
      </div><aside className="detail-side">
        <section className="panel card action-card"><div className="eyebrow">{ticket.archived?'ARCHIVED TICKET':'TICKET ACTIONS'}</div><h2>Update status</h2>{ticket.archived&&<p className="muted">Restore this ticket before changing its status.</p>}<form onSubmit={e=>{e.preventDefault();if(nextStatus&&!ticket.archived&&statusPreviewQ.data?.ok)statusM.mutate(nextStatus)}}><label className="sr-only" htmlFor="status">New status</label><select id="status" value={nextStatus} disabled={ticket.archived} onChange={e=>setNextStatus(e.target.value)}><option value="">Choose a status…</option>{statuses.map(s=><option key={s} value={s}>{s}</option>)}</select>{nextStatus&&<div className={`status-preview ${statusPreviewQ.data?.ok?'allowed':'refused'}`} aria-live="polite">{statusPreviewQ.isLoading?'Checking with server…':statusPreviewQ.isError?statusPreviewQ.error.message:statusPreviewQ.data?.ok?`Allowed. SLA clock ${statusPreviewQ.data.clockEffect.action}.${statusPreviewQ.data.clockEffect.clearAlertAcknowledgement?' Alert acknowledgement will clear.':''}`:statusPreviewQ.data?.reason||'Status change refused.'}</div>}<button className="button primary full" disabled={ticket.archived||!nextStatus||statusM.isPending||statusPreviewQ.isLoading||statusPreviewQ.isError||!statusPreviewQ.data?.ok}>{statusM.isPending?'Updating…':'Update status'}</button></form>{ticket.archived?<button className="button primary full" disabled={restoreM.isPending} onClick={()=>restoreM.mutate()}>{restoreM.isPending?'Restoring…':'Restore to queue'}</button>:<button className="button danger full" disabled={archiveM.isPending} onClick={()=>archiveM.mutate()}>{archiveM.isPending?'Archiving…':'Archive ticket'}</button>}</section>
        {user.role==='supervisor'&&!ticket.archived&&<section className="panel card assignment-card"><div className="eyebrow">OWNERSHIP</div><h2>Assignment & collaborators</h2>{agentsQ.isError?<p className="error-text">{agentsQ.error.message}</p>:<>
          <form className="assignment-form" onSubmit={event=>{event.preventDefault();setError('');reassignM.mutate()}}><label htmlFor="assignee-select">Assigned agent</label><select id="assignee-select" value={assignee} onChange={event=>setAssignee(event.target.value)}><option value="">Unassigned</option>{agents.map(agent=><option key={agent._id} value={agent._id}>{agent.email}</option>)}</select><button className="button secondary full" disabled={reassignM.isPending||agentsQ.isLoading}>{reassignM.isPending?'Reassigning…':'Reassign ticket'}</button></form>
          <form className="assignment-form collaborator-form" onSubmit={event=>{event.preventDefault();setError('');addCollaboratorM.mutate()}}><label htmlFor="collaborator-select">Add collaborator</label><select id="collaborator-select" value={collaboratorToAdd} onChange={event=>setCollaboratorToAdd(event.target.value)}><option value="">Choose an agent…</option>{agents.map(agent=><option key={agent._id} value={agent._id}>{agent.email}</option>)}</select><button className="button secondary full" disabled={!collaboratorToAdd||addCollaboratorM.isPending}>{addCollaboratorM.isPending?'Adding…':'Add collaborator'}</button></form>
          <div className="collaborator-list"><b>Current collaborators</b>{ticket.collaborators?.length?ticket.collaborators.map(value=>{const collaboratorId=String(typeof value==='object'?value?._id||'':value);return <div className="collaborator-row" key={collaboratorId}><span>{agentName(value,agents)}</span><button className="text-button" disabled={removeCollaboratorM.isPending&&removeCollaboratorM.variables===collaboratorId} onClick={()=>removeCollaboratorM.mutate(collaboratorId)}>{removeCollaboratorM.isPending&&removeCollaboratorM.variables===collaboratorId?'Removing…':'Remove'}</button></div>}):<p className="muted">No collaborators yet.</p>}</div>
        </>}</section>}
        <section className="panel card"><div className="eyebrow">AUDIT TRAIL</div><h2 className="timeline-heading">Timeline</h2>{timelineQ.isLoading?<p className="muted">Loading activity…</p>:timelineQ.isError?<p className="error-text">{timelineQ.error.message}</p>:timelineQ.data?.events?.length?<ol className="timeline">{timelineQ.data.events.map(ev=><li key={ev._id}><i className={`timeline-dot ${ev.type}`}/><div><b>{ev.type==='status_changed'?`Status: ${ev.from} → ${ev.to}`:ev.type==='reassigned'?'Ticket reassigned':ev.type==='reply_added'?(ev.meta?.isInternal?'Internal note added':'Reply added'):ev.type}</b><small>{actorName(ev.actor)} · {date(ev.createdAt)}</small>{ev.type==='reassigned'&&<small>From {agentName(ev.from,agents)} → {agentName(ev.to,agents)}</small>}</div></li>)}</ol>:<div className="empty-inline">No activity recorded yet.</div>}<button className="text-button" onClick={()=>timelineQ.refetch()}>Refresh timeline</button></section>
      </aside></div>
    </>}
  </main></div>
}
export default function TicketDetailPage(){return <TicketDetail/>}



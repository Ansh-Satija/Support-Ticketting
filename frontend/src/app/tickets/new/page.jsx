'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AppHeader from '../../../components/AppHeader';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';

const initialForm = { subject: '', description: '', requester: '', category: '', priority: 'medium', assignee: '' };

export default function NewTicketPage() {
  const { user, token, ready } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');

  useEffect(() => {
    if (ready && !user) router.replace('/login');
  }, [ready, user, router]);

  const agents = useQuery({
    queryKey: ['agents', user?.id],
    enabled: ready && user?.role === 'supervisor' && !!token,
    queryFn: () => apiRequest('/users/agents', { token }),
  });

  const createTicket = useMutation({
    mutationFn: () => apiRequest('/tickets', {
      method: 'POST',
      token,
      body: {
        subject: form.subject,
        description: form.description,
        requester: form.requester,
        category: form.category,
        priority: form.priority,
        ...(user.role === 'supervisor' ? { assignee: form.assignee || null } : {}),
      },
    }),
    onSuccess: (result) => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      router.push(`/tickets/${result.ticket._id}`);
    },
    onError: (requestError) => setError(requestError.message),
  });

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  if (!ready || !user) return <div className="loading">Loading workspace…</div>;

  return <div className="app-shell"><AppHeader/><main className="container detail-container">
    <Link className="back-link" href="/tickets">← Back to queue</Link>
    <div className="page-title"><div><div className="eyebrow">SUPPORT WORKSPACE</div><h1>New ticket</h1><p className="muted">Create a support request and route it to the right agent.</p></div></div>
    {error&&<div className="notice error" role="alert">{error}</div>}
    {user.role==='supervisor'&&agents.isError&&<div className="notice error" role="alert">{agents.error.message}</div>}
    <form className="panel card ticket-form" onSubmit={event=>{event.preventDefault();setError('');createTicket.mutate()}}>
      <div className="ticket-form-grid">
        <label className="form-wide">Subject<input name="subject" value={form.subject} onChange={updateField}/></label>
        <label className="form-wide">Description<textarea name="description" value={form.description} onChange={updateField} rows="6"/></label>
        <label>Requester<input name="requester" value={form.requester} onChange={updateField}/></label>
        <label>Category<input name="category" value={form.category} onChange={updateField}/></label>
        <label>Priority<select name="priority" value={form.priority} onChange={updateField}><option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
        {user.role==='supervisor'&&<label>Assignee<select name="assignee" value={form.assignee} onChange={updateField}><option value="">Unassigned</option>{(agents.data?.agents||[]).map(agent=><option key={agent._id} value={agent._id}>{agent.email}</option>)}</select></label>}
      </div>
      <div className="ticket-form-actions"><Link className="button quiet" href="/tickets">Cancel</Link><button className="button primary" disabled={createTicket.isPending||(user.role==='supervisor'&&agents.isLoading)}>{createTicket.isPending?'Creating…':'Create ticket'}</button></div>
    </form>
  </main></div>;
}

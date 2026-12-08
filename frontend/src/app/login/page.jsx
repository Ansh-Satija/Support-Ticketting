'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
export default function LoginPage() {
  const { user, ready, login } = useAuth(); const router = useRouter();
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  useEffect(()=>{ if(ready && user) router.replace('/dashboard'); },[ready,user,router]);
  async function submit(event) { event.preventDefault(); setError(''); setBusy(true); try { await login(email,password); router.replace('/dashboard'); } catch(e) { setError(e.message); } finally { setBusy(false); } }
  return <main className="login-shell"><aside className="login-aside"><div className="brand inverse"><span className="brand-mark">S</span>Support<span className="brand-light">desk</span></div><div><div className="eyebrow light">CUSTOMER SUPPORT, IN SYNC</div><h1>Every request.<br/>One clear next step.</h1><p>A shared workspace for thoughtful, timely support.</p></div><small>A calmer way to work through the queue.</small></aside><section className="login-panel"><form className="login-card" onSubmit={submit}><div className="eyebrow">WELCOME BACK</div><h2>Sign in to your workspace</h2><p className="muted">Use your work email and password to continue.</p><label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com" required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" required/></label>{error&&<div className="notice error" role="alert">{error}</div>}<button className="button primary wide" disabled={busy||!ready}>{busy?'Signing in…':'Sign in'} <span>→</span></button><small className="muted">Need access? Ask your workspace supervisor.</small></form></section></main>;
}


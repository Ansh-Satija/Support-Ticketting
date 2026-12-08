'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
export default function AppHeader() {
  const { user, token, ready, logout } = useAuth(); const router = useRouter(); const path = usePathname();
  const alerts = useQuery({ queryKey: ['alerts', user?.id], enabled: ready && !!user && !!token, queryFn: () => apiRequest('/tickets/alerts', { token }), refetchInterval: 60000, refetchOnWindowFocus: true });
  const links = [['/dashboard','Dashboard'],['/tickets','Queue'],['/alerts','Alerts']];
  return <header className="app-header"><Link className="brand" href="/dashboard"><span className="brand-mark">S</span>Support<span className="brand-light">desk</span></Link><nav className="main-nav">{links.map(([href,label])=><Link className={`nav-link ${path===href?'active':''}`} href={href} key={href}>{label}{href==='/alerts'&&!!alerts.data?.count&&<span className="nav-badge" aria-label={`${alerts.data.count} active alerts`}>{alerts.data.count>99?'99+':alerts.data.count}</span>}</Link>)}</nav><div className="header-user"><span className="user-avatar">{user?.email?.[0]?.toUpperCase()}</span><span className="user-details"><b>{user?.email}</b><small>{user?.role}</small></span><button className="button quiet small" onClick={()=>{logout();router.replace('/login')}}>Sign out</button></div></header>;
}

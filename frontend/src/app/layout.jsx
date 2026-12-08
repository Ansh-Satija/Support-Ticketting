import './globals.css';
import Providers from './providers';
export const metadata = { title: 'Supportdesk — Ticketing', description: 'Shared support ticket queue' };
export default function RootLayout({ children }) { return <html lang="en"><body><Providers>{children}</Providers></body></html>; }

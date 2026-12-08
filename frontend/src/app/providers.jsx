'use client';
import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../context/AuthContext';
export default function Providers({ children }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15000, retry: 1 } } }));
  return <AuthProvider><QueryClientProvider client={client}>{children}</QueryClientProvider></AuthProvider>;
}

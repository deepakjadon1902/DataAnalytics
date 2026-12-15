import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/DashboardApp';
import './styles/dashboard.css';
import './styles/visual-quality.css';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const root = document.getElementById('root');
if (!root) throw new Error('Application root element is missing.');
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 300000, retry: 1, refetchOnWindowFocus: false } } });

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><App /></BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/client';
import type { Metadata } from '../types/analytics';
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const setFilter = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(key,value); else next.delete(key);
    if (key === 'state') next.delete('region');
    if (key === 'region') next.delete('state');
    if (key !== 'page') next.delete('page');
    return next;
  });
  return { params, setParams, setFilter };
}
export function useMetadata() { return useQuery({ queryKey: ['metadata'], queryFn: ({ signal }) => api<Metadata>('/metadata/filters', undefined, { signal }) }); }
export function useAnalytics<T>(path: string, extraParams?: Record<string, string>, enabled = true) {
  const { params } = useFilters();
  const requestParams = new URLSearchParams(params);
  for (const [key, value] of Object.entries(extraParams || {})) requestParams.set(key, value);
  const query = requestParams.toString();
  return useQuery({ queryKey: [path, query], queryFn: ({ signal }) => api<T>(path, requestParams, { signal }), enabled });
}

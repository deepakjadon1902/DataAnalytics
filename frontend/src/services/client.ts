import { z } from 'zod';
export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const envelope = z.object({ success: z.boolean(), data: z.unknown().optional(), error: z.object({ message: z.string() }).optional() });
export async function api<T>(path: string, params?: URLSearchParams, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}${params?.size ? '?' + params.toString() : ''}`, {
    ...init, headers: { Accept: 'application/json', ...init?.headers }, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
  });
  let body: z.infer<typeof envelope>;
  try { body = envelope.parse(await response.json()); }
  catch { throw new Error('The API returned an unreadable response. Check that the backend is available.'); }
  if (!response.ok || !body.success) throw new Error(body.error?.message || `Request failed (HTTP ${response.status}).`);
  return body.data as T;
}
export async function downloadOrders(params: URLSearchParams) {
  const response = await fetch(`${apiBaseUrl}/export/orders?${params}`, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error('The report could not be exported.');
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a'); link.href = url; link.download = 'ecommerce-orders.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

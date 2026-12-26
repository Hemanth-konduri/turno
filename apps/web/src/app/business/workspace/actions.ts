'use server';

import { session, upstream } from '@/lib/portal-server';
import { revalidatePath } from 'next/cache';

export async function advance(id: string, expectedStatus: string) {
  const s = await session('business');
  if (!s?.businessId) return 'Sign in again to continue.';
  const status = new Map([
    ['scheduled', 'checked_in'], ['checked_in', 'in_progress'], ['in_progress', 'completed'],
  ]).get(expectedStatus);
  if (!status || !/^[a-f0-9-]{36}$/i.test(id)) return 'Invalid appointment.';
  const r = await upstream(
    '/businesses/' + s.businessId + '/appointments/' + id + '/transition',
    'business', 'POST', JSON.stringify({ status, expectedStatus }),
  );
  revalidatePath('/business/workspace');
  if (r.status === 409) return (await r.json()).message || 'Check the latest appointment status.';
  return r.ok ? '' : 'Could not update this booking. Check your permissions and try again.';
}

export async function saveDirectory(data: Record<string, unknown>): Promise<{error?: string; token?: string}> {
  const s = await session('business');
  if (!s?.businessId) return {error: 'Sign in again to continue.'};
  const invite = data.record === 'invite';
  const payload = invite ? { email: data.email, roleCode: data.role, branchId: data.branch || undefined } : data;
  const response = await upstream('/businesses/' + s.businessId + (invite ? '/staff/invite' : '/manage'),
    'business', 'POST', JSON.stringify(payload));
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return {error: response.status < 500 && typeof result.message === 'string'
    ? result.message : 'Could not save. Check your entries and try again.'};
  revalidatePath('/business/workspace');
  return invite ? {token: result.inviteToken} : {};
}

'use server';

import { session, upstream } from '@/lib/portal-server';
import { clinicRequest } from './clinic-actions';

export async function salonRequest(
  branch: string,
  action: string,
  data: Record<string, string>,
) {
  if (action === 'transition') return clinicRequest(branch, action, data);
  const s = await session('business');
  if (!s?.businessId) return { error: 'Sign in to continue.' };
  const r = await upstream(
    '/businesses/' + s.businessId + '/salon/desk',
    'business',
    'POST',
    JSON.stringify({ ...data, branch, action }),
  );
  const result = await r.json().catch(() => null);
  if (!r.ok)
    return {
      error:
        r.status < 500 && typeof result?.message === 'string'
          ? result.message
          : 'Could not complete this salon request.',
    };
  return { data: result };
}

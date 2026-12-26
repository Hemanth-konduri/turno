'use server';
import { session, upstream } from '@/lib/portal-server';

export async function gymRequest(
  branch: string,
  action: string,
  data: Record<string, string>,
) {
  const s = await session('business');
  if (!s?.businessId) return { error: 'Sign in to continue.' };
  const r = await upstream(
    '/businesses/' + s.businessId + '/gym/desk',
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
          : 'Could not complete this gym request.',
    };
  return { data: result };
}

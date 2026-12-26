'use server';

import { session, upstream } from '@/lib/portal-server';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function clinicRequest(
  branch: string,
  action: string,
  data: Record<string, string>,
) {
  const s = await session('business');
  if (!s?.businessId || !uuid.test(branch))
    return { error: 'Choose a branch or sign in again.' };
  const base = '/businesses/' + s.businessId;
  let path = base + '/clinic';
  let body: Record<string, string> = { ...data, branch, action };
  if (action === 'slots' || action === 'book') {
    if (!uuid.test(data.doctor) || !uuid.test(data.service))
      return { error: 'Select a doctor and service.' };
    const selection = {
      branchId: branch,
      providerId: data.doctor,
      serviceId: data.service,
    };
    if (action === 'slots') {
      const query = new URLSearchParams({
        ...selection,
        date: data.date,
        includeWalkinReserved: 'true',
      });
      path = '/marketplace/providers/' + data.doctor + '/slots?' + query;
    } else {
      path = base + '/appointments';
      body = {
        ...selection,
        customerName: data.name,
        customerPhone: data.phone,
        source: data.source === 'phone' ? 'phone' : 'reception',
        startsAt: data.start,
        reason: data.reason,
      };
    }
  }
  if (action === 'transition') {
    if (
      !uuid.test(data.visit) ||
      ![
        'checked_in',
        'in_progress',
        'completed',
        'cancelled',
        'no_show',
      ].includes(data.status)
    )
      return { error: 'Invalid appointment action.' };
    path = base + '/appointments/' + data.visit + '/transition';
    body = {
      status: data.status,
      expectedStatus: data.expected,
      reason: data.reason,
    };
  }
  const r =
    action === 'slots'
      ? await upstream(path, 'business')
      : await upstream(path, 'business', 'POST', JSON.stringify(body));
  const result = await r.json().catch(() => null);
  if (!r.ok)
    return {
      error:
        r.status < 500 && typeof result?.message === 'string'
          ? result.message
          : 'Could not complete this clinic request.',
    };
  if (action === 'book' || action === 'transition')
    return { data: { saved: true } };
  return { data: result };
}

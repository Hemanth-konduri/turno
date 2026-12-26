'use server';

import { session, upstream } from '@/lib/portal-server';

export async function openCheckout(planCode: string): Promise<
  { error: string } | { keyId: string; orderId: string; amount: number; currency: string }
> {
  const user = await session('business');
  if (!user?.businessId) return { error: 'Sign in to the business workspace first.' };
  try {
    const response = await upstream('/businesses/' + user.businessId + '/billing/checkout', 'business', 'POST', JSON.stringify({ planCode }));
    const data = await response.json();
    if (!response.ok) return {
      error: response.status < 500 && typeof data.message === 'string' ? data.message : 'Could not start checkout.',
    };
    return data;
  } catch {
    return { error: 'Could not reach the billing server. Try again.' };
  }
}

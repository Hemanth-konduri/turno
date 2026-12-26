import { redirect } from 'next/navigation';
import { CustomerPortalShell } from '@/components/customer/CustomerPortalShell';
import type {
  CustomerAccountSummary,
  CustomerSupportTicket,
  NotificationPreference,
} from '@/components/customer/types';
import { session, upstream } from '@/lib/portal-server';

export default async function Page() {
  const user = await session('customer');
  if (!user) redirect('/login?next=/account');

  const [places, accountRes, prefsRes, ticketsRes] = await Promise.all([
    fetch(
      (process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000') +
        '/marketplace/businesses',
      { cache: 'no-store', signal: AbortSignal.timeout(3500) },
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    upstream('/me/account', 'customer'),
    upstream('/me/notification-preferences', 'customer').catch(() => null),
    upstream('/support/tickets', 'customer').catch(() => null),
  ]);

  if (!accountRes.ok) {
    throw new Error('Could not load your customer account.');
  }

  const [account, preferences, tickets] = await Promise.all([
    accountRes.json() as Promise<CustomerAccountSummary>,
    prefsRes?.ok
      ? (prefsRes.json() as Promise<NotificationPreference[]>)
      : Promise.resolve(null),
    ticketsRes?.ok
      ? (ticketsRes.json() as Promise<CustomerSupportTicket[]>)
      : Promise.resolve(null),
  ]);

  return (
    <CustomerPortalShell
      places={Array.isArray(places) ? places : null}
      initialUser={user}
      initialAccount={account}
      initialPreferences={preferences}
      initialTickets={tickets}
    />
  );
}

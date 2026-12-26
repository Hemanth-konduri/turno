import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { session, upstream } from '@/lib/portal-server';
import { Billing, type BillingData } from './Billing';

export default async function BillingPage() {
  const user = await session('business');
  if (!user?.businessId) redirect('/business/login');
  const response = await upstream('/businesses/' + user.businessId + '/billing', 'business');
  if (response.status === 401) redirect('/business/login');
  if (response.status === 403 || response.status === 404) notFound();
  if (!response.ok) throw new Error('Business billing is unavailable.');
  const billing: BillingData = await response.json();
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-neutral-950 sm:px-8">
      <header className="mb-6 border-b pb-5">
        <Link href="/business/workspace" className="text-sm underline">Back to workspace</Link>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">Billing</h1>
        <p className="mt-2 text-neutral-600">Manage your Turno plan, renew your subscription, and review payment history.</p>
      </header>
      <Billing data={billing} />
    </main>
  );
}

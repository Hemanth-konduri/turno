import { notFound } from 'next/navigation';
import type { BusinessPublicProfileDto } from '@turno/shared';
import { BusinessStorefront } from '@/components/customer/BusinessStorefront';
import type {
  CustomerAccountSummary,
  CustomerDependent,
} from '@/components/customer/types';
import { session, upstream } from '@/lib/portal-server';

export const dynamic = 'force-dynamic';

export default async function BookBusinessPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const apiBase = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';

  const profileRes = await fetch(
    `${apiBase}/marketplace/businesses/${encodeURIComponent(slug)}`,
    { cache: 'no-store' },
  );
  if (profileRes.status === 404) notFound();
  if (!profileRes.ok) {
    throw new Error('Could not load business profile.');
  }
  const business = (await profileRes.json()) as BusinessPublicProfileDto;

  const user = await session('customer');
  let dependents: CustomerDependent[] = [];
  if (user) {
    const accRes = await upstream('/me/account', 'customer').catch(() => null);
    if (accRes?.ok) {
      const acc = (await accRes.json()) as CustomerAccountSummary;
      dependents = acc.dependents ?? [];
    }
  }

  return (
    <BusinessStorefront
      business={business}
      user={user}
      dependents={dependents}
    />
  );
}

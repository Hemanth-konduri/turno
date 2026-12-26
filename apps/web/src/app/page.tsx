import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { BusinessPublicProfileDto } from '@turno/shared';
import { publicOrigin, session } from '@/lib/portal-server';
import { BusinessStorefront } from '@/components/customer/BusinessStorefront';
import { CustomerLandingPage } from '@/components/customer/CustomerLandingPage';
import type { MarketplaceBusinessCard } from '@/components/customer/ExploreDirectory';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const host = (await headers()).get('host');
  const publicUrl = publicOrigin();
  const api = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';

  if (host && host !== new URL(publicUrl).host) {
    const mapped = await fetch(
      api + '/marketplace/resolve-host?host=' + encodeURIComponent(host),
      { cache: 'no-store' },
    );
    if (mapped.status === 404) notFound();
    if (!mapped.ok) throw new Error('Website lookup unavailable.');
    const tenant = await mapped.json();
    const profile = await fetch(
      api + '/marketplace/businesses/' + encodeURIComponent(tenant.slug),
      { cache: 'no-store' },
    );
    if (!profile.ok) notFound();
    const business = (await profile.json()) as BusinessPublicProfileDto;
    return (
      <BusinessStorefront
        business={business}
        user={null}
        dependents={[]}
        loginOrigin={publicUrl}
        customHostMode
      />
    );
  }

  const user = await session('customer');
  let directoryAvailable = false;
  let initialBusinesses: MarketplaceBusinessCard[] = [];
  try {
    const res = await fetch(`${api}/marketplace/businesses`, {
      cache: 'no-store',
    });
    if (res.ok) {
      initialBusinesses = (await res.json()) as MarketplaceBusinessCard[];
      directoryAvailable = true;
    }
  } catch {
    /* API unreachable; renders clean empty state. */
  }

  return (
    <CustomerLandingPage
      user={user}
      initialBusinesses={initialBusinesses}
      directoryAvailable={directoryAvailable}
    />
  );
}

import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { BusinessPublicProfileDto } from '@turno/shared';
import { publicOrigin, session } from '@/lib/portal-server';
import { TenantWebsite, websiteTheme } from '@/components/business/TenantWebsite';
import { CustomerLandingPage } from '@/components/customer/CustomerLandingPage';
import type { MarketplaceBusinessCard } from '@/components/customer/ExploreDirectory';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const requestHeaders = await headers();
  const host = requestHeaders.get('host');
  const publicUrl = publicOrigin();
  const api = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';

  const publicHost = new URL(publicUrl).host;
  const hostName = host?.split(':')[0].toLowerCase() ?? '';
  const isPlatformPreviewOrLocal =
    !host ||
    host === publicHost ||
    hostName === 'localhost' ||
    hostName === '127.0.0.1' ||
    hostName === process.env.VERCEL_PROJECT_PRODUCTION_URL?.toLowerCase() ||
    hostName === process.env.VERCEL_URL?.toLowerCase() ||
    hostName.endsWith('.vercel.app');

  if (!isPlatformPreviewOrLocal && host) {
    const edgeProof = requestHeaders.get('x-turno-domain-edge');
    const mapped = await fetch(
      api + '/marketplace/resolve-host?host=' + encodeURIComponent(host),
      { cache: 'no-store', headers: edgeProof ? { 'x-turno-domain-edge': edgeProof } : undefined },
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
    const defaultBranch = business.branches[0];
    return <TenantWebsite
      data={{
        name: business.name,
        category: business.categoryCode,
        tagline: business.tagline,
        coverUrl: business.coverUrl,
        logoUrl: business.logoUrl,
        location: [defaultBranch?.addressLine1, defaultBranch?.city].filter(Boolean).join(', '),
        contactPhone: business.contactPhone,
        services: business.services.map((service) => service.name),
        people: business.providers.map((provider) => provider.displayName),
        plans: business.membershipPlans?.map((plan) => plan.name) ?? [],
      }}
      theme={websiteTheme(business.brand.website)}
      bookingUrl={publicUrl + '/book/' + encodeURIComponent(business.slug)}
    />;
  }

  let user = null;
  try {
    user = await session('customer');
  } catch {
    /* Render API cold-starting or unreachable; render guest landing cleanly. */
  }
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

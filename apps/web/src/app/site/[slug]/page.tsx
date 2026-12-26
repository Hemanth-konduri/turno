import { notFound } from 'next/navigation';
import type { BusinessPublicProfileDto } from '@turno/shared';
import { TenantWebsite, websiteTheme } from '@/components/business/TenantWebsite';

export default async function SitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const api = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';
  const response = await fetch(api + '/marketplace/businesses/' + encodeURIComponent(slug), { cache: 'no-store' });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('The business website is unavailable.');
  const business: BusinessPublicProfileDto = await response.json();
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
      bookingUrl={'/book/' + encodeURIComponent(business.slug)}
    />;
}

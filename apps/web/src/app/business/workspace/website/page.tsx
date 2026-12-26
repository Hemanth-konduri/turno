import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { BusinessDomainDto, BusinessPublicProfileDto } from '@turno/shared';
import { session, upstream } from '@/lib/portal-server';
import { websiteTheme } from '@/components/business/TenantWebsite';
import { WebsiteEditor } from './WebsiteEditor';

export default async function WebsitePage() {
  const user = await session('business');
  if (!user?.businessId) redirect('/business/login');
  const base = '/businesses/' + user.businessId;
  const dashboard = await upstream(base + '/dashboard', 'business');
  if (!dashboard.ok) throw new Error('Could not load the website workspace.');
  const { business } = await dashboard.json();
  if (!business.is_owner) redirect('/business/workspace');
  const [publicProfile, domainsResponse] = await Promise.all([
    upstream(base + '/website/' + encodeURIComponent(business.slug), 'business'),
    upstream(base + '/domains', 'business'),
  ]);
  if (!publicProfile.ok || !domainsResponse.ok) throw new Error('Could not load the business website.');
  const profile: BusinessPublicProfileDto = await publicProfile.json();
  const domains: BusinessDomainDto[] = await domainsResponse.json();
  const branch = profile.branches[0];
  const published = business.settings?.websitePublished !== false;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 text-[#121212] sm:px-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div><Link href="/business/workspace" className="text-sm underline">Back to workspace</Link>
          <h1 className="mt-3 text-4xl font-bold tracking-tight">Website</h1></div>
        {published && <Link href={'/site/' + encodeURIComponent(profile.slug)} className="rounded-lg border bg-white px-4 py-3">Open saved website</Link>}
      </header>
      <WebsiteEditor key={profile.id} published={published} initial={websiteTheme(profile.brand.website)} domains={domains}
        target={process.env.CUSTOM_DOMAIN_CNAME_TARGET ?? ''}
        customTls={process.env.CUSTOM_DOMAIN_TLS_ENABLED === 'true'}
        platformTls={process.env.PLATFORM_WILDCARD_TLS_READY === 'true'}
        data={{
          name: profile.name, category: profile.categoryCode, tagline: profile.tagline,
          coverUrl: profile.coverUrl, logoUrl: profile.logoUrl, contactPhone: profile.contactPhone,
          location: [branch?.addressLine1, branch?.city].filter(Boolean).join(', '),
          services: profile.services.map((service) => service.name),
          people: profile.providers.map((provider) => provider.displayName),
          plans: profile.membershipPlans?.map((plan) => plan.name) ?? [],
        }}
      />
    </main>
  );
}

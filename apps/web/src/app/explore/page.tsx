import {
  ExploreDirectory,
  type MarketplaceBusinessCard,
} from '@/components/customer/ExploreDirectory';
import { session } from '@/lib/portal-server';

export const dynamic = 'force-dynamic';

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [
      k,
      Array.isArray(v) ? v[0] : v,
    ]),
  );
  let offline = true;
  const user = await session('customer');
  const apiBase = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';

  let businesses: MarketplaceBusinessCard[] = [];
  try {
    const res = await fetch(`${apiBase}/marketplace/businesses`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        businesses = data;
        offline = false;
      }
    }
  } catch {
    /* API unavailable during build-time prerender or offline check; shows clean empty fallback. */
  }

  return (
    <ExploreDirectory
      user={user}
      businesses={businesses}
      params={params}
      offline={offline}
    />
  );
}

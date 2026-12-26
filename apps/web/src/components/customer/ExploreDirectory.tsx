'use client';
import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  MapPin,
  Star,
  ArrowRight,
  CalendarDays,
  Heart,
} from 'lucide-react';
import { type CustomerSessionUser, formatMoney, todayIstInput } from './types';
import type { BusinessPublicProfileDto, AvailableSlotDto } from '@turno/shared';
import { MarketHeader, Photo, Save, useSaved, categories } from './Marketplace';
import { recentPlaces } from './recent-places';
export interface MarketplaceBusinessCard {
  id: string;
  categoryCode: 'hospital' | 'salon' | 'gym';
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  newRank?: number | null;
  trendingRank?: number | null;
  cities: string[];
  minConsultationFeeMinor: number | null;
  serviceNames?: string[];
  specializations: string[];
}

type Place = MarketplaceBusinessCard;
type Match = {
  branch: string;
  service: string;
  provider: string;
  time: string;
};
async function available(
  p: Place,
  date: string,
  city: string,
  term: string,
  signal: AbortSignal,
) {
  async function get<T>(path: string): Promise<T> {
    const res = await fetch('/api/portal/customer/marketplace/' + path, {
      signal,
      cache: 'no-store',
    });
    if (!res.ok) throw Error();
    return res.json();
  }
  const profile = await get<BusinessPublicProfileDto>(
    'businesses/' + encodeURIComponent(p.slug),
  );
  const relevant = profile.services.filter((s) =>
    s.name.toLowerCase().includes(term),
  );
  let failed = false;
  for (const b of profile.branches) {
    if (city !== 'all' && b.city.toLowerCase() !== city.toLowerCase()) continue;
    for (const svc of relevant.length ? relevant : profile.services) {
      if (svc.branchIds?.length && !svc.branchIds.includes(b.id)) continue;
      for (const provider of profile.providers) {
        if (provider.branchIds.length && !provider.branchIds.includes(b.id))
          continue;
        const skills = profile.providerServices?.filter(
          (s) => s.providerId === provider.id,
        );
        if (skills?.length && !skills.some((s) => s.serviceId === svc.id))
          continue;
        const args = new URLSearchParams({
          date,
          branchId: b.id,
          serviceId: svc.id,
        });
        try {
          const result = await get<
            AvailableSlotDto[] | { slots: AvailableSlotDto[] }
          >('providers/' + provider.id + '/slots?' + args);
          const slot = (Array.isArray(result) ? result : result.slots).find(
            (s) => s.available && Date.parse(s.startsAt) > Date.now(),
          );
          if (slot)
            return {
              branch: b.id,
              service: svc.id,
              provider: provider.id,
              time: slot.localTime,
            };
        } catch {
          if (signal.aborted) return null;
          failed = true;
        }
      }
    }
  }
  if (failed) throw Error();
  return null;
}
export function ExploreDirectory({
  user,
  businesses,
  params,
  offline,
}: {
  user: CustomerSessionUser | null;
  businesses: Place[];
  params: Record<string, string | undefined>;
  offline: boolean;
}) {
  const [q, search] = useState(params.q || ''),
    [city, locate] = useState(params.city || 'all'),
    [cat, choose] = useState(params.category || 'all'),
    [rating, rate] = useState(params.rating || ''),
    [price, limit] = useState(params.price || ''),
    [sort, order] = useState(params.sort || 'top'),
    [view, switchView] = useState(params.view || 'all'),
    [date, day] = useState(params.date || '');
  const saved = useSaved(!!user);
  const [recent, historyIds] = useState<string[]>([]);
  useEffect(() => {
    historyIds(recentPlaces());
  }, []);
  const cities = [...new Set(businesses.flatMap((b) => b.cities))].sort();
  const query = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = businesses.filter(
      (p) =>
        (cat === 'all' || p.categoryCode === cat) &&
        (city === 'all' ||
          p.cities.some((c) => c.toLowerCase() === city.toLowerCase())) &&
        (!price ||
          (p.minConsultationFeeMinor != null &&
            p.minConsultationFeeMinor <= Number(price) * 100)) &&
        p.ratingAvg >= Number(rating) &&
        (view === 'saved'
          ? saved.ids.includes(p.id)
          : view === 'recent'
            ? recent.includes(p.id)
            : true) &&
        [
          p.name,
          p.tagline,
          p.description,
          categories[p.categoryCode],
          p.categoryCode,
          ...p.cities,
          ...p.specializations,
          ...(p.serviceNames || []),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query),
    );
    const rank = (p: Place) =>
      sort === 'price'
        ? (p.minConsultationFeeMinor ?? Infinity)
        : sort === 'new'
          ? (p.newRank ?? Infinity)
          : sort === 'trending'
            ? (p.trendingRank ?? Infinity)
            : view === 'recent'
              ? recent.indexOf(p.id)
              : view === 'saved'
                ? saved.ids.indexOf(p.id)
                : -p.ratingAvg;
    return list.sort((a, b) => rank(a) - rank(b));
  }, [
    businesses,
    cat,
    city,
    price,
    rating,
    view,
    saved.ids,
    recent,
    query,
    sort,
  ]);
  const [matches, setMatches] = useState<
    Record<string, Match | null | 'error'>
  >({});
  useEffect(() => {
    const next = new URLSearchParams();
    Object.entries({
      q,
      city,
      category: cat,
      rating,
      price,
      sort,
      view,
      date,
    }).forEach(([k, v]) => {
      if (
        v &&
        !(v === 'all' && ['city', 'category', 'view'].includes(k)) &&
        !(k === 'sort' && v === 'top')
      )
        next.set(k, v);
    });
    history.replaceState(
      history.state,
      '',
      location.pathname + (next.size ? '?' + next : ''),
    );
  }, [q, city, cat, rating, price, sort, view, date]);
  useEffect(() => {
    setMatches({});
    if (!date) return;
    const abort = new AbortController();
    let index = 0;
    async function work() {
      while (index < filtered.length && !abort.signal.aborted) {
        const p = filtered[index++];
        const match = await available(p, date, city, query, abort.signal).catch(
          () => 'error' as const,
        );
        if (!abort.signal.aborted)
          setMatches((prev) => ({ ...prev, [p.id]: match }));
      }
    }
    const handle = setTimeout(() => {
      void work();
      void work();
    }, 380);
    return () => {
      abort.abort();
      clearTimeout(handle);
    };
  }, [date, filtered, city, query]);
  const results = date
    ? filtered.filter((p) => matches[p.id] && matches[p.id] !== 'error')
    : filtered;
  const checking = date && filtered.some((p) => !(p.id in matches));
  function clear() {
    search('');
    choose('all');
    locate('all');
    rate('');
    limit('');
    day('');
    order('top');
  }
  return (
    <div className="mk">
      <MarketHeader signed={!!user} />
      <main className="mk-wrap">
        <section className="mk-banner">
          <div>
            <small>Turno marketplace</small>
            <h1>Explore places.</h1>
            <div className="mk-search">
              <Search size={21} />
              <input
                type="search"
                aria-label="Search places or services"
                placeholder="Find a service"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <MapPin size={18} />
              <select
                value={city}
                onChange={(e) => locate(e.target.value)}
                aria-label="City"
              >
                <option value="all">All cities</option>
                {[
                  ...new Set([...cities, ...(city === 'all' ? [] : [city])]),
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <img src="/images/turno-customer.png" alt="" />
        </section>
        <div className="mk-cats">
          {Object.entries(categories).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={cat === key}
              onClick={() => choose(cat === key ? 'all' : key)}
            >
              <Photo category={key as Place['categoryCode']} />
              <span>{label}</span>
              <ArrowRight size={18} />
            </button>
          ))}
        </div>
        <div className="mk-tabs">
          {[
            ['all', 'All places'],
            ['recent', 'Recently viewed'],
            ['saved', 'Saved'],
          ].map(([v, label]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => switchView(v)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mk-filters">
          <select
            aria-label="Minimum rating"
            value={rating}
            onChange={(e) => rate(e.target.value)}
          >
            <option value="">Any rating</option>
            <option value="4">4+ stars</option>
            <option value="4.5">4.5+ stars</option>
          </select>
          <select
            aria-label="Maximum starting price"
            value={price}
            onChange={(e) => limit(e.target.value)}
          >
            <option value="">Any price</option>
            {[500, 1000, 2000, 5000].map((n) => (
              <option key={n} value={n}>
                Up to ₹{n}
              </option>
            ))}
          </select>
          <label>
            <CalendarDays size={16} />
            Availability
            <select
              aria-label="Available on"
              value={date}
              onChange={(e) => day(e.target.value)}
            >
              <option value="">Any day</option>
              {Array.from({ length: 14 }, (_, i) => {
                const d = new Date(Date.parse(todayIstInput()) + i * 86400000);
                return (
                  <option key={i} value={d.toISOString().slice(0, 10)}>
                    {i === 0
                      ? 'Today'
                      : i === 1
                        ? 'Tomorrow'
                        : d.toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            timeZone: 'UTC',
                          })}
                  </option>
                );
              })}
            </select>
          </label>
          <select
            aria-label="Sort places"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option value="top">
              {view === 'all' ? 'Top rated' : 'Most recent'}
            </option>
            <option value="price">Lowest price</option>
            <option value="new">Newest</option>
            <option value="trending">Trending</option>
          </select>
          <button onClick={clear}>Reset filters</button>
        </div>
        {saved.error && <p role="alert">{saved.error}</p>}
        {offline ? (
          <p role="alert">
            The directory is unavailable. <a href="/explore">Try again</a>
          </p>
        ) : view === 'saved' && !user ? (
          <div className="mk-empty">
            <Heart />
            <h2>Keep your favourites together.</h2>
            <a className="mk-btn" href="/login?next=%2Fexplore%3Fview%3Dsaved">
              Sign in to see saved places
            </a>
          </div>
        ) : view === 'saved' && !saved.ready ? (
          <p>{!saved.error && 'Loading saved places…'}</p>
        ) : (
          <>
            <p className="mk-count" role="status">
              {checking
                ? 'Checking available times…'
                : results.length +
                  ' ' +
                  (results.length === 1 ? 'place' : 'places')}
              {date &&
                Object.values(matches).includes('error') &&
                ' · Some schedules could not be checked.'}
            </p>
            {!results.length && !checking && (
              <div className="mk-empty">
                <h2>
                  {view === 'saved' && !saved.ids.length
                    ? 'No saved places yet.'
                    : view === 'recent' && !recent.length
                      ? 'Your recently viewed places will appear here.'
                      : 'No matching places.'}
                </h2>
                <button
                  className="mk-btn"
                  onClick={() => {
                    clear();
                    switchView('all');
                  }}
                >
                  Browse all places
                </button>
              </div>
            )}
            <div className="mk-grid">
              {results.map((p) => {
                const match = matches[p.id];
                const selection =
                  date && match && match !== 'error' ? match : null;
                return (
                  <article key={p.id}>
                    <a
                      href={
                        '/book/' +
                        encodeURIComponent(p.slug) +
                        (selection
                          ? '?' + new URLSearchParams({ ...selection, date })
                          : '')
                      }
                    >
                      <div className="mk-photo">
                        <Photo category={p.categoryCode} url={p.coverUrl} />
                      </div>
                      <div className="mk-row">
                        <h2>{p.name}</h2>
                        {p.ratingCount > 0 && (
                          <b>
                            <Star fill="#ffb83f" stroke="none" size={17} />
                            {Number(p.ratingAvg).toFixed(1)} ({p.ratingCount})
                          </b>
                        )}
                      </div>
                      <p>
                        {categories[p.categoryCode]} ·{' '}
                        {p.cities.join(', ') || 'View location'}
                      </p>
                      <div className="mk-row">
                        <strong>
                          {p.minConsultationFeeMinor == null
                            ? 'View services'
                            : 'From ' + formatMoney(p.minConsultationFeeMinor)}
                        </strong>
                        {selection ? (
                          <span>Available · {selection.time}</span>
                        ) : (
                          <ArrowRight size={19} />
                        )}
                      </div>
                    </a>
                    <Save model={saved} id={p.id} name={p.name} />
                  </article>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}


'use client';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Star,
  LocateFixed,
} from 'lucide-react';
import { formatMoney } from './types';
import type { MarketplaceBusinessCard as Place } from './ExploreDirectory';
import { recentPlaces, rememberPlace } from './recent-places';
import './Places.css';

const labels = { salon: 'Salon', hospital: 'Clinic', gym: 'Gym' };
const photos = { salon: 0, hospital: 4, gym: 8 };
type Listing = Place & { samplePhoto?: number };
function sampleListings(): Listing[] {
  const names = [
    'Muse Hair Studio',
    'The Barber Room',
    'Petal Nail Bar',
    'Dew Skin Studio',
    'Oak Family Clinic',
    'Sage Dental',
    'Iris Eye Care',
    'Forma Physio',
    'Pulse Fitness',
    'Still Yoga',
    'Stride Club',
    'Revolve Fitness',
  ];
  const areas = [
    'Indiranagar',
    'Koramangala',
    'Whitefield',
    'Jayanagar',
    'HSR Layout',
    'Ulsoor',
  ];
  return names.map((name, i) => ({
    id: 'preview-' + i,
    slug: 'preview-' + i,
    name,
    categoryCode: i < 4 ? 'salon' : i < 8 ? 'hospital' : 'gym',
    samplePhoto: i,
    tagline: null,
    description: null,
    coverUrl: null,
    logoUrl: null,
    specializations: [],
    cities: [areas[i % 6] + ', Bengaluru'],
    ratingAvg: [4.9, 4.7, 4.8, 4.6, 5][i % 5],
    ratingCount: 24 + ((i * 53) % 230),
    minConsultationFeeMinor:
      [499, 299, 599, 899, 500, 350, 450, 650, 999, 699, 399, 799][i] * 100,
    trendingRank: [3, 6, 0, 2, 4, 8, 5, 7, 1, 0, 0, 9][i],
    newRank: [6, 0, 2, 0, 7, 4, 0, 1, 8, 3, 5, 0][i],
  }));
}
function PlaceTile({
  place,
  city,
  preview,
}: {
  place: Listing;
  city: string;
  preview: (p: Listing) => void;
}) {
  const [failed, fail] = useState(false);
  const tile = place.samplePhoto ?? photos[place.categoryCode];
  const photo = place.coverUrl || place.logoUrl;
  const content = (
    <>
      <div className="dp-photo">
        {photo && !failed ? (
          <img alt="" src={photo} loading="lazy" onError={() => fail(true)} />
        ) : (
          <span
            className="dp-fallback"
            style={{
              backgroundPosition:
                ((tile % 4) * 100) / 3 + '% ' + Math.floor(tile / 4) * 50 + '%',
            }}
          />
        )}
        <span className="dp-kind">{labels[place.categoryCode]}</span>
      </div>
      <div className="dp-title">
        <strong>{place.name}</strong>
        <span>
          {place.ratingCount > 0 ? (
            <>
              <Star size={15} fill="#ffb531" color="#ffb531" />
              {Number(place.ratingAvg).toFixed(1)}{' '}
              <em>({place.ratingCount})</em>
            </>
          ) : (
            'Unrated'
          )}
        </span>
      </div>
      <div className="dp-location">
        <MapPin size={15} />
        {city || place.cities[0] || 'Location unavailable'}
      </div>
      <div className="dp-price">
        {place.minConsultationFeeMinor == null ? (
          'See pricing'
        ) : (
          <>
            From <b>{formatMoney(place.minConsultationFeeMinor)}</b>
          </>
        )}
        <ArrowUpRight size={17} />
      </div>
    </>
  );
  return place.samplePhoto !== undefined ? (
    <button className="dp-card" onClick={() => preview(place)}>
      {content}
    </button>
  ) : (
    <a className="dp-card" href={'/book/' + encodeURIComponent(place.slug)}>
      {content}
    </a>
  );
}
function Shelf({
  title,
  items,
  city,
  preview,
  clear,
}: {
  title: string;
  items: Listing[];
  city: string;
  preview: (p: Listing) => void;
  clear?: () => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, set] = useState({ first: true, last: true });
  useEffect(() => {
    const el = rail.current!;
    function update() {
      set({
        first: el.scrollLeft < 2,
        last: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
      });
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update);
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [items.length]);
  function move(dir: number) {
    const el = rail.current!;
    const first = el.children[0],
      second = el.children[1];
    if (!second) return;
    const width =
      second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    el.scrollBy({
      left: dir * width * Math.max(1, Math.floor(el.clientWidth / width)),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  return (
    <section className="dp-row" aria-label={title}>
      <div className="dp-head">
        <h3>{title}</h3>
        {clear && (
          <button className="dp-clear" onClick={clear}>
            Clear
          </button>
        )}
        {!(edges.first && edges.last) && (
          <div className="dp-buttons">
            {[-1, 1].map((dir) => (
              <button
                key={dir}
                disabled={dir < 0 ? edges.first : edges.last}
                aria-label={(dir < 0 ? 'Previous ' : 'Next ') + title}
                onClick={() => move(dir)}
              >
                {dir < 0 ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        className="dp-rail"
        ref={rail}
        tabIndex={0}
        role="group"
        aria-label={title + ' listings'}
      >
        {items.map((p) => (
          <PlaceTile key={p.id} place={p} city={city} preview={preview} />
        ))}
      </div>
    </section>
  );
}
export function DiscoverPlaces({
  places,
  cities,
  city,
  choose,
  locate,
  message,
  available,
}: {
  places: Place[];
  cities: string[];
  city: string;
  choose: (v: string) => void;
  locate: () => void;
  message: string;
  available: boolean;
}) {
  const [history, update] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [sample, show] = useState<Listing>();
  useEffect(() => {
    function load() {
      update(recentPlaces());
    }
    load();
    window.addEventListener('pageshow', load);
    return () => window.removeEventListener('pageshow', load);
  }, []);
  const canPreview =
    process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SHOW_SAMPLE_LISTINGS === 'true' && available && places.length < 4;
  const [samples, setSamples] = useState(!places.length);
  const demo = canPreview && samples && !city;
  const near: Listing[] = demo
    ? sampleListings()
    : places.filter((p) => !city || p.cities.includes(city));
  const viewed = history.flatMap((id) => near.filter((p) => p.id === id));
  const recommended = [...near].sort(
    (a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount,
  );
  const recent = near
    .filter((p) => p.newRank)
    .sort((a, b) => a.newRank! - b.newRank!);
  const popular = near
    .filter((p) => p.trendingRank)
    .sort((a, b) => a.trendingRank! - b.trendingRank!);
  function preview(p: Listing) {
    rememberPlace(p.id);
    update(recentPlaces());
    show(p);
    dialog.current?.showModal();
  }
  const props = { city, preview };
  return (
    <section
      id="nearby"
      className="tr-wrap tr-reveal dp"
      aria-label="Discover places"
    >
      <div className="dp-head dp-top">
        <h2>Discover places</h2>
        {canPreview && (
          <button
            className="dp-clear"
            onClick={() => {
              choose('');
              setSamples(!demo);
            }}
          >
            {demo ? 'Show live listings' : 'Preview sample rows'}
          </button>
        )}
        {demo ? (
          <span className="dp-demo">Sample listings · Bengaluru</span>
        ) : (
          <div className="dp-city">
            <button onClick={locate} aria-label="Find my city">
              <LocateFixed size={18} />
            </button>
            <select
              value={city}
              aria-label="Filter places by city"
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        )}
        {!demo && (
          <a
            href={
              city ? '/explore?city=' + encodeURIComponent(city) : '/explore'
            }
          >
            View all <ArrowUpRight size={18} />
          </a>
        )}
      </div>
      {!demo && message && <p role="status">{message}</p>}
      {!near.length ? (
        <div className="tr-empty">
          <MapPin />
          <div>
            <h3>
              {available
                ? 'No places listed here yet'
                : 'Directory unavailable'}
            </h3>
            <p>
              {available
                ? 'Listings will appear as businesses join Turno.'
                : 'We couldn’t load the directory.'}
            </p>
          </div>
          {!available ? (
            <button onClick={() => location.reload()}>Retry</button>
          ) : (
            <a href="/business">List a business</a>
          )}
        </div>
      ) : (
        <>
          {viewed.length > 0 && (
            <Shelf
              {...props}
              title="Recently viewed"
              items={viewed}
              clear={() => {
                rememberPlace(null);
                update([]);
              }}
            />
          )}
          <Shelf {...props} title="Recommended" items={recommended} />
          {recent.length > 0 && (
            <Shelf {...props} title="New to Turno" items={recent} />
          )}
          {popular.length > 0 && (
            <Shelf {...props} title="Trending this week" items={popular} />
          )}
        </>
      )}
      {demo && (
        <dialog
          className="tr-modal"
          data-lenis-prevent=""
          ref={dialog}
          aria-label="Sample listing"
        >
          <div className="tr-sheet">
            <small>Sample listing</small>
            <h3>{sample?.name}</h3>
            <p>{sample?.cities[0]}</p>
            <p className="my-5">
              This preview is for local testing. Only approved businesses can
              take bookings.
            </p>
            <button className="tr-blue" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}

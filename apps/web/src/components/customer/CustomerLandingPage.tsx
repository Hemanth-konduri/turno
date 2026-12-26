'use client';
import { useEffect, useState, useRef } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  LayoutGrid,
  CalendarDays,
  Search,
  LocateFixed,
  ListOrdered,
  Scissors,
  Dumbbell,
  Stethoscope,
} from 'lucide-react';
import { ensureGsapRegistered } from '@/lib/gsap';
import type { MarketplaceBusinessCard as Place } from './ExploreDirectory';
import { type CustomerSessionUser } from './types';
import './Discover.css';
import { BusinessInvite, GoodToKnow, LandingFooter } from './LandingEnd';
import { AccountPreview } from './AccountPreview';
import { QueuePreview } from './QueuePreview';
import { DiscoverPlaces } from './DiscoverPlaces';

const categories = [
  {
    code: 'salon',
    name: 'Salons & beauty',
    image: '/images/salon.webp',
    icon: Scissors,
    service: 'Hair styling',
    description: 'Haircuts, colour and beauty treatments',
  },
  {
    code: 'hospital',
    name: 'Clinics & hospitals',
    image: '/images/hero-doctor.jpg',
    icon: Stethoscope,
    service: 'Consultation',
    description: 'Doctor visits and follow-up care',
  },
  {
    code: 'gym',
    name: 'Gyms & fitness',
    image: '/images/hero-gym.jpg',
    icon: Dumbbell,
    service: 'Personal training',
    description: 'Training sessions, classes and memberships',
  },
];
function Brand() {
  return (
    <a href="/" aria-label="Turno home" className="tr-brand">
      <i />
      turno
    </a>
  );
}
export function CustomerLandingPage({
  user,
  initialBusinesses: places,
  directoryAvailable = true,
}: {
  user: CustomerSessionUser | null;
  initialBusinesses: Place[];
  directoryAvailable?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [category, selectCategory] = useState(''),
    [city, choose] = useState(''),
    [message, note] = useState(''),
    [service, query] = useState(''),
    [day, date] = useState(''),
    [time, when] = useState('');
  const cities = Array.from(
    new Set(places.flatMap((b) => b.cities).filter(Boolean)),
  ).sort();

  useEffect(() => {
    const gsap = ensureGsapRegistered(),
      media = gsap.matchMedia();
    const ctx = gsap.context(() => {
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.tr-enter', {
          y: 24,
          opacity: 0,
          duration: 0.7,
          stagger: 0.09,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
        root.current?.querySelectorAll('.tr-reveal').forEach((el) =>
          gsap.from(el, {
            y: 42,
            duration: 0.8,
            ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 94%', once: true },
          }),
        );
      });
    }, root);
    return () => {
      media.revert();
      ctx.revert();
    };
  }, []);
  function locate() {
    if (!navigator.geolocation) {
      note('Choose your city from the list.');
      return;
    }
    note('Finding your city…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const match = nearestCity(cities, coords.latitude, coords.longitude);
        if (match) choose(match);
        note(
          match
            ? 'Showing ' + match
            : 'No nearby city matched. Choose a city manually.',
        );
      },
      () => note('Location unavailable. Choose a city manually.'),
      { timeout: 8000 },
    );
  }
  function search() {
    const params = new URLSearchParams();
    const term = service.trim().toLowerCase();
    const cat = categories.find(
      (c) =>
        c.name.toLowerCase() === term ||
        term === c.code ||
        term === c.service.toLowerCase(),
    );
    if (category) {
      params.set('category', category);
      if (term && cat?.code !== category) params.set('q', service.trim());
    } else if (cat) params.set('category', cat.code);
    else if (term) {
      const group = /^(haircut|salons?|beauty|hair|spa)$/.test(term)
        ? 'salon'
        : /^(doctors?|clinics?|hospitals?)$/.test(term)
          ? 'hospital'
          : /^(gyms?|fitness|workout)$/.test(term)
            ? 'gym'
            : '';
      if (group) params.set('category', group);
      else params.set('q', service.trim());
    }
    if (city) params.set('city', city);
    try {
      sessionStorage.setItem(
        'turno-preference',
        JSON.stringify({ day, time, until: Date.now() + 1800000 }),
      );
    } catch {}
    location.assign('/explore?' + params);
  }
  function account() {
    if (user) location.assign('/account');
    else location.assign('/login');
  }
  return (
    <div ref={root} className="tr" id="top">
      <header>
        <div className="tr-wrap tr-line">
          <Brand />
          <div className="tr-actions">
            <a className="tr-for" href="/business">
              For businesses
            </a>
            {user ? (
              <a href="/account" className="tr-blue">
                My bookings
              </a>
            ) : (
              <>
                <button onClick={() => location.assign('/login')}>
                  Log in
                </button>
                <button
                  className="tr-blue"
                  onClick={() => location.assign('/signup')}
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main>
        <section className="tr-wrap tr-hero">
          <div className="tr-sky">
            <div className="tr-copy">
              <h1 className="tr-enter">
                Your next visit,
                <br />
                made simple.
              </h1>
              <p className="tr-enter">
                Book a salon, clinic or gym near you and track your turn from
                anywhere.
              </p>
              <div className="tr-cta tr-enter">
                {user ? (
                  <a className="tr-blue" href="/explore">
                    Explore
                  </a>
                ) : (
                  <button
                    className="tr-blue"
                    onClick={() => location.assign('/signup')}
                  >
                    Sign up
                  </button>
                )}
                <a href="#nearby">
                  <span>
                    <Compass size={19} />
                  </span>
                  Discover places
                </a>
              </div>
            </div>
            <div className="tr-portrait">
              <svg viewBox="0 0 400 300" fill="none" aria-hidden="true">
                <path
                  d="M30 42L365 172 50 91 340 218 65 147 333 271"
                  stroke="#fff0b9"
                  strokeWidth="30"
                  strokeLinejoin="round"
                />
                <path
                  d="M15 13L374 153M18 100L364 249M30 127L304 273"
                  stroke="#fff4da"
                  strokeWidth="5"
                />
              </svg>
              <img
                alt=""
                src="/images/turno-customer.png"
                fetchPriority="high"
              />
            </div>
            <a className="tr-live tr-enter" href="/queue">
              <span>
                <ListOrdered size={26} />
              </span>
              <strong>Live queue</strong>
              <b>
                Track my turn <ArrowUpRight size={13} />
              </b>
            </a>
          </div>
          <div className="tr-searchbox tr-enter">
            <div
              className="tr-filters"
              role="group"
              aria-label="Service category"
            >
              {[
                { name: 'All services', code: '', icon: LayoutGrid },
                ...categories,
              ].map((c) => (
                <button
                  key={c.code}
                  aria-pressed={category === c.code}
                  onClick={() => {
                    selectCategory(c.code);
                    query('');
                  }}
                >
                  <c.icon size={18} />
                  {c.code ? c.name.split(' ')[0] : c.name}
                </button>
              ))}
            </div>
            <form
              className="tr-search"
              onSubmit={(e) => {
                e.preventDefault();
                search();
              }}
            >
              <label>
                Service
                <input
                  aria-label="Service or business"
                  list="tr-services"
                  placeholder={
                    categories.find((c) => c.code === category)?.service ||
                    'What do you need?'
                  }
                  value={service}
                  onChange={(e) => query(e.target.value)}
                />
              </label>
              <datalist id="tr-services">
                {categories
                  .filter((c) => !category || category === c.code)
                  .map((c) => (
                    <option key={c.code}>{c.name}</option>
                  ))}
                {Array.from(
                  new Set(
                    places
                      .filter((b) => !category || b.categoryCode === category)
                      .flatMap((b) => [b.name, ...b.specializations]),
                  ),
                ).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
              <div className="tr-local">
                <label>
                  Location
                  <select
                    aria-label="Location"
                    value={city}
                    onChange={(e) => {
                      choose(e.target.value);
                      note('');
                    }}
                  >
                    <option value="">All locations</option>
                    {cities.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="tr-geo"
                  title="Use my location"
                  aria-label="Use my location"
                  onClick={locate}
                >
                  <LocateFixed size={19} />
                </button>
              </div>
              <details>
                <summary>
                  <span>
                    Date & time
                    <b>
                      {day || (time ? '' : 'Any time')} {time}
                    </b>
                  </span>
                  <CalendarDays size={18} />
                </summary>
                <div className="tr-date">
                  <label>
                    Preferred date
                    <input
                      type="date"
                      min={new Date(Date.now() + 19800000)
                        .toISOString()
                        .slice(0, 10)}
                      value={day}
                      onChange={(e) => date(e.target.value)}
                    />
                  </label>
                  <label>
                    Time
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => when(e.target.value)}
                    />
                  </label>
                  <p>We’ll check your preference when you open a booking.</p>
                  <div className="tr-line">
                    <button
                      type="button"
                      onClick={() => {
                        date('');
                        when('');
                      }}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={(e) =>
                        e.currentTarget
                          .closest('details')
                          ?.removeAttribute('open')
                      }
                    >
                      Done
                    </button>
                  </div>
                </div>
              </details>
              <button className="tr-blue">
                <Search size={18} />
                Search
              </button>
            </form>
            <p role="status">{message}</p>
          </div>
        </section>

        <CategoryGallery />
        <DiscoverPlaces
          places={places}
          cities={cities}
          city={city}
          choose={(value) => {
            choose(value);
            note('');
          }}
          locate={locate}
          message={message}
          available={directoryAvailable}
        />
        <QueuePreview />
        <AccountPreview
          signedIn={!!user}
          login={() => location.assign('/login')}
        />
        <BusinessInvite />
        <GoodToKnow account={account} />
      </main>
      <LandingFooter account={account} />
    </div>
  );
}
// Match locally; precise coordinates never leave the device.
function nearestCity(cities: string[], lat: number, lon: number) {
  const centers: Record<string, number[]> = {
    bengaluru: [12.97, 77.59],
    bangalore: [12.97, 77.59],
    hyderabad: [17.39, 78.49],
    chennai: [13.08, 80.27],
    mumbai: [19.08, 72.88],
    delhi: [28.61, 77.21],
    'new delhi': [28.61, 77.21],
    pune: [18.52, 73.86],
    kolkata: [22.57, 88.36],
    kochi: [9.93, 76.27],
    visakhapatnam: [17.69, 83.22],
    vijayawada: [16.51, 80.65],
    ahmedabad: [23.02, 72.57],
    jaipur: [26.91, 75.79],
  };
  let result = '',
    best = 35;
  for (const city of cities) {
    const point = centers[city.toLowerCase().trim()];
    if (!point) continue;
    const km =
      111 *
      Math.hypot(
        lat - point[0],
        (lon - point[1]) * Math.cos((lat * Math.PI) / 180),
      );
    if (km < best) {
      best = km;
      result = city;
    }
  }
  return result;
}

// Photo atlas: four columns per row, one row per marketplace category.
const galleryServices = [
  'Hair styling',
  'Barbering',
  'Nail care',
  'Facials',
  'Doctor visits',
  'Dental care',
  'Eye care',
  'Physiotherapy',
  'Strength training',
  'Yoga',
  'Running',
  'Cycling',
];
const galleryFilters = [
  { name: 'Recommended', tiles: [0, 8, 2, 4, 1, 9, 5] },
  { name: 'Salons & beauty', tiles: [0, 1, 2, 3] },
  { name: 'Clinics & hospitals', tiles: [4, 5, 6, 7] },
  { name: 'Gyms & fitness', tiles: [8, 9, 10, 11] },
];
function CategoryGallery() {
  const [active, setActive] = useState(0);
  const filter = galleryFilters[active];
  const directory = (row: number) =>
    row < 0 ? '/explore' : '/explore?category=' + categories[row].code;
  return (
    <section
      className="tr-wrap tr-gallery tr-reveal"
      aria-labelledby="gallery-title"
    >
      <h2 id="gallery-title">
        Explore by category
        <svg viewBox="0 0 36 44" fill="none" aria-hidden="true">
          <path
            d="M3 16 16 3M9 22h23M3 28l13 13"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="3"
          />
        </svg>
      </h2>
      <div
        role="group"
        aria-label="Filter categories"
        className="tr-gallery-filters"
      >
        {galleryFilters.map((item, i) => (
          <button
            key={item.name}
            aria-pressed={i === active}
            onClick={() => setActive(i)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div
        key={active}
        className={'tr-mosaic ' + (active ? 'tr-four' : 'tr-seven')}
      >
        {filter.tiles.map((id, index) => {
          const row = Math.floor(id / 4);
          return (
            <a
              key={id}
              href={directory(row)}
              aria-label={
                galleryServices[id] + ' – browse ' + categories[row].name
              }
              style={{ animationDelay: index * 45 + 'ms' }}
            >
              <span
                aria-hidden="true"
                style={{
                  backgroundPosition:
                    ((id % 4) * 100) / 3 + '% ' + row * 50 + '%',
                }}
              />
              <b>{galleryServices[id]}</b>
            </a>
          );
        })}
      </div>
      <a className="tr-gallery-link" href={directory(active - 1)}>
        {active
          ? 'Explore ' + filter.name.toLowerCase()
          : 'Explore all services'}{' '}
        <ArrowRight size={18} />
      </a>
    </section>
  );
}

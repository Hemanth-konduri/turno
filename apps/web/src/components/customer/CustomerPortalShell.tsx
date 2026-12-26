'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowRight,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  House,
  Compass,
  QrCode,
  Users,
  History,
  MapPin,
  Search,
  Star,
  RefreshCw,
  Ticket,
  Plus,
  Clock3,
  Wallet,
} from 'lucide-react';
import { SignOut } from '@/components/auth/SignOut';
import { portal } from '@/lib/portal-client';
import { AccountCenter } from './AccountExtrasPanels';
import { AppointmentsSection } from './AppointmentsSection';
import { Fitness, usable } from './Fitness';
import {
  type CustomerAccountSummary,
  type CustomerSessionUser,
  type CustomerSupportTicket,
  type NotificationPreference,
  formatIstDateTime,
  formatMoney,
} from './types';
import type { MarketplaceBusinessCard as Place } from './ExploreDirectory';
import { recentPlaces, rememberPlace } from './recent-places';
import { ensureGsapRegistered } from '@/lib/gsap';
import './Dashboard.css';
import { QueueList, Inbox, liveEntry, describe, useLive } from './Live';

const pages = [
  'home',
  'appointments',
  'family',
  'profile',
  'settings',
  'payments',
  'preferences',
  'support',
  'memberships',
  'history',
  'cancelled',
  'queues',
  'passes',
  'classes',
  'attendance',
  'alerts',
] as const;
type Page = (typeof pages)[number];
const actions = [
  ['Book a service', '/explore', Plus],
  ['Track queue', '#queues', Ticket],
  ['QR passes', '#passes', QrCode],
  ['My family', '#family', Users],
  ['Visit history', '#history', History],
] as const;
const nav = [
  ['Home', '#home', House],
  ['Explore', '/explore', Compass],
  ['QR pass', '#passes', QrCode],
  ['Bookings', '#appointments', CalendarDays],
  ['Memberships', '#memberships', Wallet],
] as const;
const art = {
  hospital: 'hero-doctor.jpg',
  salon: 'salon.webp',
  gym: 'hero-gym.jpg',
};
function Rail({ title, places }: { title: string; places: Place[] }) {
  if (!places.length) return null;
  return (
    <section className="cd-block">
      <div className="cd-line">
        <h2>{title}</h2>
        <a href="/explore">
          View all <ArrowRight size={16} />
        </a>
      </div>
      <div className="cd-rail">
        {places.map((p) => (
          <a
            key={p.id}
            href={'/book/' + encodeURIComponent(p.slug)}
            onClick={() => rememberPlace(p.id)}
          >
            <div>
              <img
                loading="lazy"
                alt=""
                src={p.coverUrl || '/images/' + art[p.categoryCode]}
                onError={(e) => {
                  if (
                    !e.currentTarget.src.endsWith(
                      '/images/' + art[p.categoryCode],
                    )
                  )
                    e.currentTarget.src = '/images/' + art[p.categoryCode];
                }}
              />
              {p.ratingCount > 0 && (
                <b>
                  <Star size={14} fill="#ffbf42" stroke="none" />
                  {Number(p.ratingAvg).toFixed(1)}
                </b>
              )}
            </div>
            <h3>{p.name}</h3>
            <p>
              {p.cities.join(', ') || p.categoryCode}
              {p.minConsultationFeeMinor != null
                ? ' Â· From ' + formatMoney(p.minConsultationFeeMinor)
                : ''}
            </p>
          </a>
        ))}
      </div>
    </section>
  );
}
function Home({
  user,
  account,
  places,
  queues,
}: {
  user: CustomerSessionUser;
  account: CustomerAccountSummary;
  places: Place[] | null;
  queues: CustomerAccountSummary['queues'];
}) {
  const [now, tick] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    setRecent(recentPlaces());
    tick(Date.now());
    const t = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const hour = new Date(now).getHours();
  const upcoming = account.appointments
    .filter(
      (a) =>
        [
          'held',
          'scheduled',
          'pending_payment',
          'confirmed',
          'booked',
          'checked_in',
          'in_progress',
          'in_service',
        ].includes(a.status) && Date.parse(a.ends_at) > now,
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const a = upcoming[0],
    q = queues[0],
    members = account.memberships.filter(usable),
    m = members[0];
  const minutes = a ? Math.ceil((Date.parse(a.starts_at) - now) / 60000) : 0;
  const returning = account.appointments.some((v) => v.status === 'completed');
  const heading = q
    ? 'Token ' + q.token_label
    : a
      ? a.service_name
      : m
        ? m.business_name
        : returning
          ? 'Plan your next visit.'
          : 'Book your first visit.';
  const line = q
    ? q.business_name + ' Â· ' + q.branch_name
    : a
      ? a.business_name + ' Â· ' + a.provider_name
      : m
        ? (m.plan_name || 'Membership') +
          ' Â· Valid until ' +
          m.ends_on.slice(0, 10)
        : 'Find a salon, clinic or fitness studio near you.';
  const href = q
    ? '#queues'
    : a
      ? '#appointments/' + a.id
      : m
        ? '#passes'
        : '/explore';
  const all = places || [];
  const booked = [
    ...new Set(
      account.appointments
        .filter((v) => v.status === 'completed')
        .map((v) => v.business_id),
    ),
  ];
  const lookup = (ids: string[]) =>
    ids.flatMap((id) => all.filter((p) => p.id === id));
  const preferred = new Set(
    lookup([...booked, ...recent]).map((p) => p.categoryCode),
  );
  const recommendations = [...all].sort(
    (x, y) =>
      Number(preferred.has(y.categoryCode)) -
        Number(preferred.has(x.categoryCode)) || y.ratingAvg - x.ratingAvg,
  );
  return (
    <>
      <div className="cd-welcome cd-in">
        <h1>
          {now
            ? 'Good ' +
              (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening')
            : 'Welcome'}
          {user.fullName ? ', ' + user.fullName.trim().split(/\s+/)[0] : ''}
        </h1>
        <form action="/explore" className="cd-search">
          <Search size={19} />
          <input
            name="q"
            placeholder="Search services or places"
            aria-label="Search services or places"
          />
          <MapPin size={17} />
          <select aria-label="City" name="city">
            <option value="all">All cities</option>
            {[...new Set(all.flatMap((p) => p.cities))].sort().map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button aria-label="Search">
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
      <section className="cd-hero cd-in">
        <div>
          <small>
            {q
              ? 'Live queue'
              : a
                ? 'Next appointment'
                : m
                  ? 'Active membership'
                  : 'Explore Turno'}
          </small>
          <h2>{heading}</h2>
          <p>{line}</p>
          {q ? (
            <strong aria-live="polite">{describe(q)}</strong>
          ) : (
            a && (
              <strong>
                <Clock3 size={17} />
                {formatIstDateTime(a.starts_at)} IST{' '}
                {now > 0 && minutes > 0 && minutes < 120
                  ? ' Â· In ' + minutes + ' min'
                  : ''}
              </strong>
            )
          )}
          <a className="cd-primary" href={href}>
            {q
              ? 'Track my turn'
              : a
                ? 'View booking'
                : m
                  ? 'Show QR passes'
                  : 'Explore services'}
            <ArrowRight size={18} />
          </a>
        </div>
        <img src="/images/turno-customer.png" alt="" />
      </section>
      <section className="cd-block cd-in">
        <h2>Quick actions</h2>
        <div className="cd-actions">
          {actions.map(([name, url, Icon]) => (
            <a href={url} key={name}>
              <span>
                <Icon size={21} />
              </span>
              {name}
              <ChevronRight size={15} />
            </a>
          ))}
        </div>
      </section>
      {q && a && (
        <a className="cd-entry cd-line" href={'#appointments/' + a.id}>
          <span>
            Up next Â· {a.service_name} Â· {formatIstDateTime(a.starts_at)}
          </span>
          <ChevronRight />
        </a>
      )}
      {members.length > 0 && (
        <section className="cd-block cd-in">
          <div className="cd-line">
            <h2>Your memberships</h2>
            <a href="#memberships">
              View all <ArrowRight size={16} />
            </a>
          </div>
          <div className="cd-rail">
            {members.map((plan) => (
              <a
                key={plan.id}
                className="cd-wallet"
                href={`#passes/${plan.id}`}
              >
                <QrCode />
                <h3>{plan.business_name}</h3>
                {plan.plan_name} Â· {plan.ends_on.slice(0, 10)}
              </a>
            ))}
          </div>
        </section>
      )}
      <Rail title="Book again" places={lookup(booked)} />
      <Rail
        title="Recently viewed"
        places={lookup(recent.filter((id) => !booked.includes(id)))}
      />
      <Rail title="Recommended for you" places={recommendations.slice(0, 10)} />
      {all.some((p) => p.trendingRank != null) && (
        <Rail
          title="Trending now"
          places={all
            .filter((p) => p.trendingRank != null)
            .sort((a, b) => Number(a.trendingRank) - Number(b.trendingRank))}
        />
      )}
      {!all.length && (
        <section className="cd-block">
          <h2>Discover places</h2>
          <p>
            {places
              ? 'No listings are available yet.'
              : 'The directory is temporarily unavailable.'}
          </p>
          <a className="cd-primary" href="/explore">
            Browse directory <ArrowRight size={16} />
          </a>
        </section>
      )}
    </>
  );
}
export function CustomerPortalShell({
  initialUser,
  places,
  initialAccount,
  initialPreferences,
  initialTickets,
}: {
  places: Place[] | null;
  initialUser: CustomerSessionUser;
  initialAccount: CustomerAccountSummary;
  initialPreferences: NotificationPreference[] | null;
  initialTickets: CustomerSupportTicket[] | null;
}) {
  const [visitId, setVisitId] = useState('');
  const [tab, setTab] = useState<Page>('home');
  const [user, setUser] = useState(initialUser);
  const [account, setAccount] = useState(initialAccount);
  const [preferences, setPreferences] = useState(initialPreferences);
  const [tickets, setTickets] = useState(initialTickets);
  const [refreshing, setRefreshing] = useState(false);

  const [error, fail] = useState(false);
  const [expired, setExpired] = useState(false);
  const request = useRef(0);
  const sequence = useRef(0);
  const [partial, setPartial] = useState({
    preferences: initialPreferences === null,
    support: initialTickets === null,
  });
  const [ready, setReady] = useState(false);
  const reloadAll = useCallback(async () => {
    const current = ++request.current;
    const liveVersion = sequence.current;
    setRefreshing(true);
    try {
      const [acc, prefs, tk] = await Promise.all([
        portal<CustomerAccountSummary>('customer', 'me/account'),
        portal<NotificationPreference[]>(
          'customer',
          'me/notification-preferences',
        ).catch(() => null),
        portal<CustomerSupportTicket[]>('customer', 'support/tickets').catch(
          () => null,
        ),
      ]);
      if (current !== request.current) return;
      setPartial({ preferences: !prefs, support: !tk });
      if (liveVersion === sequence.current) {
        ++sequence.current;
        setStale(false);
        setAccount(acc);
      } else
        setAccount((prev) => ({
          ...acc,
          queues: prev.queues,
          notifications: prev.notifications,
        }));
      if (prefs) setPreferences(prefs);
      if (tk) setTickets(tk);
      setExpired(false);
      fail(false);
    } catch (e) {
      if (current === request.current) {
        setExpired(e instanceof Error && e.name === 'SessionExpired');
        fail(true);
      }
    } finally {
      if (current === request.current) setRefreshing(false);
    }
  }, []);

  const profile = useRef<HTMLDetailsElement>(null);
  const main = useRef<HTMLElement>(null);
  const queues = account.queues.filter(liveEntry);
  const called = queues.find(
    (q) => q.status === 'called' && q.session_status === 'open',
  );
  const [stale, setStale] = useState(false);

  const refreshLive = useCallback(async () => {
    const version = ++sequence.current;
    try {
      const data = await portal<
        Pick<CustomerAccountSummary, 'queues' | 'notifications'>
      >('customer', 'me/live');
      if (version !== sequence.current) return;
      setAccount((prev) => ({ ...prev, ...data }));
      setStale(false);
    } catch (e) {
      if (version === sequence.current) {
        if (e instanceof Error && e.name === 'SessionExpired') setExpired(true);
        else setStale(true);
      }
    }
  }, []);
  useLive(
    queues.map((q) => q.queue_session_id),
    refreshLive,
  );
  useEffect(() => {
    if (tab === 'queues' || tab === 'alerts') void refreshLive();
  }, [tab, refreshLive]);
  const alerts = account.notifications.filter((n) => n.status !== 'read');
  useEffect(() => {
    function sync() {
      if (profile.current) profile.current.open = false;
      const [page, id] = location.hash.slice(1).split('/');
      setVisitId(id || '');
      const next = pages.find((p) => p === page);
      setTab(next || 'home');
      window.scrollTo(0, 0);
    }
    function outside(e: MouseEvent) {
      if (profile.current && !profile.current.contains(e.target as Node))
        profile.current.open = false;
    }
    sync();
    setReady(true);
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) void reloadAll();
    };
    window.addEventListener('pageshow', restore);
    window.addEventListener('hashchange', sync);
    document.addEventListener('click', outside);
    return () => {
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('hashchange', sync);
      document.removeEventListener('click', outside);
    };
  }, [reloadAll]);
  useEffect(() => {
    const gsap = ensureGsapRegistered();
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = main.current?.querySelectorAll('.cd-in');
      if (targets?.length)
        gsap.from(targets, {
          y: 14,
          opacity: 0,
          duration: 0.45,
          stagger: 0.07,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
        });
    });
    return () => media.revert();
  }, [tab, ready]);

  return (
    <div className="cd">
      <header className="cd-head">
        <div className="cd-wrap cd-line">
          <a href="#home" className="cd-logo" aria-label="Turno home">
            <i />
            turno
          </a>
          <nav aria-label="Customer navigation">
            {nav.map(([name, url, Icon]) => (
              <a
                key={url}
                href={url}
                aria-current={
                  url ===
                  '#' +
                    (['cancelled', 'history'].includes(tab)
                      ? 'appointments'
                      : ['attendance', 'classes'].includes(tab)
                        ? 'memberships'
                        : tab)
                    ? 'page'
                    : undefined
                }
              >
                <Icon size={21} />
                {name}
              </a>
            ))}
          </nav>
          <div className="cd-controls">
            <button
              aria-label="Refresh account"
              disabled={refreshing}
              onClick={reloadAll}
            >
              <RefreshCw
                size={18}
                className={refreshing ? 'motion-safe:animate-spin' : ''}
              />
            </button>
            <a
              href="#alerts"
              aria-label={'Notifications, ' + alerts.length + ' unread'}
            >
              <Bell size={21} />
              {alerts.length > 0 && (
                <span className="lv-count">
                  {alerts.length > 99 ? '99+' : alerts.length}
                </span>
              )}
            </a>
            <details
              ref={profile}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && profile.current)
                  profile.current.open = false;
              }}
            >
              <summary aria-label="Profile menu">
                <b>
                  {(user.fullName || user.email || 'T')
                    .slice(0, 1)
                    .toUpperCase()}
                </b>
                <ChevronDown size={15} />
              </summary>
              <div
                className="cd-menu"
                data-lenis-prevent=""
                onClick={(e) => {
                  if ((e.target as Element).closest('a') && profile.current)
                    profile.current.open = false;
                }}
              >
                <strong>{user.fullName}</strong>
                <a href="/explore?view=saved">Saved places</a>
                <a href="#profile">My profile</a>
                <a href="#payments">Payment history</a>
                <a href="#preferences">Notification preferences</a>
                <a href="#settings">Settings</a>
                <a href="#family">My family</a>
                <a href="#history">Visit history</a>
                <a href="#support">Help & support</a>
                <a href="/business">Turno for business</a>
                <SignOut scope="customer" />
              </div>
            </details>
          </div>
        </div>
      </header>
      <main ref={main} className="cd-wrap" id="customer-content">
        {refreshing && (
          <div className="cd-refresh" role="status">
            <span className="sr-only">Refreshing account</span>
          </div>
        )}
        {expired ? (
          <section className="cd-warning" role="alert">
            <h1>Sign in to continue</h1>
            <p>Your session has ended.</p>
            <a
              href={
                '/login?next=' +
                encodeURIComponent(
                  '/account#' + tab + (visitId ? '/' + visitId : ''),
                )
              }
            >
              Sign in
            </a>
          </section>
        ) : !ready ? (
          <div
            role="status"
            className="cd-placeholder motion-safe:animate-pulse"
          >
            <span className="sr-only">Loading dashboard</span>
          </div>
        ) : (
          <>
            {stale && (
              <div className="lv-banner" role="alert">
                Updates interrupted. Showing the last known status.{' '}
                <button onClick={refreshLive}>Retry</button>
              </div>
            )}
            {!stale && called && tab !== 'queues' && (
              <a href="#queues" role="alert" className="lv-banner">
                Itâ€™s your turn Â· {called.token_label} at{' '}
                {called.business_name} Â· Go to reception{' '}
                <ArrowRight size={17} />
              </a>
            )}
            {error &&
              !(
                (tab === 'preferences' && partial.preferences) ||
                (tab === 'support' && partial.support)
              ) && (
                <p role="alert" className="cd-warning">
                  Couldnâ€™t refresh your account. Showing the last available
                  details. <button onClick={reloadAll}>Retry</button>
                </p>
              )}
            {tab === 'home' && (
              <Home
                user={user}
                account={account}
                places={places}
                queues={queues}
              />
            )}
            {tab === 'queues' && (
              <QueueList entries={account.queues} refresh={refreshLive} />
            )}
            {tab === 'alerts' && (
              <Inbox items={account.notifications} refresh={refreshLive} />
            )}
            {(tab === 'passes' ||
              tab === 'memberships' ||
              tab === 'classes' ||
              tab === 'attendance') && (
              <Fitness
                key={tab + visitId}
                view={tab}
                focus={visitId}
                account={account}
                places={places}
                reload={reloadAll}
              />
            )}
            {['appointments', 'history', 'cancelled'].includes(tab) && (
              <AppointmentsSection
                key={tab}
                view={tab}
                visitId={visitId}
                appointments={account.appointments}
                memberships={account.memberships}
                classBookings={account.classBookings}
                onReload={reloadAll}
              />
            )}
            {[
              'family',
              'profile',
              'preferences',
              'settings',
              'support',
              'payments',
            ].includes(tab) &&
              ((tab === 'preferences' && partial.preferences) ||
              (tab === 'support' && partial.support) ? (
                <section className="cd-warning" role="alert">
                  <h1>
                    {tab === 'preferences'
                      ? 'Notification preferences'
                      : 'Support requests'}{' '}
                    unavailable
                  </h1>
                  <p>
                    We couldnâ€™t retrieve your saved details. Try again or
                    return to your profile.
                  </p>
                  <button disabled={refreshing} onClick={reloadAll}>
                    {refreshing ? 'Retryingâ€¦' : 'Try again'}
                  </button>{' '}
                  <a href="#profile">My profile</a>
                </section>
              ) : (
                <AccountCenter
                  key={tab}
                  view={tab}
                  user={user}
                  account={account}
                  preferences={preferences ?? []}
                  tickets={tickets ?? []}
                  reload={reloadAll}
                  rename={(fullName) => setUser((u) => ({ ...u, fullName }))}
                />
              ))}
          </>
        )}{' '}
      </main>
    </div>
  );
}

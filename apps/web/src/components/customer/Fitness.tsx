'use client';
import { RazorpayPayment } from './RazorpayPayment';
import { useState, useEffect } from 'react';
import { Wallet, Activity, Dumbbell, QrCode, ArrowUpRight } from 'lucide-react';
import type { ClassSessionDto, PaymentOrderDto } from '@turno/shared';
import { portal } from '@/lib/portal-client';
import { MembershipPass } from './MembershipPass';
import type { MarketplaceBusinessCard } from './ExploreDirectory';
import {
  formatMoney,
  formatIstDateTime as stamp,
  type CustomerAccountSummary,
  type CustomerMembership as Member,
} from './types';
import './Fitness.css';

const tabs = [
  ['memberships', 'Memberships', Wallet],
  ['passes', 'QR wallet', QrCode],
  ['classes', 'Classes', Dumbbell],
  ['attendance', 'Attendance', Activity],
] as const;
const date = (d: string) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const day = (s: string) =>
  new Date(s).toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
const minutes = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 60000);
const covers = (m: Member, d: string) =>
  m.status === 'active' &&
  m.starts_on <= d &&
  d <= m.ends_on &&
  !m.freezes.some((f) => f.starts <= d && d <= f.ends);
export const usable = (m: Member) => covers(m, m.today);
const post = <T,>(path: string, body: object = {}) =>
  portal<T>('customer', path, body, 'POST');

export function Fitness({
  view,
  focus,
  account,
  places,
  reload,
}: {
  view: (typeof tabs)[number][0];
  focus: string;
  account: CustomerAccountSummary;
  places: MarketplaceBusinessCard[] | null;
  reload: () => Promise<void>;
}) {
  const {
    memberships: plans,
    classBookings: bookings,
    attendance: visits,
  } = account;
  const gyms = new Map([
    ...plans.map((m) => [m.business_slug, m.business_name] as const),
    ...(places || [])
      .filter((p) => p.categoryCode === 'gym')
      .map((p) => [p.slug, p.name] as const),
  ]);
  const [choice, choose] = useState(focus);
  const gym = gyms.has(choice) ? choice : gyms.keys().next().value;
  const [schedule, setSchedule] = useState<ClassSessionDto[] | null>(null);
  const [retry, refresh] = useState(0);
  const [error, fail] = useState('');
  const [notice, say] = useState('');
  const [busy, lock] = useState(false);
  const [order, pay] = useState<PaymentOrderDto | null>(null);
  const [month, filter] = useState('');
  const [start, setStart] = useState('');
  const [freeze, setFreeze] = useState('');
  const [dateFilter, pick] = useState('');
  useEffect(() => {
    if (view !== 'classes' || !gym) return;
    let live = true;
    setSchedule(null);
    portal<ClassSessionDto[]>(
      'customer',
      'marketplace/businesses/' + gym + '/classes',
    )
      .then((rows) => {
        if (live) setSchedule(rows);
      })
      .catch((e) => {
        if (live) {
          fail(e.message);
          setSchedule([]);
        }
      });
    return () => {
      live = false;
    };
  }, [view, gym, retry]);
  async function run(fn: () => Promise<string>) {
    if (busy) return;
    lock(true);
    fail('');
    say('');
    try {
      say(await fn());
    } catch (e) {
      fail((e as Error).message);
    } finally {
      await reload();
      refresh((x) => x + 1);
      lock(false);
    }
  }
  const upcoming = bookings
    .filter(
      (b) =>
        ['booked', 'waitlisted'].includes(b.status) &&
        b.session_status === 'scheduled' &&
        Date.parse(b.ends_at) > Date.now(),
    )
    .reverse();
  const shown = (schedule || []).filter(
    (c) =>
      c.businessId &&
      (!dateFilter || day(c.startsAt) === dateFilter) &&
      Date.parse(c.startsAt) > Date.now() &&
      !upcoming.some((b) => b.class_session_id === c.id),
  );
  const members =
    view === 'passes'
      ? plans
          .filter(usable)
          .sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
      : plans;
  const history = visits.filter((v) => day(v.checked_in_at).startsWith(month));
  const past = bookings.filter(
    (b) => day(b.starts_at).startsWith(month) && !upcoming.includes(b),
  );
  return (
    <section className="fitness">
      <header>
        <div>
          <small>Turno / Fitness</small>
          <h1>{tabs.find((t) => t[0] === view)?.[1]}</h1>
        </div>
        <a href="/explore?category=gym">
          Find a gym <ArrowUpRight size={18} />
        </a>
      </header>
      <nav aria-label="Fitness">
        {tabs.map(([id, label, Icon]) => (
          <a
            key={id}
            href={'#' + id}
            aria-current={view === id ? 'page' : undefined}
          >
            <Icon size={18} />
            {label}
          </a>
        ))}
      </nav>
      {error && (
        <p role="alert">
          {error}{' '}
          <button
            onClick={() => {
              fail('');
              refresh((x) => x + 1);
              void reload();
            }}
          >
            Refresh
          </button>
        </p>
      )}
      {(busy || notice) && <p role="status">{busy ? 'Updating…' : notice}</p>}
      {order && (
        <article>
          <h2>{formatMoney(order.amountMinor, order.currency)}</h2>
          {order.mockMode ? (
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post(
                    'payments/orders/' + order.id + '/simulate-capture',
                  );
                  pay(null);
                  return 'Test payment completed.';
                })
              }
            >
              Complete test payment
            </button>
          ) : (
            <RazorpayPayment key={order.id} order={order} onPaid={() => {
              pay(null);
              say('Payment confirmed.');
              void reload();
            }} />
          )}
        </article>
      )}
      {(view === 'memberships' || view === 'passes') && (
        <>
          {!members.length && (
            <article>
              <h2>
                {view === 'passes'
                  ? 'No passes available today'
                  : 'Your plans will appear here'}
              </h2>
              <p>
                Active memberships include a single-use QR pass for check-in.
              </p>
              <a
                href={
                  view === 'passes' ? '#memberships' : '/explore?category=gym'
                }
              >
                {view === 'passes' ? 'Manage memberships' : 'Explore gyms'} →
              </a>
            </article>
          )}
          <div className="fit-grid">
            {members.map((m) => {
              const pause = m.freezes.find((f) =>
                ['scheduled', 'active'].includes(f.status),
              );
              const days = m.freeze_days - m.total_frozen_days;
              const left =
                Math.round(
                  (Date.parse(m.ends_on) - Date.parse(m.today)) / 86400000,
                ) + 1;
              const future = m.starts_on > m.today;
              const pending = m.status === 'pending_payment';
              const status = pending
                ? 'Payment pending'
                : m.status !== 'active'
                  ? m.status
                  : future
                    ? 'Upcoming'
                    : left < 1
                      ? 'Expired'
                      : usable(m)
                        ? left + ' days left'
                        : 'Frozen';
              return (
                <article key={m.id}>
                  <div className="fit-ticket">
                    <small>{status}</small>
                    <h2>{m.business_name}</h2>
                    <p>
                      {m.plan_name} · {m.home_branch_name}
                    </p>
                    {m.starts_on && m.ends_on && (
                      <>
                        <strong>
                          {date(m.starts_on)} – {date(m.ends_on)}
                        </strong>
                        {usable(m) && (
                          <progress
                            aria-label="Membership time remaining"
                            value={left}
                            max={
                              1 +
                              (Date.parse(m.ends_on) -
                                Date.parse(m.starts_on)) /
                                86400000
                            }
                          />
                        )}
                      </>
                    )}
                  </div>
                  {view === 'passes' ? (
                    <>
                      <p>
                        Show this code at reception. Generate a new one for each
                        visit.
                      </p>
                      <MembershipPass member={m.id} />
                    </>
                  ) : (
                    <>
                      {m.trainers.length > 0 && (
                        <p>Training with {m.trainers.join(', ')}</p>
                      )}
                      {pause && (
                        <p>
                          Freeze · {date(pause.starts)} – {date(pause.ends)}
                        </p>
                      )}
                      <div className="fit-tools">
                        {usable(m) && (
                          <a className="fit-action" href={'#passes/' + m.id}>
                            Show pass
                          </a>
                        )}
                        <a href={'#classes/' + m.business_slug}>Classes</a>
                        <a href={'/book/' + m.business_slug + '#plans'}>
                          Gym details
                        </a>
                      </div>
                      {usable(m) &&
                        !pause &&
                        !m.renewed &&
                        days > 0 &&
                        m.freeze_count > m.freezes.length && (
                          <>
                            <button
                              className="fit-light"
                              onClick={() => {
                                setFreeze(freeze === m.id ? '' : m.id);
                                setStart('');
                              }}
                            >
                              Freeze membership · {days} days available
                            </button>
                            {freeze === m.id && (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const endsOn = new FormData(
                                    e.currentTarget,
                                  ).get('end');
                                  void run(async () => {
                                    await post(
                                      'memberships/' + m.id + '/freeze',
                                      { startsOn: start, endsOn },
                                    );
                                    setFreeze('');
                                    return 'Freeze saved.';
                                  });
                                }}
                              >
                                <label>
                                  From
                                  <input
                                    required
                                    type="date"
                                    min={m.today}
                                    max={m.ends_on}
                                    value={start}
                                    onChange={(e) => setStart(e.target.value)}
                                  />
                                </label>
                                <label>
                                  Through
                                  <input
                                    required
                                    name="end"
                                    type="date"
                                    min={start || m.today}
                                    max={
                                      start
                                        ? [
                                            m.ends_on,
                                            new Date(
                                              Date.parse(start) +
                                                (days - 1) * 86400000,
                                            )
                                              .toISOString()
                                              .slice(0, 10),
                                          ].sort()[0]
                                        : m.ends_on
                                    }
                                  />
                                </label>
                                <button disabled={busy}>Confirm freeze</button>
                              </form>
                            )}
                          </>
                        )}
                      {m.renewed && <p>Renewal already created</p>}
                      {(pending ||
                        (!future &&
                          !pause &&
                          !m.renewed &&
                          m.renewable &&
                          ['active', 'expired'].includes(m.status))) && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (
                              !pending &&
                              !window.confirm(
                                'Renew for ' +
                                  formatMoney(m.price, m.currency) +
                                  '? Your new term starts after your current plan ends or today if expired.',
                              )
                            )
                              return;
                            void run(async () => {
                              pay(null);
                              const member = pending
                                ? m
                                : await post<{ id: string }>(
                                    'memberships/purchase',
                                    {
                                      renewedFromId: m.id,
                                      planId: m.plan_id,
                                      businessId: m.business_id,
                                      homeBranchId: m.home_branch_id,
                                    },
                                  );
                              const o = await post<PaymentOrderDto>(
                                'payments/orders/membership',
                                { membershipId: member.id },
                              );
                              if (o.status === 'paid')
                                return 'Payment received.';
                              pay(o);
                              return 'Review your payment above the plans.';
                            });
                          }}
                        >
                          {pending
                            ? 'Continue payment'
                            : 'Renew · ' +
                              formatMoney(m.price, m.currency) +
                              ' / ' +
                              m.duration_count +
                              ' ' +
                              m.duration_unit +
                              (m.duration_count > 1 ? 's' : '')}
                        </button>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
      {view === 'classes' && (
        <>
          {!!upcoming.length && (
            <>
              <h2>My classes</h2>
              {upcoming.map((b) => (
                <article className="fit-row" key={b.id}>
                  <div>
                    <small>
                      {b.status}
                      {b.waitlist_position ? ' · #' + b.waitlist_position : ''}
                    </small>
                    <h3>{b.title}</h3>
                    <strong>{stamp(b.starts_at)}</strong>
                    <p>
                      {[b.business_name, b.branch_name, b.trainer]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {Date.parse(b.starts_at) > Date.now() && (
                    <button
                      disabled={busy}
                      className="fit-light"
                      onClick={() => {
                        if (
                          window.confirm(
                            'Release your place in ' + b.title + '?',
                          )
                        )
                          void run(async () => {
                            await post(
                              'classes/' + b.class_session_id + '/cancel',
                            );
                            return 'Reservation cancelled.';
                          });
                      }}
                    >
                      {b.status === 'booked'
                        ? 'Cancel booking'
                        : 'Leave waitlist'}
                    </button>
                  )}
                </article>
              ))}
            </>
          )}
          <h2>Class schedule</h2>
          {gym ? (
            <>
              <div className="fit-tools">
                <select
                  aria-label="Gym"
                  value={gym}
                  onChange={(e) => {
                    if (gym === e.target.value) return;
                    choose(e.target.value);
                    pick('');
                    fail('');
                    say('');
                    setSchedule(null);
                  }}
                >
                  {Array.from(gyms, ([slug, name]) => (
                    <option key={slug} value={slug}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Class date"
                  value={dateFilter}
                  onChange={(e) => pick(e.target.value)}
                >
                  <option value="">All dates</option>
                  {Array.from(
                    new Set((schedule || []).map((c) => day(c.startsAt))),
                    (d) => (
                      <option key={d} value={d}>
                        {date(d)}
                      </option>
                    ),
                  )}
                </select>
              </div>
              {!schedule ? (
                <p role="status">Loading classes…</p>
              ) : !shown.length && !error ? (
                <p>No more classes on this schedule.</p>
              ) : (
                shown.map((c) => {
                  const free = c.capacity - c.bookedCount;
                  const full =
                    free <= 0 && c.waitlistedCount >= c.waitlistCapacity;
                  const member = plans.find(
                    (m) =>
                      m.business_id === c.businessId &&
                      covers(m, day(c.startsAt)) &&
                      (m.scope === 'all_branches' ||
                        m.home_branch_id === c.branchId),
                  );
                  return (
                    <article className="fit-row" key={c.id}>
                      <div>
                        <small>
                          {stamp(c.startsAt)} · {minutes(c.startsAt, c.endsAt)}{' '}
                          min
                        </small>
                        <h3>{c.title}</h3>
                        <p>
                          {[c.trainerName, c.branchName, c.facilityName]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <div>
                        <p>
                          {free > 0
                            ? free + ' spots left'
                            : c.waitlistedCount + ' waiting'}
                        </p>
                        <button
                          disabled={busy || full}
                          onClick={() =>
                            run(async () => {
                              const r = await post<{ status: string }>(
                                'classes/' + c.id + '/book',
                                { membershipId: member?.id },
                              );
                              return (
                                c.title +
                                (r.status === 'booked'
                                  ? ' booked.'
                                  : ' added to your waitlist.')
                              );
                            })
                          }
                        >
                          {full
                            ? 'Full'
                            : free > 0
                              ? 'Book class'
                              : 'Join waitlist'}
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </>
          ) : (
            <p>
              No gyms available. <a href="/explore?category=gym">Browse gyms</a>
            </p>
          )}
        </>
      )}
      {view === 'attendance' && (
        <>
          <div className="fit-tools">
            <input
              type="month"
              aria-label="Attendance month"
              value={month}
              onChange={(e) => filter(e.target.value)}
            />
            <button className="fit-light" onClick={() => filter('')}>
              All time
            </button>
          </div>
          <div className="fit-stats">
            {[
              [history.length, 'Gym visits'],
              [
                history.reduce(
                  (sum, v) =>
                    sum +
                    (v.checked_out_at
                      ? minutes(v.checked_in_at, v.checked_out_at)
                      : 0),
                  0,
                ),
                'Minutes logged',
              ],
              [
                past.filter((b) => b.status === 'attended').length,
                'Classes attended',
              ],
            ].map(([value, label]) => (
              <div key={label}>
                <h2>{value}</h2>
                {label}
              </div>
            ))}
          </div>
          <h2>Check-ins</h2>
          {!history.length && <p>No visits recorded for this period.</p>}
          {history.map((v) => (
            <article key={v.id} className="fit-row">
              <div>
                <small>
                  {v.method} · {stamp(v.checked_in_at)}
                </small>
                <h3>{v.business_name}</h3>
                <p>
                  {[v.branch_name, v.facility_name].filter(Boolean).join(' · ')}
                </p>
              </div>
              <strong>
                {v.checked_out_at
                  ? 'Out · ' +
                    stamp(v.checked_out_at) +
                    ' · ' +
                    minutes(v.checked_in_at, v.checked_out_at) +
                    ' min'
                  : 'Checked in'}
              </strong>
            </article>
          ))}
          <h2>Class history</h2>
          {!past.length && <p>No class history for this period.</p>}
          {past.map((b) => (
            <article key={b.id} className="fit-row">
              <div>
                <small>{stamp(b.starts_at)}</small>
                <h3>{b.title}</h3>
                {b.business_name} · {b.branch_name}
              </div>
              <strong>
                {b.session_status === 'cancelled'
                  ? 'Cancelled'
                  : b.status === 'booked'
                    ? 'Attendance pending'
                    : b.status.replace('_', ' ')}
              </strong>
            </article>
          ))}
        </>
      )}
    </section>
  );
}

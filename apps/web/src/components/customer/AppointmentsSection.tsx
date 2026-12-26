'use client';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Clock3,
  MapPin,
  Search,
  Star,
  Dumbbell,
  Sparkles,
} from 'lucide-react';
import { MembershipPass } from './MembershipPass';
import { portal } from '@/lib/portal-client';
import {
  type CustomerAppointment as Visit,
  type CustomerMembership,
  type CustomerClassBooking,
  type ProviderSlotOption,
  formatIstDateTime,
  formatIstTimeOnly,
  formatMoney,
  todayIstInput,
} from './types';
import './Visits.css';

const label = (s: string) => s.replaceAll('_', ' ');
const minutes = (a: Visit) =>
  Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60000);
function group(a: Visit) {
  if (['cancelled', 'expired'].includes(a.status)) return 'cancelled';
  return ['completed', 'rescheduled', 'no_show'].includes(a.status) ||
    Date.parse(a.ends_at) < Date.now()
    ? 'history'
    : 'appointments';
}
function NewTime({
  visit: a,
  select,
  value,
}: {
  visit: Visit;
  select: (value: string) => void;
  value: string;
}) {
  const [date, setDate] = useState(todayIstInput),
    [slots, setSlots] = useState<ProviderSlotOption[]>([]),
    [loading, load] = useState(true),
    [error, fail] = useState('');
  useEffect(() => {
    let live = true;
    if (!date) {
      load(false);
      return;
    }
    load(true);
    fail('');
    setSlots([]);
    const args = new URLSearchParams({ date, branchId: a.branch_id });
    if (a.service_ids?.length > 1)
      args.set('serviceIds', a.service_ids.join(','));
    else args.set('serviceId', a.service_id);
    if (a.resource_id) args.set('resourceId', a.resource_id);
    portal<ProviderSlotOption[] | { slots: ProviderSlotOption[] }>(
      'customer',
      'marketplace/providers/' + a.provider_id + '/slots?' + args,
    )
      .then((r) => {
        if (live)
          setSlots(
            (Array.isArray(r) ? r : r.slots).filter(
              (s) =>
                s.available &&
                Date.parse(s.startsAt) > Date.now() &&
                Date.parse(s.startsAt) !== Date.parse(a.starts_at) &&
                Date.parse(s.endsAt) - Date.parse(s.startsAt) ===
                  minutes(a) * 60000,
            ),
          );
      })
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) load(false);
      });
    return () => {
      live = false;
    };
  }, [date, a]);
  return (
    <>
      <label>
        New date
        <input
          type="date"
          required
          min={todayIstInput()}
          value={date}
          onChange={(e) => {
            select('');
            setDate(e.target.value);
            setSlots([]);
          }}
        />
      </label>
      <div className="vs-times" aria-label="Available times">
        {slots.map((s) => (
          <button
            key={s.startsAt}
            type="button"
            aria-pressed={value === s.startsAt}
            onClick={() => select(s.startsAt)}
          >
            {formatIstTimeOnly(s.startsAt)}
          </button>
        ))}
      </div>
      <p role="status">
        {loading
          ? 'Checking availability…'
          : error ||
            (!date
              ? 'Choose a date.'
              : !slots.length
                ? 'No matching times. Try another day.'
                : value
                  ? 'New visit · ' + formatIstDateTime(value) + ' IST'
                  : 'Choose a time in IST.')}
      </p>
    </>
  );
}
function Detail({
  visit: a,
  all,
  reload,
}: {
  visit: Visit;
  all: Visit[];
  reload: () => Promise<void>;
}) {
  const [action, change] = useState<'' | 'cancel' | 'review' | 'reschedule'>(
      '',
    ),
    [reason, note] = useState(''),
    [rating, rate] = useState(0),
    [start, select] = useState(''),
    [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [notice, notify] = useState('');
  const cutoff =
    Date.parse(a.starts_at) - Number(a.window_minutes ?? 60) * 60000;
  const editable = a.status === 'scheduled' && Date.now() <= cutoff;
  const follow = all.find((v) => v.rescheduled_from_id === a.id);
  const address = [a.address_line1, a.city].filter(Boolean).join(', ');
  const back = group(a);
  const rebook = new URLSearchParams({
    branch: a.branch_id,
    service: a.service_ids?.join(',') || a.service_id,
    provider: a.provider_id,
  });
  function reset() {
    change('');
    fail('');
    note('');
    select('');
    rate(0);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !action) return;
    lock(true);
    fail('');
    try {
      const result = await portal<{ id?: string }>(
        'customer',
        'appointments/' + a.id + '/' + action,
        action === 'cancel'
          ? { reason: reason.trim() || undefined }
          : action === 'review'
            ? { rating, comment: reason.trim() || undefined }
            : { startsAt: start },
        'POST',
      );
      notify(
        action === 'review'
          ? 'Review submitted.'
          : action === 'cancel'
            ? 'Appointment cancelled.'
            : 'Appointment rescheduled.',
      );
      reset();
      await reload();
      if (action === 'reschedule' && result.id)
        location.hash = 'appointments/' + result.id;
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <section className="vs">
      <a className="vs-back" href={'#' + back}>
        <ArrowLeft size={17} />
        My bookings
      </a>
      <header>
        <div>
          <small>{label(a.status)}</small>
          <h1>{a.service_name}</h1>
          <p>
            {a.business_name} · {a.branch_name}
          </p>
        </div>
        <CalendarDays size={50} />
      </header>
      <div className="vs-layout">
        <div>
          <h2>Visit details</h2>
          <dl>
            {[
              [
                'When',
                formatIstDateTime(a.starts_at) +
                  ' IST · ' +
                  minutes(a) +
                  ' min',
              ],
              ['With', a.provider_name],
              ['Booked for', a.attendee || 'Myself'],
              ['Where', address || a.branch_name],
              ['Price', formatMoney(Number(a.price_minor), a.currency)],
              ['Payment', label(a.payment_status)],
              ['Reference', a.id],
              ...(a.reason ? [['Visit notes', a.reason]] : []),
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="vs-links">
            <a href={'/book/' + a.business_slug}>
              View business <ArrowRight size={16} />
            </a>
            {address && (
              <a
                href={
                  'https://www.google.com/maps/search/?api=1&query=' +
                  encodeURIComponent(a.business_name + ', ' + address)
                }
                target="_blank"
                rel="noreferrer"
              >
                <MapPin size={16} />
                Directions
              </a>
            )}
          </div>
          <h2>Booking timeline</h2>
          <ol>
            {a.events?.length ? (
              a.events.map((e, i) => (
                <li key={i}>
                  {label(e.name)} <span>{formatIstDateTime(e.at)} IST</span>
                </li>
              ))
            ) : (
              <li>
                Created <span>{formatIstDateTime(a.created_at)} IST</span>
              </li>
            )}
          </ol>
        </div>
        <aside>
          {notice && <p role="status">{notice}</p>}
          {!action ? (
            <>
              <h2>Manage visit</h2>
              {a.status === 'scheduled' && (
                <p>
                  {editable
                    ? 'Changes and cancellation close ' +
                      formatIstDateTime(new Date(cutoff).toISOString()) +
                      ' IST.'
                    : 'Online changes have closed. Contact the business for help.'}
                </p>
              )}
              {a.status === 'held' && (
                <p>Awaiting payment. This reservation is temporary.</p>
              )}
              {!notice && editable && (
                <button
                  className="vs-main"
                  onClick={() => change('reschedule')}
                >
                  Reschedule
                </button>
              )}
              {!notice && (editable || a.status === 'held') && (
                <button className="vs-danger" onClick={() => change('cancel')}>
                  Cancel appointment
                </button>
              )}
              {follow && (
                <a className="vs-main" href={'#appointments/' + follow.id}>
                  View updated booking
                </a>
              )}
              {back !== 'appointments' && !follow && (
                <a
                  className="vs-main"
                  href={'/book/' + a.business_slug + '?' + rebook}
                >
                  Book again <ArrowRight size={17} />
                </a>
              )}
              {a.status === 'completed' &&
                (a.review_rating ? (
                  <p>Your rating · {a.review_rating}/5</p>
                ) : (
                  !notice && (
                    <button onClick={() => change('review')}>
                      Rate this visit
                    </button>
                  )
                ))}
              <a href="#support">Get help</a>
            </>
          ) : (
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                <h2>
                  {action === 'cancel'
                    ? 'Cancel this appointment?'
                    : action === 'review'
                      ? 'Rate your visit'
                      : 'Choose a new time'}
                </h2>
                {action === 'reschedule' ? (
                  <NewTime visit={a} value={start} select={select} />
                ) : (
                  <>
                    {action === 'review' ? (
                      <>
                        <p>
                          Your rating and comment will be public. Leave out
                          private details.
                        </p>
                        <div className="vs-stars">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              type="button"
                              key={n}
                              aria-label={n + ' stars'}
                              aria-pressed={n === rating}
                              onClick={() => rate(n)}
                            >
                              <Star fill={rating >= n ? '#ffb73d' : 'none'} />
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p>
                        This releases your slot on{' '}
                        {formatIstDateTime(a.starts_at)} IST. This action cannot
                        be undone.
                      </p>
                    )}
                    <label>
                      {action === 'cancel' ? 'Reason' : 'Comment'} (optional)
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={reason}
                        onChange={(e) => note(e.target.value)}
                      />
                    </label>
                  </>
                )}
                {error && <p role="alert">{error}</p>}
                <button
                  className={action === 'cancel' ? 'vs-red' : 'vs-main'}
                  disabled={
                    busy ||
                    (action === 'review' && !rating) ||
                    (action === 'reschedule' && !start)
                  }
                >
                  {busy
                    ? 'Saving…'
                    : action === 'cancel'
                      ? 'Confirm cancellation'
                      : action === 'review'
                        ? 'Publish review'
                        : 'Confirm new time'}
                </button>
                <button type="button" onClick={reset}>
                  {action === 'review' ? 'Back' : 'Keep original booking'}
                </button>
              </fieldset>
            </form>
          )}
        </aside>
      </div>
    </section>
  );
}
export function AppointmentsSection({
  appointments,
  memberships,
  classBookings,
  onReload,
  view,
  visitId,
}: {
  appointments: Visit[];
  memberships: CustomerMembership[];
  classBookings: CustomerClassBooking[];
  onReload: () => Promise<void>;
  view: string;
  visitId: string;
}) {
  const [query, search] = useState('');
  const visit = appointments.find((a) => a.id === visitId);
  if (visitId)
    return visit ? (
      <Detail
        key={visit.id}
        visit={visit}
        all={appointments}
        reload={onReload}
      />
    ) : (
      <section className="vs">
        <h2>Booking unavailable</h2>
        <a href="#appointments">Return to bookings</a>
      </section>
    );
  const list = appointments
    .filter(
      (a) =>
        group(a) === view &&
        [
          a.service_name,
          a.business_name,
          a.provider_name,
          a.branch_name,
          a.attendee,
          a.status,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (Date.parse(a.starts_at) - Date.parse(b.starts_at)) *
        (view === 'appointments' ? 1 : -1),
    );
  return (
    <section className="vs">
      <header>
        <div>
          <small>Your account</small>
          <h1>
            {view === 'memberships'
              ? 'Memberships & classes'
              : view === 'history'
                ? 'Visit history'
                : 'My bookings'}
          </h1>
        </div>
        <a href="/explore" className="vs-main">
          <CalendarPlus size={18} />
          New booking
        </a>
      </header>
      <nav aria-label="Booking views">
        {[
          ['appointments', 'Upcoming'],
          ['queues', 'Live queues'],
          ['history', 'Visit history'],
          ['cancelled', 'Cancelled'],
          ['memberships', 'Memberships'],
        ].map(([id, title]) => (
          <a
            key={id}
            href={'#' + id}
            aria-current={view === id ? 'page' : undefined}
          >
            {title}
          </a>
        ))}
      </nav>
      {view === 'memberships' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-[#dbe8f1] bg-white p-5">
            <div className="flex items-center gap-2 border-b border-[#dbe8f1] pb-3">
              <Dumbbell className="h-4 w-4 text-[#09283b]" aria-hidden="true" />
              <h3 className="text-base font-semibold">
                Memberships ({memberships.length})
              </h3>
            </div>
            {memberships.length === 0 ? (
              <p className="text-sm text-[#536d7e]">No memberships yet.</p>
            ) : (
              <ul className="space-y-3">
                {memberships.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-xl border border-[#dbe8f1] bg-[#eef8ff] p-4 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#09283b]">
                        {m.plan_name || 'Membership'}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold capitalize text-[#09283b]">
                        {m.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#436175]">
                      {m.business_name}
                      {m.home_branch_name ? ` · ${m.home_branch_name}` : ''}
                    </p>
                    <p className="mt-2 font-mono text-xs text-[#536d7e]">
                      {m.starts_on} – {m.ends_on}
                    </p>
                    {m.status === 'active' && <MembershipPass member={m.id} />}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-[#dbe8f1] bg-white p-5">
            <div className="flex items-center gap-2 border-b border-[#dbe8f1] pb-3">
              <Sparkles className="h-4 w-4 text-[#00649c]" aria-hidden="true" />
              <h3 className="text-base font-semibold">
                Class bookings ({classBookings.length})
              </h3>
            </div>
            {classBookings.length === 0 ? (
              <p className="text-sm text-[#536d7e]">No class bookings yet.</p>
            ) : (
              <ul className="space-y-3">
                {classBookings.map((cb) => (
                  <li
                    key={cb.id}
                    className="rounded-xl border border-[#dbe8f1] bg-[#eef8ff] p-4 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{cb.title}</span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium capitalize">
                        {cb.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#436175]">
                      {cb.business_name} · {cb.branch_name}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[#536d7e]">
                      {formatIstDateTime(cb.starts_at)} IST
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <>
          <div className="vs-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search visits"
              placeholder="Search visits"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {!list.length && (
            <div className="vs-empty">
              <CalendarDays size={38} />
              <h2>
                {query
                  ? 'No matching visits'
                  : view === 'appointments'
                    ? 'No upcoming appointments'
                    : view === 'history'
                      ? 'No past visits yet'
                      : 'No cancelled bookings'}
              </h2>
              {query ? (
                <button onClick={() => search('')}>Clear search</button>
              ) : (
                <a href="/explore">
                  Explore services <ArrowRight size={17} />
                </a>
              )}
            </div>
          )}
          {list.map((a) => (
            <a key={a.id} className="vs-card" href={'#appointments/' + a.id}>
              <div className="vs-date">
                {new Date(a.starts_at).toLocaleDateString('en-IN', {
                  month: 'short',
                  timeZone: 'Asia/Kolkata',
                })}
                <b>
                  {new Date(a.starts_at).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    timeZone: 'Asia/Kolkata',
                  })}
                </b>
              </div>
              <div>
                <small>{label(a.status)}</small>
                <h2>{a.service_name}</h2>
                <p>
                  {a.business_name} · {a.branch_name}
                </p>
                <p>
                  {a.provider_name}
                  {a.attendee ? ' · For ' + a.attendee : ''}
                </p>
              </div>
              <div>
                <strong>
                  <Clock3 size={16} />
                  {formatIstDateTime(a.starts_at)} IST
                </strong>
                <p>
                  {formatMoney(Number(a.price_minor), a.currency)} ·{' '}
                  {label(a.payment_status)}
                </p>
              </div>
              <span>
                View details <ArrowRight size={16} />
              </span>
            </a>
          ))}
        </>
      )}
    </section>
  );
}

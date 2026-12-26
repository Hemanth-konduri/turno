'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Users,
  Store,
  Layers,
  RefreshCw,
  Search,
  ArrowUpRight,
} from 'lucide-react';
import type { AppointmentDto } from '@turno/shared';
import { SignOut } from '@/components/auth/SignOut';
import { Stethoscope, Scissors } from 'lucide-react';
import {
  Dumbbell,
  ChartColumn,
  CheckCheck,
  ChevronRight,
  ArrowRight,
  LayoutDashboard,
  Menu,
  X,
} from 'lucide-react';
import Gym from './Gym';
import Salon from './Salon';
import Clinic from './Clinic';
import QueueDesk from './QueueDesk';
import { advance } from './actions';

type Booking = Pick<
  AppointmentDto,
  | 'id'
  | 'customerName'
  | 'branchId'
  | 'branchName'
  | 'providerName'
  | 'serviceName'
  | 'startsAt'
  | 'status'
>;
import Directory, { type DirectoryProps } from './Directory';

interface Props extends Omit<DirectoryProps, 'tab'> {
  gym: boolean;
  salon: boolean;
  hospital: boolean;
  name: string;
  user: string;
  day: string;
  today: string;
  metrics: {
    todayAppointments: number;
    waitingInQueue: number;
    completedToday: number;
  };
  appointments: Booking[] | null;
}

import { useDeskData } from './DeskUI';
import '@/components/admin/Admin.css';
import './Workspace.css';
type Rights = {
  members?: boolean;
  checkin?: boolean;
  plans?: boolean;
  classes?: boolean;
  schedule?: boolean;
  own?: string[];
  reports?: boolean;
  patients?: boolean;
  reception?: boolean;
  book?: boolean;
  bill?: boolean;
  manage?: boolean;
};
type Access = Rights & { rights?: Rights };
const actions = new Map([
  ['scheduled', 'Check in'],
  ['checked_in', 'Start visit'],
  ['in_progress', 'Complete'],
]);
const control =
  'min-h-11 rounded-xl border border-black/10 bg-white px-3 text-sm';

export default function Workspace({
  gym,
  salon,
  hospital,
  management,
  slug,
  name,
  user,
  day,
  today,
  metrics,
  branches,
  services,
  providers,
  appointments,
}: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [desk, setDesk] = useState<{
    initialBranch?: string;
    initialSession?: string;
  }>({});
  const [tab, select] = useState<string>('Overview');
  const [query, search] = useState('');
  const [branch, filter] = useState('');
  const [message, report] = useState('');
  const rows = appointments?.filter(
    (a) =>
      (!branch || branch === a.branchId) &&
      [
        a.customerName,
        a.serviceName,
        a.providerName,
        a.status.replaceAll('_', ' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function update(a: Booking) {
    if (
      a.status === 'in_progress' &&
      !window.confirm('Complete the visit for ' + a.customerName + '?')
    )
      return;
    report('');
    start(async () => {
      try {
        report((await advance(a.id, a.status)) || 'Appointment updated.');
      } catch {
        report('Could not confirm the update. Refresh to check the status.');
      }
    });
  }

  const [drawer, show] = useState(false);
  const [filterBy, refine] = useState('All');
  const [tool, openTool] = useState('');
  const [find, setFind] = useState('');
  const [hour, setHour] = useState<number | null>(null);
  const speciality = gym ? 'Gym' : salon ? 'Salon' : 'Clinic';
  const Icon = gym ? Dumbbell : salon ? Scissors : Stethoscope;
  const title = gym
    ? 'Gym & fitness'
    : salon
      ? 'Salon & beauty'
      : 'Clinic & hospital';
  const people = gym ? 'Trainers' : salon ? 'Stylists' : 'Doctors';
  const menu = [
    ['Overview', LayoutDashboard],
    ['Schedule', CalendarDays],
    [speciality, Icon],
    ['Live queue', Clock3],
    ['Activity', ChartColumn],
    ['Team', Users],
    ['Services', Layers],
    ['Branches', Store],
  ] as const;
  const route = (key: string) => '#' + key.toLowerCase().replaceAll(' ', '-');
  useEffect(() => {
    function sync() {
      const [page, sub] = location.hash.slice(1).split('/');
      const next =
        menu.find(([label]) => route(label) === '#' + page)?.[0] || 'Overview';
      select(next);
      openTool(sub || '');
      show(false);
      setFind('');
      report('');
      window.scrollTo(0, 0);
    }
    sync();
    setHour(new Date().getHours());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [speciality]);
  const visit = (key: string, sub = '') => {
    location.hash = route(key) + (sub ? '/' + sub : '');
    show(false);
    setFind('');
  };
  const local = (a: Booking) =>
    new Date(a.startsAt).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone:
        branches.find((b) => b.id === a.branchId)?.timezone || 'Asia/Kolkata',
    });
  const dateText = (v: string) =>
    new Date(v).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const providersHere = providers.filter(
    (p) =>
      p.status === 'active' &&
      (gym
        ? p.provider_type === 'trainer'
        : hospital
          ? p.provider_type === 'doctor'
          : ['stylist', 'beautician', 'other'].includes(p.provider_type)),
  );
  const [branchChoice, chooseBranch] = useState('');
  const activeBranches = branches.filter((b) => b.status === 'active');
  const serviceCount = services.filter((s) => s.is_active).length;
  const firstBranch =
    branches.find(
      (b) => b.id === branchChoice && (!gym || b.status === 'active'),
    ) ??
    branches.find((b) => b.status === 'active') ??
    (gym ? undefined : branches[0]);
  const isHome = tab === 'Overview';
  const dayTotal = metrics.completedToday + metrics.todayAppointments;
  const slots = appointments || [];
  const active = slots.filter((a) => actions.has(a.status));
  const priority =
    active.find((a) => a.status === 'in_progress') ||
    active.find((a) => a.status === 'checked_in') ||
    active[0];
  const selected = slots.filter(
    (a) =>
      filterBy === 'All' ||
      (filterBy === 'Open'
        ? actions.has(a.status)
        : a.status === filterBy.toLowerCase()),
  );
  const [version, reload] = useState(0);
  const localDay = firstBranch
    ? new Intl.DateTimeFormat('sv-SE', {
        timeZone: firstBranch.timezone,
      }).format(new Date())
    : today;
  const { data: access, state: accessState } = useDeskData<Access>(
    firstBranch?.id || '',
    isHome && firstBranch ? (hospital ? 'access' : 'overview') : '',
    salon ? { date: localDay } : {},
    version,
    gym ? 'gym' : salon,
  );
  const rights = access?.rights ?? access;
  const shortcuts = rights
    ? (hospital
        ? [
            'Consultations',
            rights.reception && 'Reception',
            rights.patients && 'Patients',
            (rights.schedule || rights.own?.length) && 'Doctor schedules',
          ]
        : salon
          ? [
              rights.book && 'New booking',
              'Bookings',
              rights.manage && 'Chairs & resources',
              rights.bill && 'Billing',
              rights.manage && 'Packages',
              (rights.schedule || rights.own?.length) && 'Stylist schedules',
            ]
          : [
              rights.members && 'Members',
              rights.checkin && 'Attendance',
              rights.plans && 'Plans',
              (rights.classes || rights.own?.length) && 'Classes',
              (rights.schedule || rights.own?.length) && 'Trainers',
            ]
      ).filter((v): v is string => typeof v === 'string')
    : [];
  if (rights?.reports) shortcuts.push('Reports');
  const target = (label: string) =>
    route(speciality) + '/' + label.toLowerCase().replaceAll(' ', '-');
  const links = menu
    .map(([key]) => ({
      label: key === speciality ? title : key,
      href: route(key),
    }))
    .concat(shortcuts.map((label) => ({ label, href: target(label) })));
  const hits = links.filter((x) =>
    x.label.toLowerCase().includes(find.toLowerCase()),
  );
  const side = (
    <div className="ad-side">
      <a href="#overview" className="ad-brand" onClick={() => show(false)}>
        <span>
          <CheckCheck size={23} />
        </span>
        turno
      </a>
      <div className="bw-location">
        <i>
          <Icon size={18} />
        </i>
        <div>
          <strong>{name}</strong>
          <p>{title}</p>
        </div>
      </div>
      <nav aria-label="Business sections">
        {menu.map(([label, Glyph], i) => (
          <div key={label}>
            {i === 5 && <small>Management</small>}
            <a
              href={route(label)}
              aria-current={tab === label ? 'page' : undefined}
              onClick={() => {
                show(false);
                if (label === 'Live queue') setDesk({});
                if (label === 'Schedule') {
                  search('');
                  filter('');
                }
              }}
            >
              <Glyph size={17} />
              {label === speciality ? speciality + ' desk' : label}
              {label === 'Live queue' && metrics.waitingInQueue > 0 && (
                <b>{metrics.waitingInQueue}</b>
              )}
            </a>
          </div>
        ))}
      </nav>
      <div className="ad-security">
        <Store size={18} />
        <strong>Public storefront</strong>
        <p>See what customers can book.</p>
        <a
          className="ad-btn"
          href={'/book/' + encodeURIComponent(slug)}
          target="_blank"
          rel="noopener noreferrer"
        >
          View page <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="ad-user">
        <i>{user[0]}</i>
        <div>
          <strong>{user}</strong>
          <p>{management ? 'Management' : 'Staff'}</p>
        </div>
      </div>
      <SignOut scope="business" />
    </div>
  );
  const stats = [
    [
      'Open appointments',
      metrics.todayAppointments,
      CalendarDays,
      'Schedule',
      'Today · IST',
    ],
    [people, providersHere.length, Users, 'Team', 'Active profiles'],
    [
      'Completed',
      metrics.completedToday,
      CheckCircle2,
      'Activity',
      'Today · IST',
    ],
    [
      'Live queue',
      metrics.waitingInQueue,
      Clock3,
      'Live queue',
      'Waiting or called',
    ],
  ] as const;
  const branchLinks = (initialBranch: string, initialSession?: string) => {
    setDesk({ initialBranch, initialSession });
    visit('Live queue');
  };
  const dateControl = (
    <input
      aria-label="Appointment date"
      type="date"
      className={control}
      value={day}
      disabled={pending}
      onChange={(e) => {
        const date = e.target.value;
        if (date)
          start(() =>
            router.replace('?date=' + date + route(tab), { scroll: false }),
          );
      }}
    />
  );
  return (
    <div className="ad bw">
      <aside className="ad-fixed" data-lenis-prevent="">
        {side}
      </aside>
      {drawer && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => show(false)}
          aria-label="Business navigation"
          data-lenis-prevent=""
        >
          <button
            className="ad-close"
            aria-label="Close menu"
            onClick={() => show(false)}
          >
            <X />
          </button>
          {side}
        </dialog>
      )}
      <div className="ad-work">
        <header className="ad-top">
          <button
            className="ad-mobile"
            aria-label="Open menu"
            onClick={() => show(true)}
          >
            <Menu />
          </button>
          <div className="ad-title">
            <h1>
              {isHome
                ? (hour === null
                    ? 'Welcome'
                    : 'Good ' +
                      (hour < 12
                        ? 'morning'
                        : hour < 17
                          ? 'afternoon'
                          : 'evening')) +
                  ', ' +
                  user.split(' ')[0]
                : tab === speciality
                  ? title
                  : tab}
            </h1>
            <p>
              {name} · {branches.length}{' '}
              {branches.length === 1 ? 'branch' : 'branches'}
            </p>
          </div>
          <button
            className="ad-refresh"
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
            disabled={pending}
            onClick={() => {
              report('');
              reload((n) => n + 1);
              start(() => router.refresh());
            }}
          >
            <RefreshCw
              size={16}
              className={pending ? 'motion-safe:animate-spin' : ''}
            />
          </button>
          <div
            className="ad-search"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setFind('');
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setFind('');
            }}
          >
            <Search size={16} />
            <input
              type="search"
              placeholder="Find tools"
              aria-label="Find tools"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
            {find && (
              <div>
                {hits.map((x) => (
                  <a key={x.href} href={x.href} onClick={() => setFind('')}>
                    {x.label}
                  </a>
                ))}
                {!hits.length && <p>No matching tools</p>}
              </div>
            )}
          </div>
          <a
            className="ad-bell"
            aria-label="Open live queue"
            href="#live-queue"
          >
            <Clock3 size={18} />
            {metrics.waitingInQueue > 0 && <i />}
          </a>
          <a
            className="ad-btn"
            href={
              isHome && shortcuts.length
                ? target(shortcuts[0])
                : isHome
                  ? route(speciality)
                  : '#overview'
            }
          >
            {isHome ? <Icon size={16} /> : <LayoutDashboard size={16} />}
            {isHome ? shortcuts[0] || speciality + ' desk' : 'Overview'}
          </a>
        </header>
        <main aria-busy={pending}>
          {pending && (
            <div className="bw-progress" role="status">
              Updating workspace…
            </div>
          )}
          {isHome && (
            <div className="ad-board">
              <div className="ad-strip">
                <strong>Today</strong>
                <span>
                  <CalendarDays size={15} />
                  {dateText(today)}
                </span>
                <div>
                  <a href="#schedule">
                    Appointments <b>{metrics.todayAppointments} open</b>
                  </a>
                  <a href="#live-queue">{metrics.waitingInQueue} in queue</a>
                  {management && <><a href="/business/workspace/setup">Workspace setup</a><a href="/business/workspace/website">Website</a><a href="/business/workspace/billing">Billing</a></>}
                  <a href="#services">
                    {serviceCount} active{' '}
                    {serviceCount === 1 ? 'service' : 'services'}
                  </a>
                </div>
                <a href="#schedule" aria-label="Open schedule">
                  <ArrowRight size={16} />
                </a>
              </div>
              <div className="ad-summary">
                <section className="ad-card ad-feature">
                  <div className="ad-line">
                    <span className="ad-live">
                      {priority ? priority.status.replaceAll('_', ' ') : title}
                    </span>
                    <div className="ad-stack">
                      {providersHere.slice(0, 4).map((p, i) => (
                        <i
                          key={p.id}
                          title={p.display_name}
                          className={['hospital', 'gym', 'salon'][i % 3]}
                        >
                          {p.display_name[0]}
                        </i>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h2>{priority?.serviceName || name}</h2>
                    <p>
                      {priority
                        ? [
                            dateText(day),
                            local(priority),
                            priority.providerName,
                            priority.branchName,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : appointments
                          ? 'No open appointments for ' + dateText(day)
                          : 'Schedule unavailable'}
                    </p>
                  </div>
                  <div className="ad-line">
                    <p>Today’s progress · IST</p>
                    <p>
                      {metrics.completedToday} of {dayTotal} complete
                    </p>
                  </div>
                  <div className="ad-bar">
                    <i
                      style={{
                        width:
                          (100 * metrics.completedToday) /
                            Math.max(dayTotal, 1) +
                          '%',
                      }}
                    />
                  </div>
                  <div className="ad-actions">
                    <a className="ad-btn" href={route(speciality)}>
                      <Icon size={16} />
                      Open {speciality.toLowerCase()} desk
                    </a>
                    <a href="#schedule">
                      <CalendarDays size={16} />
                      Schedule
                    </a>
                  </div>
                </section>
                {stats.map(([label, count, Glyph, link, hint]) => (
                  <a
                    key={label}
                    className="ad-card ad-stat"
                    href={route(link)}
                    onClick={() => {
                      if (link === 'Schedule') {
                        search('');
                        filter('');
                      }
                    }}
                  >
                    <div className="ad-line">
                      {label}
                      <i>
                        <Glyph size={16} />
                      </i>
                    </div>
                    <strong>{count}</strong>
                    <div className="ad-line">
                      <p>{hint}</p>
                      <ArrowUpRight size={15} />
                    </div>
                  </a>
                ))}
              </div>
              <div className="ad-bottom">
                <section className="ad-card">
                  <div className="ad-line">
                    <h2>
                      {day === today ? 'Today' : dateText(day)} · Appointments
                    </h2>
                    <div className="ad-pills">
                      {['All', 'Open', 'Completed', 'Cancelled'].map((f) => (
                        <button
                          key={f}
                          aria-pressed={filterBy === f}
                          onClick={() => refine(f)}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="ad-row ad-cols">
                    <span>
                      {hospital ? 'Patient' : gym ? 'Member' : 'Client'}
                    </span>
                    <span>Service</span>
                    <span>Local time</span>
                    <span>Status</span>
                  </div>
                  {selected.slice(0, 7).map((a, i) => (
                    <a
                      className="ad-row"
                      key={a.id}
                      href="#schedule"
                      onClick={() => {
                        search(a.customerName || '');
                        filter(a.branchId);
                      }}
                    >
                      <span className="ad-name">
                        <i className={['gym', 'hospital', 'salon'][i % 3]}>
                          {a.customerName?.[0] || '–'}
                        </i>
                        <strong>
                          {a.customerName || 'Guest'}
                          <small>
                            {a.providerName}
                            <span className="bw-time"> · {local(a)}</span>
                          </small>
                        </strong>
                      </span>
                      <span>{a.serviceName}</span>
                      <span>{local(a)}</span>
                      <span className={'ad-tag ' + a.status}>
                        {a.status.replaceAll('_', ' ')}
                      </span>
                      <ChevronRight size={15} />
                    </a>
                  ))}
                  {!selected.length && (
                    <p className="ad-empty">
                      {appointments
                        ? 'No matching appointments for this date.'
                        : 'Schedule unavailable. Check your access or refresh.'}
                    </p>
                  )}
                  <a
                    className="ad-more"
                    href="#schedule"
                    onClick={() => {
                      search('');
                      filter('');
                    }}
                  >
                    View full schedule <ArrowRight size={15} />
                  </a>
                </section>
                <aside className="ad-card ad-tasks">
                  <h2>
                    <i>
                      <Icon size={17} />
                    </i>
                    {speciality} shortcuts
                  </h2>
                  {firstBranch &&
                    (activeBranches.length > 1 ? (
                      <select
                        aria-label="Shortcut branch"
                        value={firstBranch.id}
                        onChange={(e) => {
                          chooseBranch(e.target.value);
                          setDesk({});
                        }}
                      >
                        {branches
                          .filter(
                            (b) =>
                              b.status === 'active' || b.id === firstBranch.id,
                          )
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <p>{firstBranch.name}</p>
                    ))}
                  {accessState}
                  {shortcuts.map((t) => (
                    <a key={t} href={target(t)}>
                      <strong>{t}</strong>
                      <ChevronRight />
                    </a>
                  ))}
                  {!shortcuts.length && !accessState && (
                    <a href="#branches">View branches</a>
                  )}
                  <a className="ad-btn" href="#live-queue">
                    Open live queue <ArrowRight size={16} />
                  </a>
                </aside>
              </div>
            </div>
          )}
          {tab === 'Activity' && (
            <div className="ad-card bw-activity">
              <div className="ad-line">
                <h2>Appointment activity</h2>
                {dateControl}
              </div>
              <p>
                Based on the appointments visible to you for {dateText(day)}
                {slots.length === 100 ? ' · First 100 results' : ''}
              </p>
              {appointments ? (
                <>
                  {['Branch', 'Service', 'Provider'].map((group, i) => {
                    const totals = new Map<string, number>();
                    for (const a of slots) {
                      const key =
                        [a.branchName, a.serviceName, a.providerName][i] ||
                        'Unassigned';
                      totals.set(key, (totals.get(key) || 0) + 1);
                    }
                    return (
                      <section key={group}>
                        <h3>By {group.toLowerCase()}</h3>
                        {Array.from(totals)
                          .sort((a, b) => b[1] - a[1])
                          .map(([key, count]) => (
                            <div className="bw-distribution" key={key}>
                              <span>{key}</span>
                              <div className="ad-bar">
                                <i
                                  style={{
                                    width: (100 * count) / slots.length + '%',
                                  }}
                                />
                              </div>
                              <strong>{count}</strong>
                            </div>
                          ))}
                        {!slots.length && <p>No appointments.</p>}
                      </section>
                    );
                  })}
                </>
              ) : (
                <p role="alert">Schedule unavailable.</p>
              )}
            </div>
          )}
          {!isHome && tab !== 'Activity' && (
            <section className="ad-card bw-panel" key={tab + tool}>
              {tab === 'Schedule' ? (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="mr-auto text-xl font-semibold">
                      Appointments
                    </h2>
                    <label
                      className={control + ' flex min-w-0 items-center gap-2'}
                    >
                      <Search size={16} />
                      <input
                        aria-label="Search appointments"
                        type="search"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                        placeholder="Search schedule"
                        className="min-w-0 bg-transparent"
                      />
                    </label>
                    <select
                      className={control + ' max-w-full'}
                      aria-label="Filter by branch"
                      value={branch}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">All branches</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    {dateControl}
                  </div>
                  <p role="status" className="my-4 text-sm text-[#575e52]">
                    {message || 'Times are shown in each branch’s local time.'}
                  </p>
                  {appointments?.length === 100 && (
                    <p>
                      Showing the first 100 bookings. Search and filters apply
                      to these bookings only.
                    </p>
                  )}
                  {!rows ? (
                    <p role="alert">
                      Schedule unavailable. Check your access or refresh to
                      retry.
                    </p>
                  ) : !rows.length ? (
                    <p className="border-t py-12 text-center text-sm">
                      {query || branch
                        ? 'No matching appointments.'
                        : 'No appointments for this date.'}
                    </p>
                  ) : (
                    rows.map((a) => {
                      const zone =
                        branches.find((b) => b.id === a.branchId)?.timezone ||
                        'Asia/Kolkata';
                      const action = actions.get(a.status);
                      return (
                        <article
                          key={a.id}
                          className="grid grid-cols-2 items-center gap-3 border-t py-4 text-sm lg:grid-cols-[1fr_2fr_2fr_1fr_1fr]"
                        >
                          <time
                            dateTime={a.startsAt}
                            className="font-semibold tabular-nums"
                          >
                            {new Date(a.startsAt).toLocaleTimeString('en-IN', {
                              hour: 'numeric',
                              minute: '2-digit',
                              timeZone: zone,
                            })}
                          </time>
                          <div>
                            <strong>{a.customerName}</strong>
                            <p className="text-xs opacity-70">{a.branchName}</p>
                          </div>
                          <div>
                            {a.serviceName}
                            <p className="text-xs opacity-70">
                              {a.providerName}
                            </p>
                          </div>
                          <span
                            className={
                              'w-fit rounded-full px-3 py-1 text-xs capitalize ' +
                              (a.status === 'completed'
                                ? 'bg-[#e7f9bf]'
                                : 'bg-[#eeefeb]')
                            }
                          >
                            {a.status.replaceAll('_', ' ')}
                          </span>
                          {action && (
                            <button
                              disabled={pending}
                              onClick={() => update(a)}
                              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#10110f] px-3 text-white hover:bg-[#30332e] disabled:opacity-50"
                            >
                              {action}
                              <ArrowUpRight size={15} />
                            </button>
                          )}
                        </article>
                      );
                    })
                  )}
                </>
              ) : tab === 'Gym' && gym ? (
                <Gym
                  initialTool={tool}
                  defaultBranch={firstBranch?.id}
                  onBranch={(id) => {
                    chooseBranch(id);
                    setDesk({});
                  }}
                  branches={branches}
                  providers={providers}
                  team={() => visit('Team')}
                />
              ) : tab === 'Salon' && salon ? (
                <Salon
                  initialTool={tool}
                  defaultBranch={firstBranch?.id}
                  onBranch={(id) => {
                    chooseBranch(id);
                    setDesk({});
                  }}
                  branches={branches}
                  providers={providers}
                  services={services}
                  queue={branchLinks}
                />
              ) : tab === 'Clinic' && hospital ? (
                <Clinic
                  initialTool={tool}
                  defaultBranch={firstBranch?.id}
                  onBranch={(id) => {
                    chooseBranch(id);
                    setDesk({});
                  }}
                  branches={branches}
                  providers={providers}
                  services={services}
                  queue={branchLinks}
                />
              ) : tab === 'Live queue' ? (
                <QueueDesk
                  {...desk}
                  initialBranch={desk.initialBranch ?? firstBranch?.id}
                  branches={branches}
                  providers={providers}
                  slug={slug}
                />
              ) : (
                <Directory
                  key={tab}
                  tab={tab}
                  management={management}
                  slug={slug}
                  branches={branches}
                  services={services}
                  providers={providers}
                />
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  Users,
  Activity,
  IndianRupee,
  ArrowDownToLine,
  ChevronRight,
  ClipboardCheck,
  Layers,
  Scissors,
  Dumbbell,
  Stethoscope,
  Star,
} from 'lucide-react';
import {
  formatIst,
  formatInrMinor,
  type OverviewStats,
  type ApplicationRow as Row,
  type AuditLogRow,
  type SupportTicketRow,
} from './types';
const categories = { hospital: 'Healthcare', gym: 'Fitness', salon: 'Beauty' };
const badge = (status: string) => (
  <span className={'ad-tag ' + status}>{status.replaceAll('_', ' ')}</span>
);
const day = (v: string) =>
  new Date(v).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
function Name({ row }: { row: Row }) {
  const Icon =
    { hospital: Stethoscope, gym: Dumbbell, salon: Scissors }[
      row.categoryCode
    ] || Layers;
  return (
    <span className="ad-name">
      <i className={row.categoryCode}>
        <Icon size={17} />
      </i>
      <strong>
        {row.name}
        <small>{row.branch?.city || row.slug}</small>
      </strong>
    </span>
  );
}
export function Dashboard({
  overview: o,
  rows,
  tickets,
  logs,
  clock,
}: {
  overview: OverviewStats;
  rows: Row[];
  tickets: SupportTicketRow[];
  logs: AuditLogRow[] | null;
  clock: Date | null;
}) {
  const [filter, pick] = useState('all');
  const pending = rows.filter((r) => r.status === 'pending_review');
  const due = rows.filter((r) => r.subscription?.status === 'past_due').length;
  const urgent = tickets.filter(
    (t) => t.priority === 'urgent' || t.priority === 'high',
  );
  const visible = rows
    .filter((r) => filter === 'all' || r.status === filter)
    .slice(0, 7);
  const stats = [
    {
      label: 'Active accounts',
      value: o.totalCustomers,
      icon: Users,
      href: '#directory',
      hint: 'Across Turno',
    },
    {
      label: 'Appointments',
      value: o.totalAppointments,
      icon: CalendarDays,
      href: '#operations',
      hint: 'All time',
    },
    {
      label: 'Active queues',
      value: o.activeQueues,
      icon: Activity,
      href: '#operations/live',
      hint: 'Open or paused',
    },
    {
      label: 'Paid orders',
      value: formatInrMinor(o.paidRevenueMinor),
      icon: IndianRupee,
      href: '#finance',
      hint: 'Gross collections',
    },
  ];
  return (
    <div className="ad-board">
      <div className="ad-strip">
        <strong>Today</strong>
        <span>
          <CalendarDays size={14} />
          {clock ? day(clock.toISOString()) : 'IST'}
        </span>
        <div>
          <a href="#businesses/pending_review">
            <ClipboardCheck size={16} />
            Applications <b>{pending.length} pending</b>
          </a>
          <a href="#support">
            {tickets.length} support ticket{tickets.length === 1 ? '' : 's'}
          </a>
          <a href="#subscriptions/past_due">{due} past due</a>
        </div>
        <a href="#operations" aria-label="View operations">
          <ArrowRight size={17} />
        </a>
      </div>
      <div className="ad-summary">
        <section className="ad-card ad-feature">
          <div className="ad-line">
            <span className="ad-live">Platform overview</span>
            <div className="ad-stack">
              {rows.slice(0, 4).map((r) => (
                <i key={r.id} className={r.categoryCode} title={r.name}>
                  {r.name[0]}
                </i>
              ))}
            </div>
          </div>
          <h2>
            {o.approvedBusinesses.toLocaleString('en-IN')} approved business
            {o.approvedBusinesses === 1 ? '' : 'es'}
          </h2>
          <div className="ad-line">
            <p>{o.totalBusinesses} registered</p>
            <p>{pending.length} awaiting review</p>
          </div>
          <div className="ad-bar">
            <i
              style={{
                width:
                  (100 * o.approvedBusinesses) /
                    Math.max(1, o.totalBusinesses) +
                  '%',
              }}
            />
          </div>
          <div className="ad-actions">
            <a
              className="ad-btn"
              href={
                pending.length ? '#businesses/pending_review' : '#directory'
              }
            >
              <ClipboardCheck size={16} />
              {pending.length ? 'Review applications' : 'View businesses'}
            </a>
            <a href="#operations">
              <Activity size={16} />
              Operations
            </a>
          </div>
        </section>
        {stats.map(({ label, value, icon: Icon, href, hint }) => (
          <a className="ad-card ad-stat" href={href} key={label}>
            <div className="ad-line">
              {label}
              <i>
                <Icon size={15} />
              </i>
            </div>
            <strong>
              {typeof value === 'number'
                ? value.toLocaleString('en-IN')
                : value}
            </strong>
            <div className="ad-line">
              <p>{hint}</p>
              <ArrowUpRight size={14} />
            </div>
          </a>
        ))}
      </div>
      <div className="ad-bottom">
        <section className="ad-card">
          <div className="ad-line">
            <h2>Recent businesses</h2>
            <div className="ad-pills">
              {[
                ['all', 'All'],
                ['pending_review', 'Pending'],
                ['approved', 'Approved'],
                ['suspended', 'Suspended'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  aria-pressed={filter === k}
                  onClick={() => pick(k)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="ad-row ad-cols">
            <span>Business</span>
            <span>Category</span>
            <span>Submitted</span>
            <span>Status</span>
          </div>
          {visible.map((r) => (
            <a className="ad-row" key={r.id} href={'#businesses/' + r.id}>
              <Name row={r} />
              <span>{categories[r.categoryCode]}</span>
              <span>{day(r.createdAt)}</span>
              {badge(r.status)}
              <ChevronRight size={15} />
            </a>
          ))}
          {!visible.length && (
            <p className="ad-empty">No businesses in this group.</p>
          )}
          <a className="ad-more" href="#directory">
            View all businesses <ArrowRight size={15} />
          </a>
        </section>
        <aside className="ad-card ad-tasks">
          <h2>
            <i>
              <Star size={17} />
            </i>
            Needs attention
          </h2>
          <a
            href={
              pending.length
                ? '#businesses/' + pending[pending.length - 1].id
                : '#businesses'
            }
          >
            <strong>
              {pending.length} pending application
              {pending.length === 1 ? '' : 's'}
            </strong>
            <p>
              {pending.length
                ? 'Oldest · ' + pending[pending.length - 1].name
                : 'All submissions reviewed'}
            </p>
            <ChevronRight />
          </a>
          <a href={urgent.length ? '#support/' + urgent[0].id : '#support'}>
            <strong>
              {urgent.length} priority ticket{urgent.length === 1 ? '' : 's'}
            </strong>
            <p>
              {urgent[0]?.subject || tickets.length + ' unresolved requests'}
            </p>
            <ChevronRight />
          </a>
          <a href="#subscriptions/past_due">
            <strong>
              {due} overdue plan{due === 1 ? '' : 's'}
            </strong>
            <p>Check subscription status</p>
            <ChevronRight />
          </a>
          <a href="#audit">
            <strong>Latest activity</strong>
            <p>
              {logs
                ? logs[0]?.action.replaceAll('_', ' ') || 'No recent events'
                : 'Loading events…'}
            </p>
            <ChevronRight />
          </a>
          <a className="ad-btn" href="#support">
            Open support desk <ArrowRight size={15} />
          </a>
        </aside>
      </div>
    </div>
  );
}
function download(rows: Row[]) {
  const data = rows.map((r) => [
    r.name,
    r.categoryCode,
    r.status,
    r.branch?.city,
    r.subscription?.plan,
    r.subscription?.status,
    r.subscription?.end,
    r.metrics?.appointments,
    r.metrics?.queues,
  ]);
  const csv = [
    [
      'Business',
      'Category',
      'Status',
      'City',
      'Plan',
      'Subscription',
      'Period end',
      'Appointments',
      'Active queues',
    ],
    ...data,
  ]
    .map((row) =>
      row
        .map((v) => {
          const text = String(v ?? '');
          return (
            '"' +
            (/^[\s]*[=+@-]/.test(text) ? "'" : '') +
            text.replaceAll('"', '""') +
            '"'
          );
        })
        .join(','),
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
  );
  a.download = 'turno-businesses.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function Directory({
  rows,
  section,
  focus,
}: {
  rows: Row[];
  section: string;
  focus: string;
}) {
  const [query, search] = useState(''),
    [cat, pick] = useState(''),
    [filter, set] = useState(focus),
    [page, go] = useState(0);
  const ops = section === 'operations',
    subs = section === 'subscriptions';
  const status = (r: Row) =>
    subs
      ? r.subscription?.status || 'unassigned'
      : ops
        ? r.metrics?.queues
          ? 'live'
          : 'inactive'
        : r.status;
  const list = rows.filter(
    (r) =>
      (!cat || cat === r.categoryCode) &&
      (!filter || status(r) === filter) &&
      [r.name, r.slug, r.ownerName, r.branch?.city, r.subscription?.plan]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (ops)
    list.sort(
      (a, b) =>
        (b.metrics?.queues || 0) - (a.metrics?.queues || 0) ||
        (b.metrics?.appointments || 0) - (a.metrics?.appointments || 0),
    );
  if (subs)
    list.sort((a, b) =>
      (a.subscription?.end || 'z').localeCompare(b.subscription?.end || 'z'),
    );
  const offset = Math.min(page, Math.max(0, Math.ceil(list.length / 15) - 1));
  return (
    <section className="ad-card ad-directory">
      <div className="ad-line">
        <h2>
          {list.length} business{list.length === 1 ? '' : 'es'}
        </h2>
        <button
          className="ad-btn"
          disabled={!list.length}
          onClick={() => download(list)}
        >
          <ArrowDownToLine size={16} />
          Export CSV
        </button>
      </div>
      <div className="ad-filters">
        <input
          aria-label="Find businesses"
          type="search"
          placeholder="Business, city, owner or plan"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            go(0);
          }}
        />
        <select
          aria-label="Category"
          value={cat}
          onChange={(e) => {
            pick(e.target.value);
            go(0);
          }}
        >
          <option value="">All categories</option>
          {Object.entries(categories).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={filter}
          onChange={(e) => {
            set(e.target.value);
            go(0);
          }}
        >
          <option value="">All statuses</option>
          {Array.from(
            new Set([...rows.map(status), filter].filter(Boolean)),
            (v) => (
              <option key={v} value={v}>
                {v.replaceAll('_', ' ')}
              </option>
            ),
          )}
        </select>
      </div>
      <div className="ad-table">
        <table>
          <thead>
            <tr>
              {[
                'Business',
                ...(ops
                  ? ['Branches', 'Appointments', 'Open / paused', 'Waiting']
                  : subs
                    ? ['Plan', 'Period ends', 'Status']
                    : ['Owner', 'Branches', 'Customer records', 'Status']),
                '',
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(offset * 15, offset * 15 + 15).map((r) => (
              <tr key={r.id}>
                <td>
                  <Name row={r} />
                </td>
                {ops ? (
                  <>
                    <td data-label="Branches">{r.metrics?.branches}</td>
                    <td data-label="Appointments">{r.metrics?.appointments}</td>
                    <td data-label="Open / paused">{r.metrics?.queues}</td>
                    <td data-label="Waiting">{r.metrics?.waiting}</td>
                  </>
                ) : subs ? (
                  <>
                    <td data-label="Plan">{r.subscription?.plan || '—'}</td>
                    <td data-label="Period ends">
                      {r.subscription?.end ? day(r.subscription.end) : '—'}
                    </td>
                    <td data-label="Status">{badge(status(r))}</td>
                  </>
                ) : (
                  <>
                    <td data-label="Owner">{r.ownerName}</td>
                    <td data-label="Branches">{r.metrics?.branches}</td>
                    <td data-label="Customer records">
                      {r.metrics?.customers}
                    </td>
                    <td data-label="Status">{badge(r.status)}</td>
                  </>
                )}
                <td>
                  <a href={'#businesses/' + r.id}>Manage ↗</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && <p className="ad-empty">No matching businesses.</p>}
      {list.length > 15 && (
        <div className="ad-line">
          <button disabled={!offset} onClick={() => go(offset - 1)}>
            Previous
          </button>
          {offset + 1} / {Math.ceil(list.length / 15)}
          <button
            disabled={(offset + 1) * 15 >= list.length}
            onClick={() => go(offset + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
export function Audit({ rows }: { rows: AuditLogRow[] }) {
  const [q, find] = useState('');
  const list = rows.filter((r) =>
    [
      r.actor_kind,
      r.actor_user_id,
      r.action,
      r.reason,
      r.entity_type,
      r.entity_id,
      r.business_id,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <section className="ad-card ad-directory">
      <div className="ad-line">
        <h2>{list.length} recent events</h2>
        <input
          type="search"
          aria-label="Search audit history"
          placeholder="Action, reason or ID"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      {list.map((r) => (
        <details key={r.id}>
          <summary>
            {r.action} · {r.actor_kind} · {formatIst(r.created_at)}
          </summary>
          <p>
            Actor {r.actor_user_id || 'System'} · {r.entity_type} {r.entity_id}
          </p>
          <p>{r.reason}</p>
        </details>
      ))}
    </section>
  );
}

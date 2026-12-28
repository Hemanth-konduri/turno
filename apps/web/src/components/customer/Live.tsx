'use client';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Bell,
  ArrowRight,
  CalendarDays,
  Ticket,
  Check,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { portal } from '@/lib/portal-client';
import {
  type CustomerQueueEntry as Entry,
  type CustomerNotification as Alert,
  formatIstDateTime,
} from './types';
import './Live.css';

export function useLive(
  ids: string[],
  reload: () => Promise<void>,
  enabled = true,
) {
  const key = [...new Set(ids)].sort().join(',');
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  }, [reload]);
  useEffect(() => {
    if (!enabled) return;
    let active = true,
      running = false,
      again = false;
    async function update() {
      if (!active || document.hidden) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        await latest.current();
      } finally {
        running = false;
        if (again) {
          again = false;
          void update();
        }
      }
    }
    const url =
      process.env.NEXT_PUBLIC_API_URL ||
      (location.hostname === 'localhost' || location.hostname === '127.0.0.1'
        ? location.protocol + '//' + location.hostname + ':4000'
        : location.origin);
    const socket = key
      ? io(url.replace(/\/$/, '') + '/queues', {
          transports: ['websocket'],
          reconnectionDelayMax: 10000,
        })
      : null;
    socket?.on('connect', () => {
      for (const queueSessionId of key.split(','))
        socket.emit('joinSession', { queueSessionId });
      void update();
    });
    socket?.on('queue.updated', update);
    const timer = setInterval(update, key ? 10000 : 30000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('online', update);
    return () => {
      active = false;
      socket?.disconnect();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('online', update);
    };
  }, [key, enabled]);
}
type State = Pick<
  Entry,
  'status' | 'session_status' | 'patients_ahead' | 'est_wait_minutes'
>;
export function liveEntry(q: State) {
  return (
    q.session_status !== 'closed' &&
    ['called', 'waiting', 'skipped', 'in_service'].includes(q.status)
  );
}
export function describe(q: State) {
  if (!liveEntry(q))
    return (
      (
        {
          completed: 'Visit complete',
          no_show: 'Turn missed',
          cancelled: 'Pass cancelled',
          left: 'You left the queue',
        } as Record<string, string>
      )[q.status] || 'Queue closed'
    );
  if (q.status === 'in_service') return 'In service';
  if (q.status === 'skipped') return 'Turn skipped · Check with reception';
  if (q.session_status === 'paused') return 'Queue paused';
  if (q.status === 'called') return 'It’s your turn · Go to reception';
  if (q.session_status === 'scheduled') return 'Waiting for reception to open';
  return (
    (q.patients_ahead === 0
      ? 'You’re next'
      : q.patients_ahead == null
        ? 'Waiting for an update'
        : q.patients_ahead + ' ahead') +
    (q.est_wait_minutes == null
      ? ''
      : ' · About ' + q.est_wait_minutes + ' min')
  );
}
export function Pass({ q }: { q: Entry }) {
  const called = q.status === 'called' && q.session_status === 'open';
  const waiting = q.status === 'waiting' && q.session_status === 'open';
  const stage =
    q.status === 'completed'
      ? 3
      : q.status === 'in_service'
        ? 2
        : called
          ? 1
          : 0;
  const count = waiting ? q.patients_ahead : null;
  return (
    <article className={'lv-pass ' + (called ? 'lv-called' : '')}>
      <div>
        <small>{q.business_name}</small>
        <h2>Token {q.token_label}</h2>
        <p>{[q.branch_name, q.provider_name].filter(Boolean).join(' · ')}</p>
        <h3 role={called ? 'alert' : 'status'}>{describe(q)}</h3>
        <div className="lv-meta">
          <span>
            Now serving <b>{q.now_serving || '—'}</b>
          </span>
          {q.delay_minutes > 0 && (
            <span>
              Delay <b>{q.delay_minutes} min</b>
            </span>
          )}
        </div>
      </div>
      <div className="lv-ring" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="54" />
          <circle
            cx="60"
            cy="60"
            r="54"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={75 - stage * 25}
          />
        </svg>
        <strong key={count ?? q.status}>
          {count ??
            (called ? 'Now' : stage === 3 ? '✓' : stage === 2 ? 'In' : '—')}
        </strong>
        <span>
          {waiting
            ? 'People ahead'
            : called
              ? 'Your turn'
              : stage === 2
                ? 'Service'
                : stage === 3
                  ? 'Done'
                  : 'On hold'}
        </span>
      </div>
      <ol>
        {['Joined', 'Called', 'In service', 'Done'].map((name, i) => (
          <li key={name} className={i <= stage ? 'lv-on' : ''}>
            {name}
          </li>
        ))}
      </ol>
      <p className="lv-joined">Joined {formatIstDateTime(q.joined_at)} IST</p>
    </article>
  );
}
export function QueueList({
  entries,
  refresh,
}: {
  entries: Entry[];
  refresh: () => Promise<void>;
}) {
  const active = entries.filter(liveEntry),
    past = entries.filter((q) => !liveEntry(q));
  return (
    <section className="lv cd-in">
      <div className="lv-title">
        <h1>Live queues</h1>
        <button onClick={refresh}>
          <RefreshCw size={16} />
          Refresh
        </button>
        <a href="/queue">
          Find a pass <ArrowRight size={16} />
        </a>
      </div>
      {active.length === 0 && (
        <div className="lv-empty">
          <Ticket size={36} />
          <h2>No active queues</h2>
          <p>
            Use your private queue link or recover a pass with your phone
            number.
          </p>
          <a href="/queue">
            Open queue tracker <ArrowRight size={16} />
          </a>
        </div>
      )}
      {active.map((q) => (
        <Pass key={q.id} q={q} />
      ))}
      {!!past.length && (
        <>
          <h2>Recent queues</h2>
          {past.slice(0, 8).map((q) => (
            <div className="lv-row" key={q.id}>
              <Ticket />
              <div>
                <strong>
                  {q.business_name} · {q.token_label}
                </strong>
                <p>
                  {describe(q)} · {formatIstDateTime(q.joined_at)} IST
                </p>
              </div>
            </div>
          ))}
        </>
      )}
      <a href="#appointments">
        View my bookings <ArrowRight size={16} />
      </a>
    </section>
  );
}
function title(n: Alert) {
  const names: Record<string, string> = {
    'queue.called': 'Your token was called',
    'queue.nearing_turn': 'Queue update',
    'queue.joined': 'You joined the queue',
    'queue.delayed': 'Queue delayed',
    'appointment.booked': 'Booking confirmed',
    'appointment.cancelled': 'Appointment cancelled',
    'appointment.rescheduled': 'Appointment moved',
    'membership.expiring': 'Membership expiring soon',
    'application.submitted': 'Business application submitted',
    'application.resubmitted': 'Business corrections submitted',
    'application.changes_required': 'Business application needs changes',
    'application.approved': 'Business application approved',
    'application.activated': 'Owner passkey activated',
    'subscription.renewal_due': 'Turno subscription renewal due',
    'subscription.expired': 'Turno subscription expired',
    'application.suspended': 'Business application suspended',
  };
  return (
    names[n.event_type] ||
    n.event_type.replace(/[._]/g, ' ').replace(/^./, (s) => s.toUpperCase())
  );
}
function period(time: string) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (day(new Date()) - day(new Date(time))) / 86400000;
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : 'Earlier';
}
export function Inbox({
  items,
  refresh,
}: {
  items: Alert[];
  refresh: () => Promise<void>;
}) {
  const [only, filter] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const unread = items.filter((n) => n.status !== 'read');
  async function read(ids: string[]) {
    lock(true);
    fail('');
    try {
      await portal('customer', 'me/notifications/read', { ids }, 'PATCH');
      await refresh();
    } catch {
      fail('Could not mark notifications as read. Try again.');
    } finally {
      lock(false);
    }
  }
  const list = [...(only ? unread : items)].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  return (
    <section className="lv cd-in">
      <div className="lv-title">
        <h1>Notifications</h1>
        <a href="#preferences">
          Preferences <ArrowRight size={16} />
        </a>
      </div>
      <div className="lv-tools">
        <button aria-pressed={!only} onClick={() => filter(false)}>
          All
        </button>
        <button aria-pressed={only} onClick={() => filter(true)}>
          Unread ({unread.length})
        </button>
        {unread.length > 0 && (
          <button disabled={busy} onClick={() => read(unread.map((n) => n.id))}>
            <Check size={16} />
            Mark all read
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!list.length && (
        <div className="lv-empty">
          <Bell />
          <h2>You’re all caught up.</h2>
        </div>
      )}
      {['Today', 'Yesterday', 'Earlier'].map((group) => {
        const rows = list.filter((n) => period(n.created_at) === group);
        return rows.length ? (
          <div key={group}>
            <h2>{group}</h2>
            {rows.map((n) => {
              const queue = n.event_type.startsWith('queue.'),
                plan = n.event_type.startsWith('membership.'),
                booking = n.related_type === 'appointment';
              const Icon = queue
                ? Ticket
                : plan
                  ? Wallet
                  : booking
                    ? CalendarDays
                    : Bell;
              const application = n.related_type === 'business_application';
              const subscription = n.related_type === 'platform_subscription';
              const link = application ? '/business/status' : subscription ? '/business/workspace/billing' : queue
                ? '#queues'
                : plan
                  ? '#memberships'
                  : booking && n.related_id
                    ? '#appointments/' + n.related_id
                    : '';
              return (
                <article
                  className={'lv-row ' + (n.status !== 'read' ? 'lv-new' : '')}
                  key={n.id}
                >
                  <Icon />
                  <div>
                    <strong>{title(n)}</strong>
                    <p>
                      {[
                        n.business_name,
                        n.payload?.tokenLabel
                          ? 'Token ' + String(n.payload.tokenLabel)
                          : '',
                        booking && typeof n.payload?.startsAt === 'string' &&
                        Number.isFinite(Date.parse(n.payload.startsAt))
                          ? 'Visit ' + formatIstDateTime(n.payload.startsAt) + ' IST'
                          : '',
                        formatIstDateTime(n.created_at) + ' IST',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {link && (
                      <a href={link}>
                        {application ? 'Application status' : subscription ? 'Business billing' : queue
                          ? 'Queues'
                          : plan
                            ? 'Memberships'
                            : 'Booking details'}
                        <ArrowRight size={15} />
                      </a>
                    )}
                  </div>
                  {n.status !== 'read' && (
                    <button disabled={busy} onClick={() => read([n.id])}>
                      Mark read
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        ) : null;
      })}
    </section>
  );
}

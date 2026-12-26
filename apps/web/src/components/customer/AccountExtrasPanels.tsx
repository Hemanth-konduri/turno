'use client';
import { useEffect, useState } from 'react';
import {
  CircleUserRound,
  Users,
  Bell,
  ReceiptText,
  Settings,
  LifeBuoy,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react';
import { portal } from '@/lib/portal-client';
import { SignOut } from '../auth/SignOut';
import { rememberPlace, saveRecent, setRecentEnabled } from './recent-places';
import {
  formatMoney,
  formatIstDateTime as when,
  todayIstInput,
  type CustomerAccountSummary,
  type CustomerSessionUser,
  type CustomerSupportTicket,
  type CustomerSupportThread,
  type NotificationPreference,
  type CustomerDependent,
  type CustomerPaymentOrder,
} from './types';
import './AccountCenter.css';

const pages = [
  [
    'profile',
    'My profile',
    CircleUserRound,
    'Manage your personal details and sign-in information.',
  ],
  ['family', 'My family', Users, 'Save the people you book appointments for.'],
  ['preferences', 'Notifications', Bell, 'Choose how Turno keeps you updated.'],
  [
    'payments',
    'Payment history',
    ReceiptText,
    'Find an order or download a payment receipt.',
  ],
  [
    'settings',
    'Settings',
    Settings,
    'Manage your preferences and browsing history.',
  ],
  [
    'support',
    'Help & support',
    LifeBuoy,
    'Ask a question or follow up on a request.',
  ],
] as const;
const options = [
  [
    'in_app',
    'queue.called',
    'Turn alerts',
    'Save a notification in your inbox when your token is called.',
  ],
  [
    'sms',
    'queue_turn_alert',
    'Queue reminders',
    'Text me when my turn is approaching.',
  ],
  [
    'email',
    'appointment_reminder',
    'Appointment reminders',
    'Email me before an upcoming appointment.',
  ],
  [
    'email',
    'payment_receipt',
    'Payment receipts',
    'Email me a copy of my receipt.',
  ],
];
function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
}
function receipt(p: CustomerPaymentOrder) {
  const file = new Blob(
    [
      [
        'Turno · Payment receipt',
        p.business_name,
        p.purpose.replaceAll('_', ' '),
        formatMoney(p.amount_minor, p.currency),
        when(p.paid_at || p.created_at) + ' IST',
        'Order ' + p.id,
        'Status ' + p.status,
      ].join('\n'),
    ],
    { type: 'text/plain;charset=utf-8' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'Turno-' + p.id + '.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
type Props = {
  view: string;
  user: CustomerSessionUser;
  account: CustomerAccountSummary;
  preferences: NotificationPreference[];
  tickets: CustomerSupportTicket[];
  reload: () => Promise<void>;
  rename: (name: string) => void;
};
export function AccountCenter({
  view,
  user,
  account,
  preferences,
  tickets,
  reload,
  rename,
}: Props) {
  const [, title, , description] = pages.find((p) => p[0] === view)!;
  const [busy, lock] = useState(false),
    [error, fail] = useState(''),
    [notice, say] = useState('');
  const [member, edit] = useState<CustomerDependent | null | undefined>();
  const [history, track] = useState(true);
  const [search, find] = useState(''),
    [status, filter] = useState(''),
    [month, period] = useState('');
  const [ticket, open] = useState(''),
    [thread, show] = useState<CustomerSupportThread | null>(null),
    [version, refresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [prefs, update] = useState(preferences);
  const { profile, dependents, payments } = account;
  useEffect(() => track(saveRecent()), []);
  useEffect(() => update(preferences), [preferences]);
  useEffect(() => {
    if (!ticket) return;
    let live = true;
    setLoadError('');
    portal<CustomerSupportThread>('customer', 'support/tickets/' + ticket)
      .then((t) => {
        if (live) show(t);
      })
      .catch((e) => {
        if (live) setLoadError(e.message);
      });
    return () => {
      live = false;
    };
  }, [ticket, version, tickets]);
  async function run(action: () => Promise<string>, sync = true) {
    if (busy) return;
    lock(true);
    fail('');
    say('');
    try {
      const message = await action();
      say(message);
      if (sync) await reload();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  function select(id: string) {
    show(null);
    open(id);
    say('');
    fail('');
    setLoadError('');
  }
  const orders = payments.filter(
    (p) =>
      (!status || p.status === status) &&
      [p.business_name, p.id, p.purpose.replaceAll('_', ' ')]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (!month ||
        new Date(p.paid_at || p.created_at)
          .toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
          .startsWith(month)),
  );
  return (
    <div className="ac">
      <aside>
        <div className="ac-person">
          <span>{initials(user.fullName)}</span>
          <div>
            <strong>{user.fullName}</strong>
            <p>{user.email || profile.phone}</p>
          </div>
        </div>
        <nav aria-label="Account">
          {pages.map(([id, label, Icon]) => (
            <a
              key={id}
              href={'#' + id}
              aria-current={id === view ? 'page' : undefined}
            >
              <Icon size={19} />
              {label}
              <ChevronRight size={16} />
            </a>
          ))}
        </nav>
      </aside>
      <section className="ac-body cd-in" aria-busy={busy}>
        {busy && <p role="status">Saving changes…</p>}
        <header>
          <small>Personal account</small>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {error && <p role="alert">{error}</p>}
        {!busy && notice && <p role="status">{notice}</p>}
        {view === 'profile' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fullName = String(
                  new FormData(e.currentTarget).get('name'),
                ).trim();
                void run(async () => {
                  if (!fullName) throw Error('Enter your name.');
                  await portal('customer', 'auth/me', { fullName }, 'PATCH');
                  rename(fullName);
                  return 'Profile saved.';
                }, false);
              }}
            >
              <h2>Personal information</h2>
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={100}
                  defaultValue={user.fullName}
                />
              </label>
              <div className="ac-row">
                <div>
                  <small>Email</small>
                  <p>{user.email || 'No email linked'}</p>
                </div>
                <div>
                  <small>Phone</small>
                  <p>{profile.phone || 'No phone linked'}</p>
                </div>
                <div>
                  <small>Member since</small>
                  <p>
                    {new Date(profile.joined).toLocaleDateString('en-IN', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>
              <div className="ac-row">
                <button disabled={busy}>Save profile</button>
                <a href="#support">Need to change contact details?</a>
              </div>
            </form>
            <article className="ac-row">
              <div>
                <h2>Family bookings</h2>
                <p>{dependents.length} saved family members</p>
              </div>
              <a href="#family">Manage family →</a>
            </article>
          </>
        )}
        {view === 'family' && (
          <>
            <div className="ac-row">
              <h2>Saved members ({dependents.length})</h2>
              <button
                disabled={busy}
                onClick={() => {
                  edit(null);
                  say('');
                  fail('');
                }}
              >
                + Add member
              </button>
            </div>
            {member !== undefined && (
              <form
                key={member?.id || 'new'}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  void run(async () => {
                    await portal(
                      'customer',
                      'me/dependents',
                      { ...data, id: member?.id },
                      member ? 'PATCH' : 'POST',
                    );
                    edit(undefined);
                    return 'Family member saved.';
                  });
                }}
              >
                <h2>{member ? 'Edit details' : 'New family member'}</h2>
                <div className="ac-fields">
                  <label>
                    Full name
                    <input
                      name="fullName"
                      required
                      maxLength={100}
                      defaultValue={member?.full_name}
                    />
                  </label>
                  <label>
                    Relationship
                    <select
                      name="relationship"
                      defaultValue={member?.relationship || 'child'}
                    >
                      {['child', 'parent', 'spouse', 'sibling', 'other'].map(
                        (v) => (
                          <option value={v} key={v}>
                            {v === 'spouse'
                              ? 'Spouse / partner'
                              : v[0].toUpperCase() + v.slice(1)}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    Date of birth (optional)
                    <input
                      name="dateOfBirth"
                      type="date"
                      max={todayIstInput()}
                      defaultValue={member?.date_of_birth?.slice(0, 10)}
                    />
                  </label>
                  <label>
                    Gender (optional)
                    <select name="gender" defaultValue={member?.gender || ''}>
                      <option value="">Prefer not to say</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                </div>
                <div className="ac-actions">
                  <button disabled={busy}>Save member</button>
                  <button
                    type="button"
                    disabled={busy}
                    className="soft"
                    onClick={() => edit(undefined)}
                  >
                    Cancel
                  </button>
                  {member && (
                    <button
                      className="remove"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            'Remove ' + member.full_name + ' from your family?',
                          )
                        )
                          void run(async () => {
                            await portal('customer', 'me/dependents/remove', {
                              id: member.id,
                            });
                            edit(undefined);
                            return 'Member removed.';
                          });
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </form>
            )}
            {!dependents.length && member === undefined && (
              <article>
                Add a family member here to select them when booking an
                appointment.
              </article>
            )}
            {dependents.map((d) => (
              <article className="ac-row" key={d.id}>
                <div className="ac-person">
                  <span>{initials(d.full_name)}</span>
                  <div>
                    <strong>{d.full_name}</strong>
                    <p className="capitalize">
                      {[d.relationship, d.gender, d.date_of_birth?.slice(0, 10)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                <button
                  disabled={busy}
                  className="soft"
                  onClick={() => {
                    edit(d);
                    fail('');
                    say('');
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
              </article>
            ))}
          </>
        )}
        {view === 'preferences' && (
          <article>
            <div className="ac-row">
              <h2>Delivery preferences</h2>
              <a href="#alerts">Open inbox →</a>
            </div>
            {options.map(([channel, eventType, label, copy]) => {
              const enabled =
                prefs.find(
                  (p) => p.channel === channel && p.event_type === eventType,
                )?.enabled ?? true;
              return (
                <label className="ac-toggle" key={eventType}>
                  <span>
                    <small>{channel.replace('_', ' ')}</small>
                    <strong>{label}</strong>
                    <span>{copy}</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={enabled}
                    disabled={busy}
                    onChange={() =>
                      run(async () => {
                        await portal(
                          'customer',
                          'me/notification-preferences',
                          { channel, eventType, enabled: !enabled },
                          'PUT',
                        );
                        update((old) => [
                          ...old.filter(
                            (p) =>
                              p.event_type !== eventType ||
                              p.channel !== channel,
                          ),
                          { channel, event_type: eventType, enabled: !enabled },
                        ]);
                        return label + (!enabled ? ' enabled.' : ' disabled.');
                      })
                    }
                  />
                </label>
              );
            })}
            <p>
              Email and SMS delivery depends on your linked contact details and
              available messaging services.
            </p>
          </article>
        )}
        {view === 'payments' && (
          <>
            <div className="ac-filters">
              <input
                aria-label="Search orders"
                type="search"
                placeholder="Business, purpose or order ID"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
              <select
                aria-label="Payment status"
                value={status}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All statuses</option>
                {Array.from(new Set(payments.map((p) => p.status)), (v) => (
                  <option key={v} value={v}>
                    {v.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
              <input
                aria-label="Payment month"
                type="month"
                value={month}
                onChange={(e) => period(e.target.value)}
              />
            </div>
            <div className="ac-row">
              <h2>
                {orders.length} {orders.length === 1 ? 'order' : 'orders'}
              </h2>
              <button
                className="soft"
                onClick={() => {
                  find('');
                  filter('');
                  period('');
                }}
              >
                Clear filters
              </button>
            </div>
            {!orders.length && (
              <article>
                {payments.length
                  ? 'No orders match these filters.'
                  : 'Your orders will appear here after checkout.'}
              </article>
            )}
            {orders.map((p) => (
              <details key={p.id}>
                <summary>
                  <div>
                    <strong>{p.business_name}</strong>
                    <p>
                      {p.purpose.replaceAll('_', ' ')} ·{' '}
                      {when(p.paid_at || p.created_at)}
                    </p>
                  </div>
                  <div>
                    <strong>{formatMoney(p.amount_minor, p.currency)}</strong>
                    <small>{p.status.replaceAll('_', ' ')}</small>
                  </div>
                  <ChevronRight size={18} />
                </summary>
                <p>Order ID · {p.id}</p>
                <div className="ac-actions">
                  {p.status === 'paid' && (
                    <button onClick={() => receipt(p)}>Download receipt</button>
                  )}
                  <a href="#support">Payment help →</a>
                </div>
              </details>
            ))}
          </>
        )}
        {view === 'settings' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const preferredLanguage = new FormData(e.currentTarget).get(
                  'language',
                );
                void run(async () => {
                  await portal(
                    'customer',
                    'auth/me',
                    { preferredLanguage },
                    'PATCH',
                  );
                  return 'Language preference saved.';
                });
              }}
            >
              <h2>Communication</h2>
              <label>
                Preferred language
                <select name="language" defaultValue={profile.language}>
                  {Object.entries({
                    en: 'English',
                    hi: 'Hindi',
                    te: 'Telugu',
                    ta: 'Tamil',
                    kn: 'Kannada',
                    ml: 'Malayalam',
                    mr: 'Marathi',
                    bn: 'Bengali',
                  }).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                This saves your preference for communications. The dashboard
                stays in English.
              </p>
              <button disabled={busy}>Save preference</button>
            </form>
            <article>
              <h2>Privacy</h2>
              <label className="ac-toggle">
                <span>
                  <strong>Recently viewed places</strong>Remember places in this
                  tab. Turning this off clears the list.
                </span>
                <input
                  role="switch"
                  type="checkbox"
                  checked={history}
                  onChange={() =>
                    run(async () => {
                      setRecentEnabled(!history);
                      track(!history);
                      return 'Browsing preference updated.';
                    }, false)
                  }
                />
              </label>
              <button
                className="soft"
                onClick={() => {
                  rememberPlace(null);
                  say('Recently viewed places cleared.');
                }}
              >
                Clear recently viewed
              </button>
            </article>
            <article className="ac-row">
              <div>
                <h2>Account access</h2>
                <a href="/recover">
                  Recover access <ArrowUpRight size={16} />
                </a>
              </div>
              <SignOut scope="customer" />
            </article>
          </>
        )}
        {view === 'support' && (
          <>
            <div className="ac-row">
              <h2>My requests ({tickets.length})</h2>
              <button disabled={busy} onClick={() => select('')}>
                New request
              </button>
            </div>
            {!ticket ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  void run(async () => {
                    const t = await portal<CustomerSupportTicket>(
                      'customer',
                      'support/tickets',
                      data,
                    );
                    select(t.id);
                    return 'Request submitted.';
                  });
                }}
              >
                <label>
                  Topic
                  <select name="category">
                    <option value="booking">Booking or rescheduling</option>
                    <option value="payment">Payment or refund</option>
                    <option value="queue">Live queue</option>
                    <option value="account">Account or membership</option>
                  </select>
                </label>
                <label>
                  Subject
                  <input
                    name="subject"
                    required
                    maxLength={150}
                    placeholder="What do you need help with?"
                  />
                </label>
                <label>
                  Message
                  <textarea
                    name="body"
                    rows={4}
                    required
                    maxLength={4000}
                    placeholder="Include any relevant order or booking ID. Leave out passwords and payment details."
                  />
                </label>
                <button disabled={busy}>Submit request</button>
              </form>
            ) : (
              <article>
                <div className="ac-row">
                  <h2>{thread?.ticket.subject || 'Conversation'}</h2>
                  <button
                    className="soft"
                    disabled={busy}
                    onClick={() => refresh((v) => v + 1)}
                  >
                    Refresh
                  </button>
                </div>
                {loadError ? (
                  <p role="alert">{loadError}</p>
                ) : !thread ? (
                  <p>Loading messages…</p>
                ) : (
                  <>
                    {thread.messages.map((m) => (
                      <div
                        className="ac-message"
                        key={m.id}
                        data-own={
                          m.author_id ===
                          tickets.find((t) => t.id === ticket)?.raisedBy
                        }
                      >
                        <small>
                          {m.author_name} · {when(m.created_at)}
                        </small>
                        <p>{m.body}</p>
                      </div>
                    ))}
                    {thread.ticket.status === 'closed' ? (
                      <p>This request is closed.</p>
                    ) : (
                      <form
                        key={ticket}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = e.currentTarget;
                          const body = new FormData(form).get('body');
                          void run(async () => {
                            await portal(
                              'customer',
                              'support/tickets/' + ticket + '/messages',
                              { body },
                            );
                            form.reset();
                            refresh((v) => v + 1);
                            return 'Reply sent.';
                          });
                        }}
                      >
                        <label>
                          Reply
                          <textarea
                            required
                            maxLength={4000}
                            rows={3}
                            name="body"
                          />
                        </label>
                        <button disabled={busy}>Send reply</button>
                      </form>
                    )}
                  </>
                )}
              </article>
            )}
            {tickets.map((t) => (
              <button
                className="ac-request"
                key={t.id}
                disabled={busy}
                aria-pressed={ticket === t.id}
                onClick={() => {
                  if (ticket !== t.id) select(t.id);
                  window.scrollTo(0, 0);
                }}
              >
                <span>
                  <strong>{t.subject}</strong>
                  <small>
                    {t.category} · {when(t.createdAt)}
                  </small>
                </span>
                {t.status.replaceAll('_', ' ')}
              </button>
            ))}
          </>
        )}
      </section>
    </div>
  );
}

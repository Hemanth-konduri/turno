'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarPlus,
  Download,
  Printer,
  RefreshCw,
  Scissors,
} from 'lucide-react';
import type { AvailableSlotDto } from '@turno/shared';
import type { DirectoryProps } from './Directory';
import { salonRequest } from './salon-actions';
import {
  Schedules,
  useDeskData,
  btn,
  main,
  field,
  box,
  grid,
  row,
  values,
  display,
  phone,
  type Fields,
  type Save,
} from './DeskUI';

type Props = {
  initialTool?: string;
  defaultBranch?: string;
  onBranch?: (id: string) => void;
} & Pick<DirectoryProps, 'branches' | 'providers' | 'services'> & {
    queue: (branch: string, session?: string) => void;
  };
type Branch = Props['branches'][number];
type Resource = {
  id: string;
  name: string;
  resource_type: string;
  is_active: boolean;
  occupied: boolean;
  visits: number;
};
type Bundle = {
  id: string;
  name: string;
  price: number;
  currency: string;
  services: string[];
  active: boolean;
};
type Visit = {
  id: string;
  customer: string;
  stylist: string;
  provider_id: string;
  resource_id: string | null;
  resource: string;
  services: string;
  package_name?: string;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
  ordered: boolean;
  price_minor: string;
  currency: string;
  queue_session_id?: string;
  token_label?: string;
};
type Overview = {
  resources: Resource[];
  packages: Bundle[];
  visits: Visit[];
  rights: {
    manage: boolean;
    book: boolean;
    bill: boolean;
    schedule: boolean;
    own: string[];
    reports: boolean;
  };
};
type Receipt = {
  invoice_number: string;
  customer: string;
  salon: string;
  branch: string;
  total_minor: string;
  currency: string;
  issued_at: string;
  method: string;
  service: string;
  lines: { name: string; price: string }[] | null;
};
type Report = {
  stylist: string;
  currency: string;
  bookings: number;
  completed: number;
  cancelled: number;
  missed: number;
  paid: string;
  due: string;
};
type Quote = {
  slots: AvailableSlotDto[];
  totalPriceMinor: number;
  combinedDurationMinutes: number;
  currency: string;
};
const money = (n: number | string, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(
    Number(n) / 100,
  );
const time = (v: string, b: Branch) =>
  new Date(v).toLocaleTimeString('en-IN', {
    timeZone: b.timezone,
    hour: '2-digit',
    minute: '2-digit',
  });
const owed = (v: Visit) =>
  v.status === 'completed' &&
  ['unpaid', 'pay_at_location', 'pending'].includes(v.payment_status);

export default function Salon(props: Props) {
  const [id, choose] = useState(
    props.defaultBranch ??
      props.branches.find((b) => b.status === 'active')?.id,
  );
  const branch = props.branches.find((b) => b.id === id) ?? props.branches[0];
  if (!branch) return <p>Add a branch to open the salon dashboard.</p>;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Scissors size={21} />
            Salon & beauty parlour
          </h2>
          <p className="text-xs text-[#61665e]">
            Local times · {branch.timezone}
          </p>
        </div>
        <label className="max-w-full">
          <span className="sr-only">Salon branch</span>
          <select
            className={field}
            value={branch.id}
            onChange={(e) => {
              choose(e.target.value);
              props.onBranch?.(e.target.value);
            }}
          >
            {props.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Panel key={branch.id} {...props} branch={branch} />
    </>
  );
}

function Panel({
  providers,
  services,
  branch,
  queue,
  initialTool,
}: Props & { branch: Branch }) {
  const router = useRouter();
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: branch.timezone,
  }).format(new Date());
  const [date, pick] = useState(today);
  const [choice, select] = useState(initialTool || 'Bookings');
  const [version, refresh] = useState(0);
  const [error, fail] = useState('');
  const [notice, report] = useState('');
  const [busy, lock] = useState(false);
  const [receipt, print] = useState<Receipt>();
  const [billing, settle] = useState<Visit>();
  const [query, search] = useState('');
  const { data, state } = useDeskData<Overview>(
    branch.id,
    'overview',
    { date },
    version,
    true,
  );
  const stylists = providers.filter(
    (p) =>
      p.branch_ids.includes(branch.id) &&
      ['stylist', 'beautician', 'other'].includes(p.provider_type),
  );
  const catalogue = services.filter(
    (s) =>
      s.is_active &&
      s.allow_pay_at_location &&
      !s.requires_online_payment &&
      (!s.branch_ids.length || s.branch_ids.includes(branch.id)),
  );
  function change(label: string) {
    select(label);
    search('');
    fail('');
    report('');
    settle(undefined);
    print(undefined);
  }
  const save: Save = async (action, fields, message, done) => {
    if (busy) return;
    lock(true);
    fail('');
    report('');
    try {
      const response = await salonRequest(branch.id, action, fields);
      if (response.error) {
        fail(response.error);
        return;
      }
      if (action === 'bill' || action === 'receipt') {
        print(response.data);
        settle(undefined);
      }
      if (action !== 'receipt') {
        refresh((v) => v + 1);
        router.refresh();
      }
      done?.();
      report(message);
    } catch {
      fail('Could not confirm the change. Refresh before retrying.');
    } finally {
      lock(false);
    }
  };
  const rights = data?.rights;
  const tabs = [
    'Bookings',
    ...(rights?.book ? ['New booking'] : []),
    ...(rights?.schedule || rights?.own.length ? ['Stylist schedules'] : []),
    ...(rights?.manage ? ['Chairs & resources', 'Packages'] : []),
    ...(rights?.bill ? ['Billing'] : []),
    ...(rights?.reports ? ['Reports'] : []),
  ];
  const tab =
    tabs.find(
      (t) => t === choice || t.toLowerCase().replaceAll(' ', '-') === choice,
    ) || tabs[0];
  function move(v: Visit, status: string, label: string, confirm = false) {
    return (
      <button
        className={btn}
        onClick={() => {
          if (confirm && !window.confirm(label + ' for ' + v.customer + '?'))
            return;
          void save(
            'transition',
            { visit: v.id, status, expected: v.status },
            v.customer + ' · ' + status.replaceAll('_', ' '),
          );
        }}
      >
        {label}
      </button>
    );
  }
  const visits =
    data?.visits.filter(
      (v) =>
        (tab !== 'Billing' || owed(v) || v.payment_status === 'paid') &&
        [
          v.customer,
          v.stylist,
          v.services,
          v.resource,
          v.package_name,
          v.status,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()),
    ) ?? [];
  return (
    <>
      <nav
        className="mb-4 flex flex-wrap gap-1 border-b pb-3"
        aria-label="Salon sections"
      >
        {tabs.map((t) => (
          <button
            key={t}
            disabled={busy}
            aria-pressed={tab === t}
            className={
              'min-h-11 rounded-xl px-3 text-sm font-medium ' +
              (t === tab ? 'bg-[#d7ff76] text-[#161814]' : 'hover:bg-black/5')
            }
            onClick={() => change(t)}
          >
            {t}
          </button>
        ))}
        <button
          className={btn + ' ml-auto'}
          disabled={busy}
          aria-label="Refresh salon"
          onClick={() => {
            refresh((v) => v + 1);
            fail('');
            report('');
            settle(undefined);
          }}
        >
          <RefreshCw size={16} />
        </button>
      </nav>
      {error && (
        <p
          role="alert"
          className="my-3 rounded-xl bg-rose-50 p-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="my-3 rounded-xl bg-[#effad8] p-3 text-sm">
          {notice}
        </p>
      )}
      {state}
      {receipt && (
        <Invoice
          receipt={receipt}
          branch={branch}
          close={() => print(undefined)}
        />
      )}
      {rights && data && (
        <fieldset disabled={busy} className="min-w-0">
          {['Bookings', 'Billing', 'Chairs & resources'].includes(tab) && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <label>
                <input
                  aria-label="Salon date"
                  type="date"
                  className={field}
                  value={date}
                  onChange={(e) => {
                    if (e.target.value) {
                      pick(e.target.value);
                      change(tab);
                    }
                  }}
                />
              </label>
              {tab !== 'Chairs & resources' && (
                <label className="mr-auto min-w-0">
                  <input
                    type="search"
                    className={field}
                    aria-label="Search bookings"
                    placeholder="Client, stylist or service"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              )}
              {tab === 'Bookings' && rights.book && (
                <>
                  <button className={btn} onClick={() => queue(branch.id)}>
                    Walk-ins →
                  </button>
                  <button
                    className={main}
                    onClick={() => change('New booking')}
                  >
                    <CalendarPlus size={16} />
                    Book visit
                  </button>
                </>
              )}
            </div>
          )}
          {tab === 'New booking' && rights.book && (
            <Booking
              branch={branch}
              today={today}
              initialDate={date}
              providers={stylists}
              services={catalogue}
              data={data}
              save={save}
              done={(day) => {
                pick(day);
                change('Bookings');
              }}
            />
          )}
          {tab === 'Stylist schedules' && (
            <Schedules
              salon
              branch={branch}
              doctors={stylists}
              version={version}
              rights={rights}
              save={save}
            />
          )}
          {tab === 'Chairs & resources' && rights.manage && (
            <Resources items={data.resources} save={save} />
          )}
          {tab === 'Packages' && rights.manage && (
            <Packages items={data.packages} services={catalogue} save={save} />
          )}
          {tab === 'Reports' && rights.reports && (
            <Reports branch={branch} today={today} version={version} />
          )}
          {billing && rights.bill && (
            <form
              className={box + ' mb-4 space-y-3 text-sm'}
              onSubmit={(e) => {
                e.preventDefault();
                void save(
                  'bill',
                  {
                    ...values(e),
                    total: billing.price_minor,
                    visit: billing.id,
                  },
                  'Payment recorded.',
                );
              }}
            >
              <h3 className="font-semibold">
                {billing.customer} ·{' '}
                {money(billing.price_minor, billing.currency)}
              </h3>
              <p>
                {billing.services} · {billing.stylist}
              </p>
              <label className="block">
                Payment received via
                <select className={field} name="method">
                  <option value="cash">Cash</option>
                  <option value="card">Card terminal</option>
                  <option value="upi">UPI</option>
                </select>
              </label>
              <label className="flex gap-2">
                <input required type="checkbox" />I verified that the salon
                received the full payment.
              </label>
              <div className="flex gap-2">
                <button className={main}>Record payment & issue receipt</button>
                <button
                  type="button"
                  className={btn}
                  onClick={() => settle(undefined)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {['Billing', 'Bookings'].includes(tab) && (
            <>
              <div className="bw-totals mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                {[
                  ['Bookings', data.visits.length],
                  [
                    'In service',
                    data.visits.filter((v) => v.status === 'in_progress')
                      .length,
                  ],
                  [
                    'Completed',
                    data.visits.filter((v) => v.status === 'completed').length,
                  ],
                  ['Payment due', data.visits.filter(owed).length],
                ].map(([label, total]) => (
                  <div key={label} className={box}>
                    <strong className="block text-2xl">{total}</strong>
                    <span className="text-sm">{label}</span>
                  </div>
                ))}
              </div>
              {!visits.length && (
                <p className="py-6 text-sm">
                  No matching {tab === 'Billing' ? 'bills' : 'bookings'} on this
                  date.
                </p>
              )}
              {visits.map((v) => (
                <article key={v.id} className={row}>
                  <div className="min-w-32">
                    <strong>{time(v.starts_at, branch)}</strong> –{' '}
                    {time(v.ends_at, branch)}
                    <p className="text-xs capitalize">
                      {v.status.replaceAll('_', ' ')}
                    </p>
                  </div>
                  <div className="flex-1 basis-52 break-words">
                    <strong>{v.customer}</strong>
                    <p>
                      {v.package_name && v.package_name + ' · '}
                      {v.services}
                    </p>
                    <p className="text-xs text-[#61665e]">
                      {v.stylist} · {v.resource || 'No resource'}
                    </p>
                  </div>
                  <div>
                    {money(v.price_minor, v.currency)}
                    <p className="text-xs capitalize">
                      {v.payment_status.replaceAll('_', ' ')}
                    </p>
                  </div>
                  {tab === 'Bookings' &&
                    rights.book &&
                    ['scheduled', 'checked_in'].includes(v.status) &&
                    data.resources.some((r) => r.is_active) && (
                      <form
                        className="flex max-w-full items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const resource = values(e).resource;
                          if (resource !== (v.resource_id ?? ''))
                            void save(
                              'assign',
                              {
                                visit: v.id,
                                resource,
                                previous: v.resource_id ?? '',
                              },
                              'Resource updated.',
                            );
                        }}
                      >
                        <select
                          className={field}
                          aria-label={'Resource for ' + v.customer}
                          name="resource"
                          defaultValue={v.resource_id ?? ''}
                        >
                          <option value="">No resource</option>
                          {data.resources
                            .filter(
                              (r) => r.is_active || r.id === v.resource_id,
                            )
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                        </select>
                        <button className={btn}>Assign</button>
                      </form>
                    )}
                  {tab === 'Bookings' &&
                    (v.queue_session_id ? (
                      <button
                        className={btn}
                        onClick={() => queue(branch.id, v.queue_session_id)}
                      >
                        {v.token_label} →
                      </button>
                    ) : (
                      <>
                        {rights.book &&
                          v.status === 'scheduled' &&
                          move(v, 'checked_in', 'Check in')}
                        {v.status === 'checked_in' &&
                          move(v, 'in_progress', 'Start service')}
                        {v.status === 'in_progress' &&
                          move(v, 'completed', 'Complete visit', true)}
                        {rights.book &&
                          ['checked_in', 'scheduled'].includes(v.status) && (
                            <>
                              {move(v, 'no_show', 'No-show', true)}
                              {move(v, 'cancelled', 'Cancel visit', true)}
                            </>
                          )}
                      </>
                    ))}
                  {rights.bill &&
                    owed(v) &&
                    (v.ordered || v.payment_status === 'pending' ? (
                      <span>Payment order pending</span>
                    ) : (
                      <button
                        className={main}
                        onClick={() => {
                          settle(v);
                          print(undefined);
                          window.scrollTo({ top: 0, behavior: 'instant' });
                        }}
                      >
                        Collect payment
                      </button>
                    ))}
                  {rights.bill && v.payment_status === 'paid' && (
                    <button
                      className={btn}
                      onClick={() => {
                        settle(undefined);
                        void save('receipt', { visit: v.id }, '');
                      }}
                    >
                      Receipt
                    </button>
                  )}
                </article>
              ))}
            </>
          )}
        </fieldset>
      )}
    </>
  );
}

type SaveProps = { save: Save };
function Booking({
  branch,
  providers,
  services,
  data,
  today,
  initialDate,
  done,
  save,
}: SaveProps &
  Pick<Props, 'providers' | 'services'> & {
    branch: Branch;
    data: Overview;
    today: string;
    initialDate: string;
    done: (date: string) => void;
  }) {
  const available = providers.filter(
    (p) => p.status === 'active' && p.is_bookable,
  );
  const [provider, choose] = useState(available[0]?.id || '');
  const [resource, assign] = useState('');
  const [date, pick] = useState(initialDate < today ? today : initialDate);
  const [bundle, apply] = useState('');
  const [ids, select] = useState<string[]>([]);
  const [retry, refresh] = useState(0);
  const stylist = available.find((p) => p.id === provider);
  const skills = services.filter(
    (s) => !stylist?.service_ids.length || stylist.service_ids.includes(s.id),
  );
  const packages = data.packages.filter(
    (p) =>
      p.active && p.services.every((id) => skills.some((s) => s.id === id)),
  );
  const params = {
    date,
    resource,
    provider,
    package: bundle,
    services: ids.join(','),
  };
  const { data: quote, state } = useDeskData<Quote>(
    branch.id,
    date && provider && (bundle || ids.length) ? 'slots' : '',
    params,
    retry,
    true,
  );
  const slots = quote?.slots.filter((s) => s.available) ?? [];
  if (!available.length)
    return (
      <p>
        Assign an active, bookable stylist or beautician to this branch under
        Team.
      </p>
    );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = values(e);
    if (!quote || !slots.some((s) => s.startsAt === fields.start)) return;
    void save(
      'book',
      {
        ...params,
        ...fields,
        phone: phone(fields.phone),
        total: String(quote.totalPriceMinor),
      },
      'Visit booked.',
      () => done(date),
    ).then(() => refresh((n) => n + 1));
  }
  return (
    <form onSubmit={submit} className="grid gap-5 text-sm lg:grid-cols-2">
      <div className={box + ' space-y-3'}>
        <h3 className="font-semibold">Client & appointment</h3>
        <label className="block">
          Client name
          <input className={field} name="name" required maxLength={120} />
        </label>
        <label className="block">
          Phone (default +91)
          <input
            className={field}
            type="tel"
            name="phone"
            required
            maxLength={24}
          />
        </label>
        <label className="block">
          Stylist or beautician
          <select
            className={field}
            value={provider}
            onChange={(e) => {
              choose(e.target.value);
              apply('');
              select([]);
            }}
          >
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name} · {p.specialization || p.provider_type}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Chair, room or equipment
          <select
            className={field}
            value={resource}
            onChange={(e) => assign(e.target.value)}
          >
            <option value="">No resource required</option>
            {data.resources
              .filter((r) => r.is_active)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </label>
        <label className="block">
          Visit date
          <input
            className={field}
            type="date"
            value={date}
            min={today}
            required
            onChange={(e) => pick(e.target.value)}
          />
        </label>
      </div>
      <div className="min-w-0 space-y-3">
        <label className="block">
          Service package
          <select
            className={field}
            value={bundle}
            onChange={(e) => {
              apply(e.target.value);
              select([]);
            }}
          >
            <option value="">Choose individual services</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {money(p.price, p.currency)}
              </option>
            ))}
          </select>
        </label>
        {bundle ? (
          <p>
            {packages
              .find((p) => p.id === bundle)
              ?.services.map((id) => skills.find((s) => s.id === id)?.name)
              .join(' + ')}
          </p>
        ) : (
          <ServicePicker services={skills} ids={ids} set={select} />
        )}
        {state}
        {quote && (
          <>
            <p className={box}>
              {quote.combinedDurationMinutes} minutes ·{' '}
              <strong>{money(quote.totalPriceMinor, quote.currency)}</strong>{' '}
              payable at the salon
            </p>
            <fieldset>
              <legend className="mb-2 font-semibold">
                Available start times
              </legend>
              {!slots.length ? (
                <p>
                  No available times. Try another date, stylist or resource.
                </p>
              ) : (
                <div
                  data-lenis-prevent=""
                  className="flex max-h-56 flex-wrap gap-2 overflow-y-auto"
                >
                  {slots.map((s) => (
                    <label className="cursor-pointer" key={s.startsAt}>
                      <input
                        className="peer sr-only"
                        type="radio"
                        name="start"
                        value={s.startsAt}
                        required
                      />
                      <span
                        className={
                          btn +
                          ' peer-checked:!bg-[#161814] peer-checked:text-white peer-focus-visible:ring-2'
                        }
                      >
                        {s.localTime}
                        {s.reservedForWalkIn ? ' · Reserved' : ''}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </>
        )}
        <button className={main} disabled={!slots.length}>
          Confirm booking
        </button>
      </div>
    </form>
  );
}

function ServicePicker({
  services,
  ids,
  set,
}: Pick<Props, 'services'> & { ids: string[]; set: (ids: string[]) => void }) {
  return (
    <fieldset className="col-span-full">
      <legend className="font-semibold">Services in visit order</legend>
      {!services.length && <p>No eligible services payable at this branch.</p>}
      {services.map((s) => (
        <label
          key={s.id}
          className="flex min-h-11 items-center gap-2 border-b py-2 text-sm"
        >
          <input
            type="checkbox"
            checked={ids.includes(s.id)}
            onChange={(e) =>
              set(
                e.target.checked
                  ? [...ids, s.id]
                  : ids.filter((i) => i !== s.id),
              )
            }
          />
          <span className="flex-1">
            {ids.includes(s.id) ? ids.indexOf(s.id) + 1 + '. ' : ''}
            {s.name}
          </span>
          <span>
            {s.duration_minutes} min · {money(s.price_minor, s.currency)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Resources({ items, save }: SaveProps & { items: Resource[] }) {
  const [item, edit] = useState<Resource>();
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <h3 className="mb-3 font-semibold">Branch resources</h3>
        {!items.length && (
          <p>Add a chair or treatment room to reserve it during bookings.</p>
        )}
        {items.map((r) => (
          <div className={row} key={r.id}>
            <div className="flex-1">
              <strong>{r.name}</strong>
              <p className="capitalize">
                {r.resource_type} · {r.visits} visits on selected date
              </p>
            </div>
            <span
              className={
                'rounded-full px-3 py-1 text-xs ' +
                (r.is_active && !r.occupied ? 'bg-[#e7f9bf]' : 'bg-[#f1f3ee]')
              }
            >
              {!r.is_active
                ? 'Inactive'
                : r.occupied
                  ? 'Occupied now'
                  : 'Free now'}
            </span>
            <button className={btn} onClick={() => edit(r)}>
              Edit
            </button>
          </div>
        ))}
      </div>
      <form
        className={box + ' space-y-3 text-sm'}
        key={item?.id || 'new'}
        onSubmit={(e) => {
          e.preventDefault();
          const fields = values(e);
          void save(
            'resource',
            {
              ...fields,
              item: item?.id || '',
              active: String(!!fields.active),
            },
            'Resource saved.',
            () => edit(undefined),
          );
        }}
      >
        <h3 className="font-semibold">
          {item ? 'Edit resource' : 'Add resource'}
        </h3>
        <label className="block">
          Name
          <input
            className={field}
            name="name"
            required
            maxLength={120}
            defaultValue={item?.name}
          />
        </label>
        <label className="block">
          Type
          <select
            className={field}
            name="type"
            defaultValue={item?.resource_type}
          >
            <option value="chair">Chair</option>
            <option value="room">Room</option>
            <option value="equipment">Equipment</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            name="active"
            defaultChecked={item?.is_active ?? true}
          />
          Available for booking
        </label>
        <div className="flex gap-2">
          <button className={main}>Save resource</button>
          {item && (
            <button
              type="button"
              className={btn}
              onClick={() => edit(undefined)}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function Packages({
  items,
  services,
  save,
}: Pick<Props, 'services'> & SaveProps & { items: Bundle[] }) {
  const [item, edit] = useState<Bundle>();
  const [ids, set] = useState<string[]>([]);
  const selected = services.filter((s) => ids.includes(s.id));
  const currency = selected[0]?.currency || item?.currency || 'INR';
  const missing = ids.filter((id) => !services.some((s) => s.id === id));
  function choose(p?: Bundle) {
    edit(p);
    set(p?.services ?? []);
  }
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div>
        <h3 className="mb-3 font-semibold">Single-visit packages</h3>
        <p className="mb-4 text-sm">
          The selected stylist must offer every service in the package. Existing
          visits retain their booked price.
        </p>
        {!items.length && <p>No packages yet.</p>}
        {items.map((p) => (
          <article key={p.id} className={row}>
            <div className="flex-1">
              <strong>
                {p.name} · {money(p.price, p.currency)}
              </strong>
              <p>
                {p.services
                  .map(
                    (id) =>
                      services.find((s) => s.id === id)?.name ||
                      'Unavailable service',
                  )
                  .join(' + ')}
              </p>
              <span className="text-xs">
                {p.active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <button className={btn} onClick={() => choose(p)}>
              Edit
            </button>
          </article>
        ))}
      </div>
      <form
        className={box + ' ' + grid}
        key={item?.id || 'new'}
        onSubmit={(e) => {
          e.preventDefault();
          const fields = values(e);
          void save(
            'package',
            {
              ...fields,
              item: item?.id || '',
              services: ids.join(','),
              active: String(!!fields.active),
            },
            'Package saved.',
            () => choose(),
          );
        }}
      >
        <h3 className="col-span-full font-semibold">
          {item ? 'Edit package' : 'Create package'}
        </h3>
        <label>
          Name
          <input
            className={field}
            name="name"
            maxLength={120}
            required
            defaultValue={item?.name}
          />
        </label>
        <label>
          Package price ({currency})
          <input
            type="number"
            min={0}
            step="0.01"
            className={field}
            required
            name="price"
            defaultValue={item ? item.price / 100 : ''}
          />
        </label>
        <ServicePicker services={services} ids={ids} set={set} />
        {!!missing.length && (
          <button
            type="button"
            className={btn + ' col-span-full'}
            onClick={() => set(ids.filter((i) => !missing.includes(i)))}
          >
            Remove {missing.length} unavailable services
          </button>
        )}
        <p className="col-span-full">
          {ids.length < 2
            ? 'Choose at least two services.'
            : 'Standard total · ' +
              money(
                selected.reduce((sum, s) => sum + Number(s.price_minor), 0),
                currency,
              ) +
              ' · ' +
              selected.reduce((sum, s) => sum + s.duration_minutes, 0) +
              ' min'}
        </p>
        <label className="col-span-full flex items-center gap-2">
          <input
            type="checkbox"
            name="active"
            defaultChecked={item?.active ?? true}
          />
          Active
        </label>
        <button className={main} disabled={ids.length < 2}>
          Save package
        </button>
        {item && (
          <button type="button" className={btn} onClick={() => choose()}>
            Cancel
          </button>
        )}
      </form>
    </div>
  );
}

function Invoice({
  receipt: r,
  branch,
  close,
}: {
  receipt: Receipt;
  branch: Branch;
  close: () => void;
}) {
  return (
    <section
      id="salon-receipt"
      className={box + ' mx-auto mb-5 max-w-lg space-y-3 text-sm'}
    >
      <style>
        {
          '@media print { body * { visibility:hidden } #salon-receipt, #salon-receipt * {visibility:visible} #salon-receipt {position:absolute;inset:0 auto auto 0;width:100%} #salon-receipt button {display:none} }'
        }
      </style>
      <h3 className="text-lg font-semibold">
        {r.salon} · {r.branch}
      </h3>
      <p>
        Receipt {r.invoice_number} · {display(r.issued_at, branch.timezone)}
      </p>
      <p>{r.customer}</p>
      {(r.lines || [{ name: r.service, price: r.total_minor }]).map(
        (line, i) => (
          <div key={i} className="flex justify-between gap-3 border-t pt-2">
            <span>{line.name}</span>
            {money(line.price, r.currency)}
          </div>
        ),
      )}
      <strong className="flex justify-between border-t pt-3">
        <span>Paid · {r.method.toUpperCase()}</span>
        {money(r.total_minor, r.currency)}
      </strong>
      <div className="flex gap-2">
        <button className={main} onClick={() => window.print()}>
          <Printer size={16} />
          Print receipt
        </button>
        <button className={btn} onClick={close}>
          Close
        </button>
      </div>
    </section>
  );
}

function Reports({
  branch,
  today,
  version,
}: {
  branch: Branch;
  today: string;
  version: number;
}) {
  const [range, set] = useState({ from: today.slice(0, 8) + '01', to: today });
  const { data, state } = useDeskData<Report[]>(
    branch.id,
    'report',
    range,
    version,
    true,
  );
  const headers = [
    'Stylist',
    'Bookings',
    'Completed',
    'Cancelled',
    'No-shows',
    'Paid',
    'Due',
    'Currency',
  ];
  const rows = (data ?? []).map((r) => [
    r.stylist,
    r.bookings,
    r.completed,
    r.cancelled,
    r.missed,
    (Number(r.paid) / 100).toFixed(2),
    (Number(r.due) / 100).toFixed(2),
    r.currency,
  ]);
  function download() {
    const csv = [
      ['Branch', branch.name],
      ['From', range.from],
      ['Through', range.to],
      headers,
      ...rows,
    ]
      .map((r) =>
        r
          .map((v) => {
            const s = String(v);
            return (
              '"' +
              (/^\s*[=+@-]/.test(s) ? "'" : '') +
              s.replaceAll('"', '""') +
              '"'
            );
          })
          .join(','),
      )
      .join('\r\n');
    const link = document.createElement('a');
    link.download = 'salon-' + range.from + '-' + range.to + '.csv';
    link.href = URL.createObjectURL(
      new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <>
      <form
        className="flex flex-wrap items-end gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const fields = values(e);
          set({ from: fields.from, to: fields.to });
        }}
      >
        <label>
          From
          <input
            className={field}
            type="date"
            name="from"
            required
            defaultValue={range.from}
          />
        </label>
        <label>
          Through
          <input
            className={field}
            type="date"
            name="to"
            required
            defaultValue={range.to}
          />
        </label>
        <button className={main}>Run report</button>
        <button
          type="button"
          className={btn + ' ml-auto'}
          disabled={!rows.length}
          onClick={download}
        >
          <Download size={16} />
          Export CSV
        </button>
      </form>
      {state}
      {data && (
        <>
          <h3 className="my-5 font-semibold">
            {branch.name} · {range.from} – {range.to}
          </h3>
          {[...new Set(data.map((r) => r.currency))].map((currency) => {
            const group = data.filter((r) => r.currency === currency);
            const total = (k: 'bookings' | 'completed' | 'paid' | 'due') =>
              group.reduce((sum, r) => sum + Number(r[k]), 0);
            return (
              <div
                className="bw-totals mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4"
                key={currency}
              >
                {[
                  ['Bookings', total('bookings')],
                  ['Completed', total('completed')],
                  ['Paid', money(total('paid'), currency)],
                  ['Due', money(total('due'), currency)],
                ].map(([label, v]) => (
                  <div className={box} key={label}>
                    <span className="text-sm">{label}</span>
                    <strong className="block text-xl">{v}</strong>
                  </div>
                ))}
              </div>
            );
          })}
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <caption className="mb-2 text-left font-semibold">
                Stylist performance
              </caption>
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th key={h} className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    {r.map((v, j) => (
                      <td className="p-3" key={j}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p>No bookings in this period.</p>}
          <p className="my-4 text-xs text-[#61665e]">
            Totals are grouped by visit date. Due includes completed visits
            awaiting payment.
          </p>
        </>
      )}
    </>
  );
}

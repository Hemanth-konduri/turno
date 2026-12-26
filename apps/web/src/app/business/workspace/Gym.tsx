'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Download, Dumbbell, RefreshCw } from 'lucide-react';
import { MembershipPass } from '@/components/customer/MembershipPass';
import type { DirectoryProps } from './Directory';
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
import { gymRequest } from './gym-actions';

type Props = {
  initialTool?: string;
  defaultBranch?: string;
  onBranch?: (id: string) => void;
} & Pick<DirectoryProps, 'branches' | 'providers'> & {
    team: () => void;
  };
type Branch = Props['branches'][number];
type Plan = {
  id: string;
  name: string;
  description: string;
  duration_unit: string;
  duration_count: number;
  price_minor: string;
  currency: string;
  branch_scope: string;
  access_scope: string;
  max_freeze_days: number;
  max_freeze_count: number;
  grace_days: number;
  is_active: boolean;
  benefits: string[];
};
type Member = {
  id: string;
  plan_id: string;
  full_name: string;
  phone: string;
  email: string;
  linked: boolean;
  plan: string;
  state: string;
  starts_on: string;
  ends_on: string;
  renewed: boolean;
  trainer: string | null;
  total: number;
  total_frozen_days: number;
  freeze_days: string;
  freeze_count: string;
  freeze?: { id: string; start: string; end: string; status: string };
};
type Overview = {
  today: string;
  plans: Plan[];
  facilities: { id: string; name: string; capacity: number }[];
  rights: {
    members: boolean;
    plans: boolean;
    sales: boolean;
    classes: boolean;
    checkin: boolean;
    schedule: boolean;
    reports: boolean;
    own: string[];
  };
};
type Shared = {
  branch: Branch;
  trainers: Props['providers'];
  info: Overview;
  version: number;
  save: Save;
};
type Attendance = {
  id: string;
  full_name: string;
  plan: string;
  facility: string;
  checked_in_at: string;
  checked_out_at: string;
};
type Session = {
  id: string;
  title: string;
  trainer_provider_id: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  waitlist_capacity: number;
  facility_id: string;
  status: string;
  roster: { id: string; name: string; status: string }[];
};
type Report = {
  visits: number;
  visitors: number;
  sessions: number;
  attended: number;
  missed: number;
  plans: {
    plan: string;
    terms: number;
    renewals: number;
    currency: string;
    paid: string;
  }[];
};
const money = (price: string, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(
    Number(price) / 100,
  );
const label = (v: string) => v.replaceAll('_', ' ');
function local(iso: string, zone: string) {
  return new Date(iso)
    .toLocaleString('sv-SE', { timeZone: zone })
    .slice(0, 16)
    .replace(' ', 'T');
}
function useGym<T>(
  branch: Branch,
  action: string,
  data: Fields,
  version: number,
) {
  return useDeskData<T>(branch.id, action, data, version, 'gym');
}

export default function Gym({
  branches,
  providers,
  team,
  initialTool,
  defaultBranch,
  onBranch,
}: Props) {
  const active = branches.filter((b) => b.status === 'active');
  const [id, choose] = useState(defaultBranch ?? active[0]?.id);
  const branch = active.find((b) => b.id === id) ?? active[0];
  if (!branch) return <p>Add an active branch to open the gym dashboard.</p>;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Dumbbell size={22} />
            Gym & fitness
          </h2>
          <p className="text-xs text-[#61665e]">
            Local time · {branch.timezone}
          </p>
        </div>
        <label className="max-w-full">
          <span className="sr-only">Gym branch</span>
          <select
            className={field}
            value={branch.id}
            onChange={(e) => {
              choose(e.target.value);
              onBranch?.(e.target.value);
            }}
          >
            {active.map((b) => (
              <option value={b.id} key={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Desk
        key={branch.id}
        branch={branch}
        initialTool={initialTool}
        team={team}
        trainers={providers.filter(
          (p) =>
            p.branch_ids.includes(branch.id) && p.provider_type === 'trainer',
        )}
      />
    </>
  );
}

function Desk({
  branch,
  trainers,
  team,
  initialTool,
}: Pick<Shared, 'branch' | 'trainers'> & Pick<Props, 'team' | 'initialTool'>) {
  const [tab, select] = useState(initialTool || '');
  const [version, reload] = useState(0);
  const [catalogue, update] = useState(0);
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const [notice, report] = useState('');
  const { data: info, state } = useGym<Overview>(
    branch,
    'overview',
    {},
    catalogue,
  );
  const save: Save = async (action, fields, message, done) => {
    if (busy) return;
    lock(true);
    fail('');
    report('');
    try {
      const result = await gymRequest(branch.id, action, fields);
      if (result.error) {
        fail(result.error);
        return;
      }
      if (action === 'scan' && !result.data.granted) {
        fail(result.data.detail || label(result.data.result));
        return;
      }
      if (action === 'scan')
        message =
          'Checked in · ' +
          result.data.memberName +
          ' · ' +
          result.data.planName;
      if (action === 'renew' || action === 'enroll')
        message += ' Starts ' + result.data.start + '.';
      if (['plan', 'facility'].includes(action)) update((n) => n + 1);
      reload((n) => n + 1);
      done?.();
      report(message);
    } catch {
      fail('Could not confirm the update. Refresh before trying again.');
    } finally {
      lock(false);
    }
  };
  const rights = info?.rights;
  const tabs = [
    ...(rights?.members ? ['Members'] : []),
    ...(rights?.plans ? ['Plans'] : []),
    ...(rights?.checkin ? ['Attendance'] : []),
    ...(rights?.schedule || rights?.own.length ? ['Trainers'] : []),
    ...(rights?.classes || rights?.own.length ? ['Classes'] : []),
    ...(rights?.reports ? ['Reports'] : []),
  ];
  const current =
    tabs.find(
      (t) => t === tab || t.toLowerCase().replaceAll(' ', '-') === tab,
    ) || tabs[0];
  return (
    <>
      <nav
        aria-label="Gym sections"
        className="mb-4 flex flex-wrap gap-1 border-b pb-3"
      >
        {tabs.map((t) => (
          <button
            className={
              'min-h-11 rounded-xl px-3 text-sm font-medium ' +
              (current === t
                ? 'bg-[#d7ff76] text-[#161814]'
                : 'hover:bg-black/5')
            }
            key={t}
            disabled={busy}
            aria-pressed={current === t}
            onClick={() => {
              select(t);
              fail('');
              report('');
            }}
          >
            {t}
          </button>
        ))}
        <button
          className={btn + ' ml-auto'}
          disabled={busy}
          aria-label="Refresh gym"
          onClick={() => {
            update((v) => v + 1);
            fail('');
            report('');
          }}
        >
          <RefreshCw size={16} />
        </button>
      </nav>
      {state}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4 rounded-xl bg-[#effad8] p-3 text-sm">
          {notice}
        </p>
      )}
      {info && (
        <fieldset disabled={busy} className="min-w-0">
          {!current && <p>No gym tools are assigned to your role.</p>}
          {current === 'Members' && (
            <Members {...{ branch, trainers, info, version, save }} />
          )}
          {current === 'Plans' && <Plans info={info} save={save} />}
          {current === 'Attendance' && (
            <Checkins {...{ branch, info, save, version }} />
          )}
          {current === 'Trainers' && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  Manage shifts and leave here. Assign personal trainers under
                  Members.
                </p>
                <button className={btn} onClick={team}>
                  Trainer profiles →
                </button>
              </div>
              <Schedules
                branch={branch}
                version={version}
                doctors={trainers.filter((p) => p.status === 'active')}
                rights={info.rights}
                save={save}
                salon="gym"
              />
            </>
          )}
          {current === 'Classes' && (
            <Classes {...{ branch, trainers, info, version, save }} />
          )}
          {current === 'Reports' && (
            <Reports branch={branch} info={info} version={version} />
          )}
        </fieldset>
      )}
    </>
  );
}

function Members(props: Shared) {
  const { branch, info, version } = props;
  const [query, search] = useState('');
  const [filter, choose] = useState('');
  const [page, go] = useState(0);
  const [selected, pick] = useState('');
  const [form, open] = useState('');
  const { data, state } = useGym<Member[]>(
    branch,
    'members',
    { query, filter, page: String(page) },
    version,
  );
  const member = data?.find((m) => m.id === selected);
  function close() {
    open('');
    pick('');
  }
  function reset() {
    close();
    go(0);
    search('');
    choose('');
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <form
          className="mr-auto flex min-w-0 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search(values(e).query);
            go(0);
            close();
          }}
        >
          <input
            name="query"
            className={field}
            type="search"
            key={query}
            defaultValue={query}
            placeholder="Member, phone or email"
            aria-label="Search members"
          />
          <button className={btn}>Search</button>
        </form>
        <label>
          <select
            className={field}
            aria-label="Membership status"
            value={filter}
            onChange={(e) => {
              choose(e.target.value);
              go(0);
              close();
            }}
          >
            <option value="">All memberships</option>
            {[
              'active',
              'expiring',
              'upcoming',
              'pending_payment',
              'frozen',
              'expired',
              'cancelled',
            ].map((v) => (
              <option key={v} value={v}>
                {v === 'expiring' ? 'Expires in 7 days' : label(v)}
              </option>
            ))}
          </select>
        </label>
        {info.rights.sales && (
          <button
            className={main}
            onClick={() => {
              pick('');
              open('enroll');
            }}
          >
            Enroll member
          </button>
        )}
      </div>
      {state}
      {form === 'enroll' && (
        <MemberForm {...props} action="enroll" close={reset} />
      )}
      {data?.length === 0 && (
        <p className="py-6 text-sm">No matching memberships in this branch.</p>
      )}
      {data?.map((m) => (
        <article key={m.id}>
          <div className={row}>
            <div className="min-w-0 flex-1 basis-44 break-words">
              <strong>{m.full_name}</strong>
              <p>{m.phone || m.email}</p>
            </div>
            <div className="flex-1 basis-52">
              <strong>{m.plan}</strong>
              <p className="text-xs text-[#61665e]">
                {m.starts_on
                  ? m.starts_on + ' – ' + m.ends_on
                  : 'Awaiting activation'}
              </p>
            </div>
            <span
              className={
                'rounded-full px-3 py-1 text-xs capitalize ' +
                (m.state === 'active' ? 'bg-[#e7f9bf]' : 'bg-[#f1f3ee]')
              }
            >
              {label(m.state)}
              {m.renewed ? ' · renewed' : ''}
            </span>
            <button
              className={btn}
              onClick={() => {
                if (selected === m.id) close();
                else {
                  pick(m.id);
                  open('');
                }
              }}
            >
              {selected === m.id ? 'Close' : 'Manage'}
            </button>
          </div>
          {member?.id === m.id && (
            <div className={box + ' mb-4 space-y-3 text-sm'}>
              <p>
                {m.email} · {m.linked ? 'Linked account' : 'Guest member'} ·
                Trainer{' '}
                {props.trainers.find((t) => t.id === m.trainer)?.display_name ||
                  'unassigned'}
              </p>
              <p>
                Freeze allowance · {m.total_frozen_days} of {m.freeze_days} days
                used · {m.freeze_count} freezes per term
              </p>
              {m.freeze && (
                <p>
                  Freeze {m.freeze.status} · {m.freeze.start} – {m.freeze.end}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {info.rights.sales &&
                  !m.renewed &&
                  !m.freeze &&
                  ['active', 'expired'].includes(m.state) && (
                    <button className={main} onClick={() => open('renew')}>
                      Renew
                    </button>
                  )}
                {!m.linked && (
                  <button className={btn} onClick={() => open('contact')}>
                    Edit contact
                  </button>
                )}
                {['active', 'upcoming', 'frozen'].includes(m.state) && (
                  <>
                    <button className={btn} onClick={() => open('assign')}>
                      Assign trainer
                    </button>
                    {!m.freeze &&
                      !m.renewed &&
                      m.state === 'active' &&
                      Number(m.freeze_days) > m.total_frozen_days && (
                        <button className={btn} onClick={() => open('freeze')}>
                          Freeze
                        </button>
                      )}
                    {m.freeze && (
                      <button
                        className={btn}
                        onClick={() =>
                          window.confirm('End this freeze now?') &&
                          props.save(
                            'resume',
                            { member: m.id, freeze: m.freeze!.id },
                            'Freeze resolved.',
                            close,
                          )
                        }
                      >
                        {m.freeze.status === 'scheduled'
                          ? 'Cancel freeze'
                          : 'Resume now'}
                      </button>
                    )}
                    <button className={btn} onClick={() => open('cancel')}>
                      Cancel membership
                    </button>
                  </>
                )}
              </div>
              {form && (
                <MemberForm
                  key={form}
                  {...props}
                  member={m}
                  action={form}
                  close={reset}
                />
              )}
              {m.state === 'active' && (
                <MembershipPass
                  member={m.id}
                  load={async () => {
                    const r = await gymRequest(branch.id, 'pass', {
                      member: m.id,
                    });
                    if (r.error) throw new Error(r.error);
                    return r.data.qrPayload;
                  }}
                />
              )}
            </div>
          )}
        </article>
      ))}
      {data && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <button
            className={btn}
            disabled={!page}
            onClick={() => {
              close();
              go(page - 1);
            }}
          >
            Previous
          </button>
          Page {page + 1} · {data[0]?.total || 0} terms
          <button
            className={btn}
            disabled={(page + 1) * 30 >= (data[0]?.total || 0)}
            onClick={() => {
              close();
              go(page + 1);
            }}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}

function MemberForm({
  info,
  trainers,
  member: m,
  save,
  action,
  close,
}: Shared & { member?: Member; action: string; close: () => void }) {
  const active = info.plans.filter((p) => p.is_active);
  const [planId, choose] = useState(m?.plan_id || '');
  const plan = active.find((p) => p.id === planId) ?? active[0];
  const sale = ['enroll', 'renew'].includes(action);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = values(e);
    if (
      action === 'cancel' &&
      !window.confirm(
        'End membership access immediately? This does not issue a refund.',
      )
    )
      return;
    void save(
      action,
      {
        ...fields,
        member: m?.id || '',
        phone: phone(fields.phone || ''),
        plan: plan?.id || '',
        total: plan?.price_minor || '',
      },
      sale ? 'Membership recorded.' : 'Member updated.',
      close,
    );
  }
  return (
    <form className={box + ' ' + grid + ' mb-4'} onSubmit={submit}>
      <h3 className="col-span-full font-semibold capitalize">
        {action === 'assign'
          ? 'Personal trainer'
          : action === 'cancel'
            ? 'Cancel membership'
            : action + ' member'}
      </h3>
      {['enroll', 'contact'].includes(action) && (
        <>
          <label>
            Full name
            <input
              name="name"
              className={field}
              required
              maxLength={120}
              defaultValue={m?.full_name}
            />
          </label>
          <label>
            Phone (default +91)
            <input
              type="tel"
              name="phone"
              className={field}
              required
              defaultValue={m?.phone}
            />
          </label>
          <label>
            Email (optional)
            <input
              type="email"
              name="email"
              className={field}
              defaultValue={m?.email || ''}
            />
          </label>
        </>
      )}
      {sale &&
        (plan ? (
          <>
            <label>
              Membership plan
              <select
                className={field}
                value={plan.id}
                onChange={(e) => choose(e.target.value)}
              >
                {active.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {money(p.price_minor, p.currency)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Payment received via
              <select className={field} name="method">
                <option value="cash">Cash</option>
                <option value="card">Card terminal</option>
                <option value="upi">UPI</option>
              </select>
            </label>
            <p className="col-span-full">
              {plan.duration_count} {plan.duration_unit}(s) ·{' '}
              {label(plan.branch_scope)} · {plan.max_freeze_days} freeze days.{' '}
              {m
                ? 'Renewals start after the current term, or today if expired.'
                : 'Access starts today.'}
            </p>
            <label className="col-span-full flex items-center gap-2">
              <input type="checkbox" required />I verified receipt of{' '}
              {money(plan.price_minor, plan.currency)} at the gym.
            </label>
          </>
        ) : (
          <p>Create an active plan first.</p>
        ))}
      {action === 'assign' && (
        <label>
          Trainer
          <select
            name="trainer"
            className={field}
            defaultValue={m?.trainer || ''}
          >
            <option value="">Unassigned</option>
            {trainers
              .filter((t) => t.status === 'active')
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.display_name}
                </option>
              ))}
          </select>
        </label>
      )}
      {action === 'freeze' && (
        <>
          <label>
            First frozen day
            <input
              type="date"
              className={field}
              name="start"
              required
              min={info.today}
              max={m?.ends_on}
            />
          </label>
          <label>
            Last frozen day
            <input
              type="date"
              className={field}
              name="end"
              required
              min={info.today}
              max={m?.ends_on}
            />
          </label>
          <p className="col-span-full">
            Both dates count. The term extends by the days used when the freeze
            ends.
          </p>
        </>
      )}
      {['cancel', 'freeze'].includes(action) && (
        <label>
          Reason
          <input className={field} name="reason" maxLength={250} required />
        </label>
      )}
      <div className="col-span-full flex gap-2">
        <button className={main} disabled={sale && !plan}>
          {sale
            ? 'Confirm payment & ' + action
            : action === 'cancel'
              ? 'End membership'
              : 'Save changes'}
        </button>
        <button className={btn} type="button" onClick={close}>
          Back
        </button>
      </div>
    </form>
  );
}

function Plans({ info, save }: Pick<Shared, 'info' | 'save'>) {
  const [item, edit] = useState<Plan>();
  const numeric = (title: string, name: string, value: number, min = 0) => (
    <label>
      {title}
      <input
        className={field}
        required
        name={name}
        type="number"
        min={min}
        defaultValue={value}
      />
    </label>
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div>
        <h3 className="font-semibold">Gym-wide plans</h3>
        <p className="my-3 text-sm">
          Changes apply to new purchases and renewals. Current terms retain
          their original price and freeze limits.
        </p>
        {info.plans.map((p) => (
          <div key={p.id} className={row}>
            <div className="flex-1">
              <strong>
                {p.name} · {money(p.price_minor, p.currency)}
              </strong>
              <p>
                {p.duration_count} {p.duration_unit}(s) ·{' '}
                {label(p.branch_scope)} · {p.max_freeze_days} freeze days
              </p>
              <p className="text-xs">
                {p.is_active ? 'Active' : 'Inactive'} · {label(p.access_scope)}
              </p>
            </div>
            <button className={btn} onClick={() => edit(p)}>
              Edit
            </button>
          </div>
        ))}
      </div>
      <form
        className={box + ' ' + grid}
        key={item?.id || 'new'}
        onSubmit={(e) => {
          e.preventDefault();
          const fields = values(e);
          void save(
            'plan',
            {
              ...fields,
              item: item?.id || '',
              active: String(!!fields.active),
            },
            'Plan saved.',
            () => edit(undefined),
          );
        }}
      >
        <h3 className="col-span-full font-semibold">
          {item ? 'Edit plan' : 'Create plan'}
        </h3>
        <label>
          Name
          <input
            className={field}
            name="name"
            defaultValue={item?.name}
            required
            maxLength={120}
          />
        </label>
        <label>
          Price ({item?.currency || 'INR'})
          <input
            className={field}
            name="price"
            required
            type="number"
            step="0.01"
            min={0}
            defaultValue={item ? Number(item.price_minor) / 100 : ''}
          />
        </label>
        {numeric('Duration', 'count', item?.duration_count ?? 1, 1)}
        <label>
          Unit
          <select
            className={field}
            name="unit"
            defaultValue={item?.duration_unit || 'month'}
          >
            <option value="day">Days</option>
            <option value="month">Months</option>
            <option value="year">Years</option>
          </select>
        </label>
        <label>
          Access
          <select
            className={field}
            name="scope"
            defaultValue={item?.branch_scope}
          >
            <option value="single_branch">Home branch</option>
            <option value="all_branches">All branches</option>
          </select>
        </label>
        {numeric('Grace days', 'grace', item?.grace_days ?? 0)}
        {numeric('Total freeze days', 'days', item?.max_freeze_days ?? 0)}
        {numeric('Number of freezes', 'times', item?.max_freeze_count ?? 0)}
        <label className="col-span-full">
          Description
          <input
            className={field}
            name="description"
            defaultValue={item?.description || ''}
          />
        </label>
        <label className="col-span-full">
          Benefits (one per line)
          <textarea
            className={field + ' py-2'}
            name="benefits"
            defaultValue={item?.benefits.join('\n')}
          />
        </label>
        <label className="col-span-full flex gap-2">
          <input
            type="checkbox"
            name="active"
            defaultChecked={item?.is_active ?? true}
          />
          Available for enrollment
        </label>
        <button className={main}>Save plan</button>
        {item && (
          <button type="button" className={btn} onClick={() => edit(undefined)}>
            Cancel
          </button>
        )}
      </form>
    </div>
  );
}

function Scanner({ read }: { read: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(read);
  useEffect(() => {
    callback.current = read;
  }, [read]);
  const [error, setError] = useState('');
  useEffect(() => {
    let stopped = false,
      stream: MediaStream | undefined,
      timer: number | undefined;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    async function run() {
      const { default: decode } = await import('jsqr');
      if (stopped) return;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      const el = video.current;
      if (!el || stopped) return stop();
      el.srcObject = stream;
      await el.play();
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      function frame() {
        if (stopped || !el) return;
        if (el.readyState >= 2 && el.videoWidth) {
          canvas.width = Math.min(800, el.videoWidth);
          canvas.height = Math.round(
            (canvas.width * el.videoHeight) / el.videoWidth,
          );
          ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
          const code = decode(
            ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          );
          if (code?.data) {
            stop();
            callback.current(code.data);
            return;
          }
        }
        timer = window.setTimeout(frame, 250);
      }
      frame();
    }
    run().catch(() => {
      if (!stopped)
        setError(
          'Camera unavailable. Check browser permissions or use a USB scanner.',
        );
      stop();
    });
    return stop;
  }, []);
  return error ? (
    <p role="alert">{error}</p>
  ) : (
    <video
      ref={video}
      muted
      playsInline
      className="max-h-72 w-full rounded-xl bg-black"
    />
  );
}
function Checkins({
  branch,
  info,
  save,
  version,
}: Pick<Shared, 'branch' | 'info' | 'save' | 'version'>) {
  const [date, setDate] = useState(''),
    [facility, choose] = useState(''),
    [camera, toggle] = useState(false);
  const { data, state } = useGym<Attendance[]>(
    branch,
    'attendance',
    { date },
    version,
  );
  function read(code: string) {
    toggle(false);
    void save('scan', { facility, code }, '');
  }
  return (
    <div className="grid gap-4">
      <section className={box}>
        <h3 className="font-semibold">Scan a membership pass</h3>
        <div className={row}>
          <select
            aria-label="Entry point"
            className={field}
            value={facility}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Branch entrance</option>
            {info.facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <button className={main} onClick={() => toggle(!camera)}>
            <Camera size={16} />
            {camera ? 'Stop camera' : 'Open camera'}
          </button>
        </div>
        {camera ? (
          <Scanner read={read} />
        ) : (
          <form
            className={row}
            onSubmit={(e) => {
              e.preventDefault();
              read(values(e).code);
              e.currentTarget.reset();
            }}
          >
            <input
              className={field}
              name="code"
              type="password"
              required
              autoComplete="off"
              aria-label="Pass code"
              placeholder="Scan or paste QR content"
            />
            <button className={btn}>Check in</button>
          </form>
        )}
      </section>
      <section className={box}>
        <div className={row}>
          <h3 className="mr-auto font-semibold">
            {date ? 'Visit log' : 'Currently inside'}
          </h3>
          <input
            aria-label="Attendance date"
            className={field}
            type="date"
            value={date}
            max={info.today}
            onChange={(e) => setDate(e.target.value)}
          />
          {date && (
            <button className={btn} onClick={() => setDate('')}>
              Show inside
            </button>
          )}
        </div>
        {state}
        {data && !data.length && <p>No visits to show.</p>}
        {data?.map((a) => (
          <div key={a.id} className={row}>
            <div className="mr-auto">
              <strong>{a.full_name}</strong> · {a.plan} ·{' '}
              {a.facility || branch.name}
              <p>In {display(a.checked_in_at, branch.timezone)}</p>
            </div>
            {a.checked_out_at ? (
              'Out ' + display(a.checked_out_at, branch.timezone)
            ) : (
              <button
                className={btn}
                onClick={() => save('checkout', { item: a.id }, 'Checked out.')}
              >
                Check out
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

function Classes({ branch, info, trainers, version, save }: Shared) {
  const [date, setDate] = useState(info.today),
    [edit, choose] = useState<Session | null>(),
    [reserve, select] = useState(''),
    [query, search] = useState('');
  const { data, state } = useGym<Session[]>(
    branch,
    'classes',
    { date },
    version,
  );
  const members = useGym<Member[]>(
    branch,
    reserve ? 'members' : '',
    { filter: 'active', query },
    version,
  );
  const manage = info.rights.classes;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Class date
          <input
            value={date}
            type="date"
            className={field}
            onChange={(e) => {
              setDate(e.target.value || info.today);
              choose(undefined);
              select('');
            }}
          />
        </label>
        {manage && (
          <button className={main} onClick={() => choose(null)}>
            Schedule class
          </button>
        )}
      </div>
      {manage && info.rights.plans && (
        <details className={box}>
          <summary className="cursor-pointer">
            Add a room or training area
          </summary>
          <form
            className={row}
            onSubmit={(e) => {
              e.preventDefault();
              void save('facility', values(e), 'Training area added.');
            }}
          >
            <label>
              Name
              <input className={field} name="name" required />
            </label>
            <label>
              Capacity
              <input
                className={field}
                type="number"
                name="capacity"
                min="1"
                required
              />
            </label>
            <button className={btn}>Add room</button>
          </form>
        </details>
      )}
      {edit !== undefined && (
        <form
          key={edit?.id || 'new'}
          className={box}
          onSubmit={(e) => {
            e.preventDefault();
            const fields = values(e);
            void save(
              'class',
              { ...fields, item: edit?.id || '' },
              'Class saved.',
              () => {
                choose(undefined);
                setDate(fields.start.slice(0, 10));
              },
            );
          }}
        >
          <div className={grid}>
            <label>
              Class name
              <input
                className={field}
                name="title"
                required
                defaultValue={edit?.title}
              />
            </label>
            <label>
              Trainer
              <select
                className={field}
                required
                name="trainer"
                defaultValue={edit?.trainer_provider_id || ''}
              >
                <option value="">Choose trainer</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.display_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Room
              <select
                className={field}
                name="facility"
                defaultValue={edit?.facility_id || ''}
              >
                <option value="">Unassigned</option>
                {info.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {f.capacity} seats
                  </option>
                ))}
              </select>
            </label>
            <label>
              Starts
              <input
                className={field}
                type="datetime-local"
                required
                name="start"
                defaultValue={
                  edit
                    ? local(edit.starts_at, branch.timezone)
                    : date + 'T09:00'
                }
              />
            </label>
            <label>
              Ends
              <input
                className={field}
                type="datetime-local"
                required
                name="end"
                defaultValue={
                  edit ? local(edit.ends_at, branch.timezone) : date + 'T10:00'
                }
              />
            </label>
            <label>
              Seats
              <input
                className={field}
                name="capacity"
                type="number"
                min="1"
                required
                defaultValue={edit?.capacity ?? 10}
              />
            </label>
            <label>
              Waitlist places
              <input
                className={field}
                name="wait"
                type="number"
                min="0"
                required
                defaultValue={edit?.waitlist_capacity ?? 0}
              />
            </label>
          </div>
          <div className={row}>
            <button className={main}>Save class</button>
            <button
              type="button"
              className={btn}
              onClick={() => choose(undefined)}
            >
              Discard
            </button>
          </div>
        </form>
      )}
      {state}
      {data && !data.length && <p>No classes on this date.</p>}
      {data?.map((s) => {
        const open = s.status === 'scheduled',
          waiting = s.roster.filter((r) => r.status === 'waitlisted').length;
        return (
          <article key={s.id} className={box}>
            <h3 className="font-semibold">
              {s.title} · {label(s.status)}
            </h3>
            <p>
              {display(s.starts_at, branch.timezone)} –{' '}
              {display(s.ends_at, branch.timezone)}
            </p>
            <p className="mb-3 text-sm">
              {
                trainers.find((t) => t.id === s.trainer_provider_id)
                  ?.display_name
              }{' '}
              ·{' '}
              {info.facilities.find((f) => f.id === s.facility_id)?.name ||
                'No room assigned'}{' '}
              · {s.roster.length - waiting}/{s.capacity} seats · {waiting}/
              {s.waitlist_capacity} waiting
            </p>
            {open && manage && (
              <div className={row}>
                {info.rights.members && (
                  <button
                    className={main}
                    onClick={() => {
                      search('');
                      select(reserve === s.id ? '' : s.id);
                    }}
                  >
                    {reserve === s.id ? 'Close picker' : 'Add member'}
                  </button>
                )}
                {!s.roster.length && (
                  <button className={btn} onClick={() => choose(s)}>
                    Edit
                  </button>
                )}
                <button
                  className={btn}
                  onClick={() =>
                    confirm('Complete this class and close its waitlist?') &&
                    save('finishClass', { item: s.id }, 'Class completed.')
                  }
                >
                  Complete
                </button>
                <button
                  className={btn}
                  onClick={() =>
                    confirm('Cancel this class and its bookings?') &&
                    save('cancelClass', { item: s.id }, 'Class cancelled.')
                  }
                >
                  Cancel class
                </button>
              </div>
            )}
            {open && reserve === s.id && (
              <>
                <form
                  className={row}
                  onSubmit={(e) => {
                    e.preventDefault();
                    search(values(e).query);
                  }}
                >
                  <label>
                    Name or phone
                    <input className={field} name="query" />
                  </label>
                  <button className={btn}>Find members</button>
                </form>
                {members.state}
                {members.data?.length ? (
                  <form
                    className={row}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save(
                        'reserve',
                        { item: s.id, ...values(e) },
                        'Roster updated.',
                        () => select(''),
                      );
                    }}
                  >
                    <select
                      className={field}
                      name="member"
                      aria-label="Active member"
                      required
                      defaultValue=""
                    >
                      <option value="">Choose member</option>
                      {members.data.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} · {m.phone} · {m.plan}
                        </option>
                      ))}
                    </select>
                    <button className={main}>
                      {s.roster.length >= s.capacity
                        ? 'Join waitlist'
                        : 'Reserve seat'}
                    </button>
                  </form>
                ) : (
                  members.data && <p>No active members found.</p>
                )}
              </>
            )}
            {s.roster.map((r) => (
              <div className={row} key={r.id}>
                <span className="mr-auto">{r.name}</span>
                {open && r.status !== 'waitlisted' ? (
                  <select
                    className={field + ' max-w-44'}
                    aria-label={r.name + ' attendance'}
                    value={r.status}
                    onChange={(e) =>
                      save(
                        'mark',
                        { item: s.id, booking: r.id, status: e.target.value },
                        'Attendance saved.',
                      )
                    }
                  >
                    <option value="booked">Booked</option>
                    <option value="attended">Attended</option>
                    <option value="no_show">No show</option>
                  </select>
                ) : (
                  label(r.status)
                )}
              </div>
            ))}
          </article>
        );
      })}
    </div>
  );
}

function Reports({
  branch,
  info,
  version,
}: Pick<Shared, 'branch' | 'info' | 'version'>) {
  const [range, set] = useState({
    from: info.today.slice(0, 8) + '01',
    to: info.today,
  });
  const { data, state } = useGym<Report>(branch, 'report', range, version);
  const metrics = data
    ? [
        ['Visits', data.visits],
        ['Unique visitors', data.visitors],
        ['Classes', data.sessions],
        ['Attended', data.attended],
        ['No shows', data.missed],
        ['Terms activated', data.plans.reduce((sum, p) => sum + p.terms, 0)],
        ['Renewals', data.plans.reduce((sum, p) => sum + p.renewals, 0)],
      ]
    : [];
  function download() {
    if (!data) return;
    const rows = [
      ['Branch', branch.name],
      ['From', range.from],
      ['To', range.to],
      ...metrics,
      [],
      ['Plan', 'Terms', 'Renewals', 'Currency', 'Paid'],
      ...data.plans.map((p) => [
        p.plan,
        p.terms,
        p.renewals,
        p.currency,
        (Number(p.paid) / 100).toFixed(2),
      ]),
    ];
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              (/^\s*[=+@-]/.test(String(v)) ? "'" : '') +
              String(v).replaceAll('"', '""') +
              '"',
          )
          .join(','),
      )
      .join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'gym-' + range.from + '-' + range.to + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section>
      <form
        className={row}
        onSubmit={(e) => {
          e.preventDefault();
          const { from, to } = values(e);
          set({ from, to });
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
      </form>
      {state}
      {data && (
        <>
          <div className={row}>
            <h3 className="mr-auto font-semibold">
              {range.from} – {range.to}
            </h3>
            <button className={btn} onClick={download}>
              <Download size={16} />
              Download CSV
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {metrics.map(([name, n]) => (
              <div key={name} className={box}>
                <dt className="text-sm">{name}</dt>
                <dd className="text-2xl font-semibold">{n}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-6 font-semibold">Membership sales</h3>
          <p className="mb-3 text-sm">
            By activation date, including prepaid renewals that start later.
          </p>
          {!data.plans.length && <p>No activations in this period.</p>}
          {data.plans.map((p) => (
            <div className={row} key={p.plan + p.currency}>
              <strong className="mr-auto">{p.plan}</strong>
              <span>
                {p.terms} terms · {p.renewals} renewals
              </span>
              <strong>{money(p.paid, p.currency || 'INR')}</strong>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

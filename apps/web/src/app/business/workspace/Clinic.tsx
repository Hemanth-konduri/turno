'use client';

import {
  Schedules,
  useDeskData as useClinic,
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
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarPlus, Download, RefreshCw, Stethoscope } from 'lucide-react';
import type { AvailableSlotDto } from '@turno/shared';
import type { DirectoryProps } from './Directory';
import { clinicRequest } from './clinic-actions';

type Props = {
  initialTool?: string;
  defaultBranch?: string;
  onBranch?: (id: string) => void;
} & Pick<DirectoryProps, 'branches' | 'providers' | 'services'> & {
    queue: (branchId: string, sessionId?: string) => void;
  };
type Branch = Props['branches'][number];
type Doctor = Props['providers'][number];
type Rights = {
  reception: boolean;
  patients: boolean;
  register: boolean;
  reports: boolean;
  owner: boolean;
  notes: boolean;
  schedule: boolean;
  own: string[];
};
type Visit = {
  id: string;
  patient: string;
  doctor: string;
  provider_id: string;
  starts_at: string;
  service: string;
  status: string;
  token_label?: string;
  queue_status?: string;
  queue_session_id?: string;
};
type Patient = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  date_of_birth: string;
  linked: boolean;
  total: number;
};
type Chart = {
  reason: string;
  intake: Record<string, unknown>;
  notes: {
    id: string;
    created_at: string;
    full_name: string;
    note: string;
    follow_up: string;
  }[];
};
type Summary = {
  doctors: {
    doctor: string;
    visits: number;
    completed: number;
    missed: number;
    cancelled: number;
    currency: string;
    paid: string;
  }[];
  queue: { walkins: number; served: number; wait: number | null };
};
export default function Clinic(props: Props) {
  const [id, select] = useState(
    props.defaultBranch ??
      props.branches.find((b) => b.status === 'active')?.id,
  );
  const branch = props.branches.find((b) => b.id === id) ?? props.branches[0];
  const { data, state } = useClinic<Rights>(branch?.id, branch ? 'access' : '');
  if (!branch) return <p>Create a branch to use the clinic dashboard.</p>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Stethoscope size={21} />
            Clinic
          </h2>
          <p className="mt-1 text-xs text-[#61665e]">
            Local times · {branch.timezone}
          </p>
        </div>
        <label className="max-w-full">
          <span className="sr-only">Clinic branch</span>
          <select
            className={field}
            value={branch.id}
            onChange={(e) => {
              select(e.target.value);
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
      {state}
      {data && (
        <Panel key={branch.id} {...props} rights={data} branch={branch} />
      )}
    </>
  );
}

function Panel({
  branch,
  rights,
  providers,
  services,
  queue,
  initialTool,
}: Props & { branch: Branch; rights: Rights }) {
  const router = useRouter();
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: branch.timezone,
  }).format(new Date());
  const [choice, change] = useState(initialTool || 'Consultations');
  const [date, setDate] = useState(today);
  const [patient, pick] = useState<Patient>();
  const [version, refresh] = useState(0);
  const [busy, lock] = useState(false);
  const [message, report] = useState('');
  const [error, fail] = useState('');
  const doctors = providers.filter(
    (p) => p.provider_type === 'doctor' && p.branch_ids.includes(branch.id),
  );
  const tabs = [
    'Consultations',
    ...(rights.reception ? ['Reception'] : []),
    ...(rights.patients ? ['Patients'] : []),
    ...(rights.schedule || rights.own.length ? ['Doctor schedules'] : []),
    ...(rights.reports ? ['Reports'] : []),
  ];
  const tab =
    tabs.find(
      (t) => t === choice || t.toLowerCase().replaceAll(' ', '-') === choice,
    ) || tabs[0];
  function switchTo(label: string) {
    change(label);
    report('');
    fail('');
    pick(undefined);
  }
  const save: Save = async (action, fields, text, done) => {
    if (busy) return;
    lock(true);
    report('');
    fail('');
    try {
      const result = await clinicRequest(branch.id, action, fields);
      if (result.error) {
        fail(result.error);
        return;
      }
      report(text);
      refresh((n) => n + 1);
      done?.();
      router.refresh();
    } catch {
      fail('Could not confirm the change. Refresh before retrying.');
    } finally {
      lock(false);
    }
  };
  const shared = { branch, rights, version, save, doctors };
  return (
    <>
      <nav
        aria-label="Clinic sections"
        className="my-5 flex flex-wrap gap-1 border-b pb-3"
      >
        {tabs.map((t) => (
          <button
            key={t}
            disabled={busy}
            aria-pressed={tab === t}
            className={
              'min-h-11 rounded-xl px-3 text-sm font-medium ' +
              (tab === t ? 'bg-[#d7ff76] text-[#161814]' : 'hover:bg-black/5')
            }
            onClick={() => switchTo(t)}
          >
            {t}
          </button>
        ))}
        <button
          className={btn + ' ml-auto'}
          disabled={busy}
          aria-label="Refresh clinic"
          onClick={() => {
            refresh((n) => n + 1);
            fail('');
            report('');
          }}
        >
          <RefreshCw size={16} />
        </button>
      </nav>
      {message && (
        <p role="status" className="mb-4 rounded-xl bg-[#effad8] p-3 text-sm">
          {message}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="min-w-0">
        {tab === 'Consultations' && (
          <Visits
            {...shared}
            date={date}
            setDate={setDate}
            queue={queue}
            book={() => {
              switchTo('Reception');
              if (date < today) setDate(today);
            }}
          />
        )}
        {tab === 'Reception' && (
          <Reception
            {...shared}
            today={today}
            date={date}
            services={services}
            patient={patient}
            queue={queue}
            booked={(day) => {
              setDate(day);
              change('Consultations');
              pick(undefined);
            }}
          />
        )}
        {tab === 'Patients' && (
          <Patients
            {...shared}
            book={(p) => {
              switchTo('Reception');
              pick(p);
              setDate(today);
            }}
          />
        )}
        {tab === 'Doctor schedules' && <Schedules {...shared} />}
        {tab === 'Reports' && (
          <Reports branch={branch} today={today} version={version} />
        )}
      </fieldset>
    </>
  );
}

type Shared = {
  branch: Branch;
  rights: Rights;
  version: number;
  save: Save;
  doctors: Doctor[];
};
function Visits({
  branch,
  rights,
  version,
  save,
  doctors,
  date,
  setDate,
  queue,
  book,
}: Shared & {
  date: string;
  setDate: (v: string) => void;
  queue: (branchId: string, sessionId?: string) => void;
  book: () => void;
}) {
  const [doctor, choose] = useState('');
  const [query, search] = useState('');
  const [selected, open] = useState('');
  const { data, state } = useClinic<Visit[]>(
    branch.id,
    date ? 'visits' : '',
    { date },
    version,
  );
  const filtered = data?.filter(
    (v) =>
      (!doctor || doctor === v.provider_id) &&
      [v.patient, v.service, v.status.replaceAll('_', ' ')]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function move(v: Visit, status: string, label: string, confirm = false) {
    return (
      <button
        className={btn}
        onClick={() => {
          if (confirm && !window.confirm(label + ' for ' + v.patient + '?'))
            return;
          void save(
            'transition',
            { visit: v.id, status, expected: v.status },
            v.patient + ' · ' + status.replaceAll('_', ' '),
          );
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <label>
          <input
            aria-label="Visit date"
            className={field}
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              open('');
            }}
          />
        </label>
        <label className="max-w-full">
          <select
            aria-label="Filter by doctor"
            className={field}
            value={doctor}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.display_name}
              </option>
            ))}
          </select>
        </label>
        <label className="mr-auto min-w-0">
          <input
            type="search"
            className={field}
            placeholder="Patient, service or status"
            aria-label="Search visits"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {rights.reception && (
          <button className={main} onClick={book}>
            <CalendarPlus size={16} />
            Book visit
          </button>
        )}
      </div>
      {state}
      {data && (
        <div className="bw-totals my-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {['scheduled', 'checked_in', 'in_progress', 'completed'].map(
            (status) => (
              <div className="rounded-2xl bg-[#f6f7f5] p-4" key={status}>
                <strong className="block text-2xl">
                  {filtered?.filter((v) => v.status === status).length}
                </strong>
                <span className="text-sm capitalize">
                  {status.replaceAll('_', ' ')}
                </span>
              </div>
            ),
          )}
        </div>
      )}
      {filtered?.length === 0 && (
        <p className="py-6 text-sm">No matching visits on this date.</p>
      )}
      {filtered?.map((v) => (
        <article key={v.id}>
          <div className={row}>
            <time className="font-semibold tabular-nums">
              {new Date(v.starts_at).toLocaleTimeString('en-IN', {
                timeZone: branch.timezone,
                hour: '2-digit',
                minute: '2-digit',
              })}
            </time>
            <div className="flex-1 basis-44">
              <strong>{v.patient}</strong>
              <p className="text-xs text-[#61665e]">
                {v.doctor} · {v.service}
              </p>
            </div>
            <span className="rounded-full bg-[#d7ff76] px-3 py-1 text-xs capitalize">
              {v.status.replaceAll('_', ' ')}
            </span>
            {v.token_label ? (
              <button
                className={btn}
                onClick={() => queue(branch.id, v.queue_session_id)}
              >
                {v.token_label} · {v.queue_status} →
              </button>
            ) : (
              <>
                {v.status === 'scheduled' &&
                  rights.reception &&
                  move(v, 'checked_in', 'Check in')}
                {v.status === 'checked_in' &&
                  move(v, 'in_progress', 'Start consultation')}
                {v.status === 'in_progress' &&
                  move(v, 'completed', 'Complete', true)}
                {rights.reception &&
                  ['scheduled', 'checked_in'].includes(v.status) && (
                    <>
                      {move(v, 'no_show', 'No-show', true)}
                      {move(v, 'cancelled', 'Cancel visit', true)}
                    </>
                  )}
              </>
            )}
            {rights.notes &&
              (rights.owner || rights.own.includes(v.provider_id)) && (
                <button
                  className={main}
                  onClick={() => open(selected === v.id ? '' : v.id)}
                >
                  {selected === v.id ? 'Close notes' : 'Consultation notes'}
                </button>
              )}
          </div>
          {selected === v.id && (
            <Notes visit={v} branch={branch} version={version} save={save} />
          )}
        </article>
      ))}
    </>
  );
}

function Notes({
  visit,
  branch,
  version,
  save,
}: Pick<Shared, 'branch' | 'version' | 'save'> & { visit: Visit }) {
  const { data, state } = useClinic<Chart>(
    branch.id,
    'notes',
    { visit: visit.id },
    version,
  );
  return (
    <div className={box + ' mb-4 space-y-3 text-sm'}>
      {state}
      {data && (
        <>
          <p>
            <strong>Reason for visit</strong> {data.reason || 'Not provided'}
          </p>
          {Object.entries(data.intake ?? {}).map(([key, value]) => (
            <p key={key}>
              {key} ·{' '}
              {typeof value === 'object'
                ? JSON.stringify(value)
                : String(value)}
            </p>
          ))}
          {data.notes.map((n) => (
            <div key={n.id} className="rounded-xl bg-white p-3">
              <p className="text-xs text-[#61665e]">
                {n.full_name} · {display(n.created_at, branch.timezone)}
              </p>
              <p className="my-2 whitespace-pre-wrap break-words">{n.note}</p>
              {n.follow_up && <strong>Follow-up · {n.follow_up}</strong>}
            </div>
          ))}
          {['in_progress', 'completed'].includes(visit.status) ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void save(
                  'addNote',
                  { ...values(e), visit: visit.id },
                  'Consultation note added.',
                );
              }}
            >
              <label className="block">
                New consultation note
                <textarea
                  className={field + ' mt-1 py-2'}
                  rows={4}
                  name="note"
                  maxLength={4000}
                  required
                />
              </label>
              <label className="block">
                Follow-up date (optional)
                <input className={field} name="followUp" type="date" />
              </label>
              <p className="text-xs">
                Saved notes are permanent. A follow-up date does not book an
                appointment.
              </p>
              <button className={main}>Add note</button>
            </form>
          ) : (
            <p>Start the consultation to add notes.</p>
          )}
        </>
      )}
    </div>
  );
}

function Reception({
  branch,
  doctors,
  services,
  today,
  date,
  patient,
  queue,
  booked,
  save,
  version,
}: Shared & {
  services: Props['services'];
  today: string;
  date: string;
  patient?: Patient;
  queue: (branchId: string, sessionId?: string) => void;
  booked: (date: string) => void;
}) {
  const eligible = doctors.filter(
    (d) => d.is_bookable && d.status === 'active',
  );
  const [day, pick] = useState(date || today);
  const [doctor, choose] = useState(eligible[0]?.id || '');
  const profile = eligible.find((d) => d.id === doctor);
  const options = services.filter(
    (s) =>
      s.is_active &&
      s.allow_pay_at_location &&
      !s.requires_online_payment &&
      (!s.branch_ids.length || s.branch_ids.includes(branch.id)) &&
      (!profile?.service_ids.length || profile.service_ids.includes(s.id)),
  );
  const [chosen, select] = useState('');
  const service = options.find((s) => s.id === chosen) ?? options[0];
  const [attempt, retry] = useState(0);
  const { data, state } = useClinic<{
    slots: AvailableSlotDto[];
    totalPriceMinor: number;
    combinedDurationMinutes: number;
  }>(
    branch.id,
    profile && service && day ? 'slots' : '',
    { doctor, service: service?.id || '', date: day },
    version + attempt,
  );
  const slots = data?.slots.filter((s) => s.available);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = values(e);
    if (!service || !slots?.some((s) => s.startsAt === input.start)) return;
    void save(
      'book',
      { ...input, doctor, service: service.id, phone: phone(input.phone) },
      'Appointment booked for ' + input.name + '.',
      () => booked(day),
    ).then(() => retry((v) => v + 1));
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Book a visit</h3>
        <button className={btn} onClick={() => queue(branch.id)}>
          Walk-in registration & queue →
        </button>
      </div>
      {!eligible.length ? (
        <p>
          Add an active, bookable doctor under Team and assign them to this
          branch.
        </p>
      ) : (
        <form className="grid gap-5 lg:grid-cols-2" onSubmit={submit}>
          <div className={box + ' space-y-4 text-sm'}>
            <h4 className="font-semibold">Patient details</h4>
            <label className="block">
              Full name
              <input
                className={field}
                name="name"
                maxLength={120}
                defaultValue={patient?.full_name}
                readOnly={!!patient}
                required
              />
            </label>
            <label className="block">
              Phone (default +91)
              <input
                className={field}
                type="tel"
                name="phone"
                defaultValue={patient?.phone || ''}
                readOnly={!!patient?.phone}
                maxLength={24}
                required
              />
            </label>
            <label className="block">
              Booking source
              <select name="source" className={field}>
                <option value="reception">Front desk</option>
                <option value="phone">Phone</option>
              </select>
            </label>
            <label className="block">
              Visit reason (optional)
              <textarea
                className={field + ' py-2'}
                name="reason"
                maxLength={1000}
              />
            </label>
            <p className="text-xs">
              For an existing patient, use Patients → Book visit to fill in
              their details.
            </p>
          </div>
          <div className="min-w-0 space-y-4 text-sm">
            <label className="block">
              Doctor
              <select
                className={field}
                value={doctor}
                onChange={(e) => {
                  choose(e.target.value);
                  select('');
                }}
              >
                {eligible.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.display_name} · {d.specialization || 'General'}
                  </option>
                ))}
              </select>
            </label>
            {!service ? (
              <p>
                No services with payment at the clinic are available for this
                doctor.
              </p>
            ) : (
              <>
                <label className="block">
                  Service
                  <select
                    className={field}
                    value={service.id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {options.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  Date
                  <input
                    className={field}
                    type="date"
                    min={today}
                    value={day}
                    onChange={(e) => pick(e.target.value)}
                    required
                  />
                </label>
                {state}
                {data && (
                  <>
                    <p>
                      {data.combinedDurationMinutes} min ·{' '}
                      {new Intl.NumberFormat('en-IN', {
                        style: 'currency',
                        currency: service.currency,
                      }).format(data.totalPriceMinor / 100)}{' '}
                      payable at clinic
                    </p>
                    <fieldset>
                      <legend className="mb-2 font-semibold">
                        Available times
                      </legend>
                      {!slots?.length ? (
                        <p>
                          No available slots. Try another date or check doctor
                          schedules.
                        </p>
                      ) : (
                        <div
                          className="flex max-h-56 flex-wrap gap-2 overflow-y-auto"
                          data-lenis-prevent=""
                        >
                          {slots.map((s) => (
                            <label className="cursor-pointer" key={s.startsAt}>
                              <input
                                type="radio"
                                name="start"
                                className="peer sr-only"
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
                <button className={main} disabled={!slots?.length}>
                  Confirm booking
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </>
  );
}

function Patients({
  branch,
  rights,
  version,
  save,
  book,
}: Shared & { book: (patient: Patient) => void }) {
  const [search, find] = useState('');
  const [page, go] = useState(0);
  const [patient, select] = useState<Patient>();
  const [editing, edit] = useState(false);
  const { data, state } = useClinic<Patient[]>(
    branch.id,
    'patients',
    { search, page: String(page) },
    version,
  );
  const history = useClinic<Visit[]>(
    branch.id,
    patient ? 'patient' : '',
    { patient: patient?.id || '' },
    version,
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = values(e);
    void save(
      'savePatient',
      {
        ...input,
        phone: patient?.linked ? input.phone : phone(input.phone),
        patient: patient?.id || '',
      },
      'Patient record saved.',
      () => {
        edit(false);
        select(undefined);
        go(0);
        find(input.name);
      },
    );
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <form
          className="mr-auto flex min-w-0 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            find(values(e).search);
            go(0);
            edit(false);
            select(undefined);
          }}
        >
          <input
            className={field}
            name="search"
            key={search}
            defaultValue={search}
            aria-label="Search patients"
            placeholder="Name, phone or email"
          />
          <button className={btn}>Search</button>
        </form>
        {rights.register && (
          <button
            className={main}
            onClick={() => {
              select(undefined);
              edit(true);
            }}
          >
            Register patient
          </button>
        )}
      </div>
      {editing ? (
        <form
          key={patient?.id || 'new'}
          onSubmit={submit}
          className={grid + ' ' + box + ' mb-5'}
        >
          <label>
            Full name
            <input
              className={field}
              name="name"
              defaultValue={patient?.full_name}
              required
              maxLength={120}
            />
          </label>
          <label>
            Phone (default +91)
            <input
              className={field}
              type="tel"
              name="phone"
              readOnly={patient?.linked}
              required={!patient?.linked}
              defaultValue={patient?.phone || ''}
            />
          </label>
          <label>
            Email
            <input
              type="email"
              className={field}
              name="email"
              defaultValue={patient?.email || ''}
            />
          </label>
          <label>
            Date of birth
            <input
              type="date"
              className={field}
              name="dob"
              defaultValue={patient?.date_of_birth || ''}
            />
          </label>
          <div className="flex gap-2">
            <button className={main}>Save patient</button>
            <button type="button" className={btn} onClick={() => edit(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        patient && (
          <div className={box + ' mb-5 text-sm'}>
            <div className="flex flex-wrap items-center gap-2">
              <strong className="mr-auto">
                {patient.full_name} · {patient.phone}
              </strong>
              {rights.reception && (
                <button className={btn} onClick={() => edit(true)}>
                  Edit details
                </button>
              )}
              <button className={btn} onClick={() => select(undefined)}>
                Close
              </button>
            </div>
            <p>
              {patient.email}{' '}
              {patient.date_of_birth && ' · Born ' + patient.date_of_birth}
            </p>
            <h4 className="my-3 font-semibold">Visits at {branch.name}</h4>
            {history.state}
            {history.data?.length === 0 && <p>No visits recorded here.</p>}
            {history.data?.map((v) => (
              <div key={v.id} className={row}>
                <time>{display(v.starts_at, branch.timezone)}</time>
                <span className="flex-1">
                  {v.patient} · {v.service} · {v.doctor || 'General'}
                </span>
                <span className="capitalize">
                  {v.status.replaceAll('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )
      )}
      {state}
      {data?.length === 0 && <p>No matching patients.</p>}
      {data?.map((p) => (
        <div key={p.id} className={row}>
          <div className="min-w-0 flex-1 basis-40 break-words">
            <strong>{p.full_name}</strong>
            <p>
              {p.phone} {p.email}
            </p>
          </div>
          <button
            className={btn}
            onClick={() => {
              select(p);
              edit(false);
            }}
          >
            View history
          </button>
          {rights.reception && p.phone && (
            <button className={main} onClick={() => book(p)}>
              Book visit
            </button>
          )}
        </div>
      ))}
      {data && (
        <div className="mt-3 flex items-center justify-between text-sm">
          <button className={btn} disabled={!page} onClick={() => go(page - 1)}>
            Previous
          </button>
          Page {page + 1} · {data[0]?.total || 0} patients
          <button
            className={btn}
            disabled={(page + 1) * 20 >= (data[0]?.total || 0)}
            onClick={() => go(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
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
  const { data, state } = useClinic<Summary>(
    branch.id,
    'report',
    range,
    version,
  );
  const columns = [
    'Doctor',
    'Bookings',
    'Completed',
    'No-shows',
    'Cancelled',
    'Paid booking value',
    'Currency',
  ];
  const rows =
    data?.doctors.map((d) => [
      d.doctor,
      d.visits,
      d.completed,
      d.missed,
      d.cancelled,
      (Number(d.paid) / 100).toFixed(2),
      d.currency,
    ]) ?? [];
  const stats = [
    ['Bookings', data?.doctors.reduce((n, d) => n + d.visits, 0) ?? 0],
    ['Walk-ins', data?.queue.walkins ?? 0],
    ['Walk-ins served', data?.queue.served ?? 0],
    [
      'Avg. queue wait',
      data?.queue.wait == null ? '—' : data.queue.wait + ' min',
    ],
  ];
  function download() {
    const lines = [
      ['Branch', branch.name],
      ['From', range.from],
      ['To', range.to],
      ...stats,
      [],
      columns,
      ...rows,
    ];
    const csv = lines
      .map((line) =>
        line
          .map((value) => {
            const text = String(value);
            return (
              '"' +
              (/^\s*[=+@-]/.test(text) ? "'" : '') +
              text.replaceAll('"', '""') +
              '"'
            );
          })
          .join(','),
      )
      .join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'clinic-' + range.from + '-' + range.to + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <>
      <form
        className="flex flex-wrap items-end gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const input = values(e);
          set({ from: input.from, to: input.to });
        }}
      >
        <label>
          From
          <input
            name="from"
            className={field}
            type="date"
            defaultValue={range.from}
            required
          />
        </label>
        <label>
          Through
          <input
            name="to"
            className={field}
            type="date"
            defaultValue={range.to}
            required
          />
        </label>
        <button className={main}>Run report</button>
        <button
          type="button"
          className={btn + ' ml-auto'}
          disabled={!data}
          onClick={download}
        >
          <Download size={16} />
          Export CSV
        </button>
      </form>
      {state}
      {data && (
        <>
          <h3 className="mt-6 font-semibold">
            {branch.name} · {range.from} – {range.to}
          </h3>
          <div className="my-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, value]) => (
              <div className={box} key={label}>
                <strong className="block text-2xl">{value}</strong>
                <span className="text-sm">{label}</span>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <caption className="mb-3 text-left font-semibold">
                Appointments by doctor
              </caption>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="p-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    {r.map((value, j) => (
                      <td key={j} className="p-3">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <p className="py-5 text-sm">No appointments in this period.</p>
          )}
          <p className="mt-4 text-xs text-[#61665e]">
            Paid value sums appointment prices marked paid by visit date. Queue
            wait measures time from joining to starting service for all tokens
            served.
          </p>
        </>
      )}
    </>
  );
}

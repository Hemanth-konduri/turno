'use client';
import { useEffect, useState, type FormEvent } from 'react';
import type { DirectoryProps } from './Directory';
import { clinicRequest } from './clinic-actions';
import { gymRequest } from './gym-actions';
import { salonRequest } from './salon-actions';
type Shift = {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  walkin_reserved_slots: number;
  is_active: boolean;
  valid_from: string;
  valid_to: string;
};
type Schedule = {
  rules: Shift[];
  blocks: {
    id: string;
    kind: string;
    start: string;
    finish: string;
    reason: string;
  }[];
};
export type Fields = Record<string, string>;
export const btn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-3 text-sm font-medium hover:bg-[#edf1e8] disabled:opacity-50';
export const main =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#10110f] px-4 text-sm font-semibold text-white hover:bg-[#30332e] disabled:opacity-50';
export const field =
  'block min-h-11 min-w-0 w-full rounded-xl border border-black/15 bg-white px-3 text-sm text-[#161814]';
export const box = 'rounded-2xl border border-black/10 bg-[#f6f7f5] p-4 sm:p-5';
export const grid =
  'grid gap-4 sm:grid-cols-2 text-sm [&_input]:mt-1 [&_select]:mt-1';
export const row =
  'flex flex-wrap items-center gap-3 border-t border-black/10 py-4 text-sm';
const days = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
export const values = (e: FormEvent<HTMLFormElement>) =>
  Object.fromEntries(new FormData(e.currentTarget)) as Fields;
export const display = (iso: string, zone: string) =>
  new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: zone,
  });
export const phone = (raw: string) => {
  const digits = raw.replace(/[\s()-]/g, '');
  return /^[6-9]\d{9}$/.test(digits) ? '+91' + digits : digits;
};

export function useDeskData<T>(
  branch: string,
  action: string,
  params: Fields = {},
  version = 0,
  salon: boolean | 'gym' = false,
) {
  const [attempt, retry] = useState(0);
  const key = JSON.stringify({
    branch,
    action,
    params,
    version,
    salon,
    attempt,
  });
  const [result, set] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!action) {
      set(undefined);
      return;
    }
    let ignore = false;
    const request =
      salon === 'gym' ? gymRequest : salon ? salonRequest : clinicRequest;
    request(branch, action, JSON.parse(key).params)
      .then((r) => {
        if (!ignore) set({ key, data: r.data, error: r.error });
      })
      .catch(() => {
        if (!ignore)
          set({ key, error: 'Workspace unavailable. Refresh to retry.' });
      });
    return () => {
      ignore = true;
    };
  }, [branch, action, key, salon]);
  const data = result?.key === key ? result.data : undefined;
  const state =
    !action || data ? null : result?.key === key && result.error ? (
      <p className="my-4 text-sm text-red-800" role="alert">
        {result.error}{' '}
        <button
          className={btn}
          type="button"
          onClick={() => retry((i) => i + 1)}
        >
          Retry
        </button>
      </p>
    ) : (
      <p role="status" className="bw-loading py-4 text-sm">
        Loading…
      </p>
    );
  return { data, state };
}

export type Save = (
  action: string,
  data: Fields,
  message: string,
  done?: () => void,
) => Promise<void>;
export function Schedules({
  branch,
  rights,
  version,
  save,
  doctors,
  salon = false,
}: {
  branch: DirectoryProps['branches'][number];
  rights: { schedule: boolean; own: string[] };
  doctors: DirectoryProps['providers'];
  version: number;
  save: Save;
  salon?: boolean | 'gym';
}) {
  const allowed = doctors.filter(
    (d) => rights.schedule || rights.own.includes(d.id),
  );
  const [doctor, choose] = useState(allowed[0]?.id || '');
  const [shift, edit] = useState<Shift>();
  const { data, state } = useDeskData<Schedule>(
    branch.id,
    doctor ? 'schedule' : '',
    { doctor },
    version,
    salon,
  );
  if (!allowed.length)
    return (
      <p>
        Assign a {salon === 'gym' ? 'trainer' : salon ? 'stylist' : 'doctor'} to
        this branch in Team to manage schedules.
      </p>
    );
  function remove(item: string, type: 'removeRule' | 'removeBlock') {
    const last = type === 'removeRule' && data?.rules.length === 1;
    if (
      window.confirm(
        last
          ? 'Removing the final shift restores branch opening hours. Continue?'
          : 'Remove this schedule entry?',
      )
    )
      void save(type, { doctor, item }, 'Schedule updated.', () =>
        edit(undefined),
      );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="max-w-full">
          <select
            className={field}
            aria-label={
              salon === 'gym'
                ? 'Trainer schedule'
                : salon
                  ? 'Stylist schedule'
                  : 'Doctor schedule'
            }
            value={doctor}
            onChange={(e) => {
              choose(e.target.value);
              edit(undefined);
            }}
          >
            {allowed.map((d) => (
              <option key={d.id} value={d.id}>
                {d.display_name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm">
          Shifts apply weekly within branch hours. Existing bookings stay on the
          calendar.
        </p>
      </div>
      {state}
      {data && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-3 font-semibold">Weekly shifts</h3>
            {!data.rules.length && (
              <p className="mb-3 text-sm">
                Using branch hours. Adding a shift replaces this default for the
                entire week.
              </p>
            )}
            {data.rules.map((r) => (
              <div key={r.id} className={row}>
                <div className="flex-1 basis-40">
                  <strong>
                    {days[r.day_of_week - 1]} · {r.start_time.slice(0, 5)}–
                    {r.end_time.slice(0, 5)}
                  </strong>
                  <p className="text-xs">
                    {r.slot_minutes} min intervals · {r.walkin_reserved_slots}{' '}
                    reserved for walk-ins
                  </p>
                  <p className="text-xs">
                    {r.is_active ? 'From ' + r.valid_from : 'Inactive'}{' '}
                    {r.valid_to && 'until ' + r.valid_to}
                  </p>
                </div>
                <button className={btn} onClick={() => edit(r)}>
                  Edit
                </button>
                <button
                  className={btn}
                  onClick={() => remove(r.id, 'removeRule')}
                >
                  Remove
                </button>
              </div>
            ))}
            <h3 className="my-4 font-semibold">Leave and breaks</h3>
            {!data.blocks.length && (
              <p className="text-sm">No upcoming breaks or leave.</p>
            )}
            {data.blocks.map((b) => (
              <div key={b.id} className={row}>
                <div className="flex-1">
                  <strong className="capitalize">{b.kind}</strong>
                  <p>
                    {display(b.start, branch.timezone)} –{' '}
                    {display(b.finish, branch.timezone)}
                  </p>
                  <p>{b.reason}</p>
                </div>
                <button
                  className={btn}
                  onClick={() => remove(b.id, 'removeBlock')}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="min-w-0 space-y-4">
            <form
              className={box + ' ' + grid}
              key={shift?.id || 'new'}
              onSubmit={(e) => {
                e.preventDefault();
                void save(
                  'rule',
                  { ...values(e), doctor, item: shift?.id || '' },
                  'Weekly shift saved.',
                  () => edit(undefined),
                );
              }}
            >
              <h3 className="col-span-full font-semibold">
                {shift ? 'Edit shift' : 'Add weekly shift'}
              </h3>
              <label>
                Weekday
                <select
                  name="weekday"
                  className={field}
                  defaultValue={shift?.day_of_week}
                >
                  {days.map((d, i) => (
                    <option key={d} value={i + 1}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Slot interval (min)
                <input
                  className={field}
                  type="number"
                  name="minutes"
                  min={1}
                  max={1440}
                  defaultValue={shift?.slot_minutes ?? 30}
                  required
                />
              </label>
              <label>
                Starts
                <input
                  type="time"
                  className={field}
                  name="start"
                  defaultValue={shift?.start_time.slice(0, 5) || '09:00'}
                  required
                />
              </label>
              <label>
                Ends
                <input
                  type="time"
                  className={field}
                  name="end"
                  defaultValue={shift?.end_time.slice(0, 5) || '13:00'}
                  required
                />
              </label>
              <label>
                Walk-in slots
                <input
                  type="number"
                  className={field}
                  name="reserve"
                  min={0}
                  max={1440}
                  defaultValue={shift?.walkin_reserved_slots ?? 0}
                  required
                />
              </label>
              <div className="col-span-full flex gap-2">
                <button className={main}>Save shift</button>
                {shift && (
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
            <form
              className={box + ' space-y-3 text-sm'}
              onSubmit={(e) => {
                e.preventDefault();
                void save(
                  'block',
                  { ...values(e), doctor },
                  'Unavailable time saved.',
                );
              }}
            >
              <h3 className="font-semibold">Block time</h3>
              <label className="block">
                Type
                <select name="kind" className={field}>
                  <option value="leave">Leave</option>
                  <option value="break">Break</option>
                  <option value="blocked">Other</option>
                </select>
              </label>
              <label className="block">
                Starts
                <input
                  className={field}
                  type="datetime-local"
                  name="start"
                  required
                />
              </label>
              <label className="block">
                Ends
                <input
                  className={field}
                  type="datetime-local"
                  name="end"
                  required
                />
              </label>
              <label className="block">
                Reason (optional)
                <input className={field} name="reason" maxLength={250} />
              </label>
              <button className={main}>Block time</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

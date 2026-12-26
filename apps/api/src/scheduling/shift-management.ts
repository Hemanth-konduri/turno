import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
function invalid(message: string): never {
  throw new BadRequestException(message);
}
export function scheduleDate(value: string) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    !new Date(value).toISOString().startsWith(value)
  )
    invalid('Choose a valid date.');
  return value;
}

export async function manageShifts(
  c: PoolClient,
  business: string,
  branch: string,
  provider: string,
  uid: string,
  zone: string,
  input: Record<string, string>,
  audit: (kind: string, id: string) => Promise<void>,
) {
  const action = input.action;
  const str = (key: string, max = 120, optional = false) => {
    const value = input?.[key] ?? '';
    if (
      typeof value !== 'string' ||
      value.length > max ||
      (!optional && !value.trim())
    )
      invalid('Check ' + key + '.');
    return value.trim();
  };
  const id = (key: string) =>
    uuid.test(str(key)) ? str(key) : invalid('Invalid ' + key + '.');
  const args = [business, branch, provider];
  if (action === 'schedule') {
    const rules = (
      await c.query(
        `SELECT id,day_of_week,start_time::text,end_time::text,slot_minutes,walkin_reserved_slots,
          is_active,valid_from::text,valid_to::text FROM availability_rules WHERE business_id=$1 AND branch_id=$2 AND provider_id=$3
          ORDER BY day_of_week,start_time`,
        args,
      )
    ).rows;
    const blocks = (
      await c.query(
        `SELECT id,kind,lower(period) AS start,upper(period) AS finish,reason FROM availability_exceptions
          WHERE business_id=$1 AND branch_id=$2 AND provider_id=$3 AND upper(period)>now() ORDER BY lower(period)`,
        args,
      )
    ).rows;
    return { rules, blocks };
  }
  if (action === 'removeRule' || action === 'removeBlock') {
    const table =
      action === 'removeRule'
        ? 'availability_rules'
        : 'availability_exceptions';
    if (
      !(
        await c.query(
          `DELETE FROM ${table} WHERE business_id=$1 AND branch_id=$2 AND provider_id=$3 AND id=$4`,
          [...args, id('item')],
        )
      ).rowCount
    )
      throw new ConflictException('Schedule already changed.');
  } else if (action === 'block') {
    const kind = str('kind');
    const start = str('start'),
      end = str('end');
    if (
      !['break', 'leave', 'blocked'].includes(kind) ||
      ![start, end].every(
        (v) =>
          /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) &&
          scheduleDate(v.slice(0, 10)) &&
          clock.test(v.slice(11)),
      ) ||
      start >= end
    )
      invalid('Check the start and end times.');
    const range =
      "tstzrange($4::timestamp AT TIME ZONE $6,$5::timestamp AT TIME ZONE $6,'[)')";
    const times = [...args, start, end, zone];
    if (
      (
        await c.query(
          `SELECT 1 FROM appointments WHERE business_id=$1 AND branch_id=$2 AND provider_id=$3
          AND status IN ('held','scheduled','checked_in','in_progress') AND block_range && ${range} LIMIT 1`,
          times,
        )
      ).rowCount
    )
      throw new ConflictException(
        'Resolve appointments in this time range first.',
      );
    await c.query(
      `INSERT INTO availability_exceptions(business_id,branch_id,provider_id,period,kind,reason,created_by)
          VALUES($1,$2,$3,${range},$7,$8,$9)`,
      [...times, kind, str('reason', 250, true), uid],
    );
  } else if (action === 'rule') {
    const start = str('start'),
      end = str('end'),
      day = Number(str('weekday')),
      minutes = Number(str('minutes')),
      reserve = Number(str('reserve'));
    if (
      !clock.test(start) ||
      !clock.test(end) ||
      start >= end ||
      !Number.isInteger(day) ||
      day < 1 ||
      day > 7 ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 1440 ||
      !Number.isInteger(reserve) ||
      reserve < 0 ||
      reserve > 1440
    )
      invalid('Check the shift, slot duration and reserved slots.');
    const item = str('item', 36, true) ? id('item') : null;
    const values = [...args, day, start, end, item];
    if (
      (
        await c.query(
          `SELECT 1 FROM availability_rules WHERE business_id=$1 AND branch_id=$2 AND provider_id=$3
          AND day_of_week=$4 AND start_time<$6 AND end_time>$5 AND id IS DISTINCT FROM $7::uuid
          AND is_active AND (valid_to IS NULL OR valid_to>=current_date)`,
          values,
        )
      ).rowCount
    )
      throw new ConflictException('This shift overlaps an existing shift.');
    if (item) {
      if (
        !(
          await c.query(
            `UPDATE availability_rules SET day_of_week=$4,start_time=$5,end_time=$6,slot_minutes=$8,
            walkin_reserved_slots=$9,updated_at=now() WHERE business_id=$1 AND branch_id=$2 AND provider_id=$3 AND id=$7`,
            [...values, minutes, reserve],
          )
        ).rowCount
      )
        throw new ConflictException('Shift no longer exists.');
    } else {
      await c.query(
        `INSERT INTO availability_rules(business_id,branch_id,provider_id,day_of_week,start_time,end_time,slot_minutes,walkin_reserved_slots,valid_from)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,(now() AT TIME ZONE $9)::date)`,
        [...args, day, start, end, minutes, reserve, zone],
      );
    }
  } else invalid('Unknown schedule action.');
  await audit('provider', provider);
  return { saved: true };
}

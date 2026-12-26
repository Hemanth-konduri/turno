import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { PlanLimitsService } from '../rbac/plan-limits.service';

export const days = ['mon','tue','wed','thu','fri','sat','sun'];
export type Hours = Record<string, [string,string][]>;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
function invalid(message: string): never { throw new BadRequestException(message); }

export function validateHours(value: unknown): Hours {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Invalid hours.');
  const result: Hours = {};
  for (const [day, ranges] of Object.entries(value)) {
    if (!days.includes(day) || !Array.isArray(ranges)) invalid('Invalid weekday.');
    let last = '';
    result[day] = [];
    for (const pair of ranges) {
      if (!Array.isArray(pair) || pair.length !== 2 ||
          !pair.every(t => typeof t === 'string' && time.test(t)) ||
          pair[0] >= pair[1] || pair[0] < last) invalid('Enter non-overlapping hours in chronological order for ' + day + '.');
      result[day].push([pair[0],pair[1]]);
      last = pair[1];
    }
  }
  return result;
}

export async function saveRecord(c: PoolClient, b: string, data: Record<string, unknown>, limits: PlanLimitsService) {
  const str = (key: string, optional = false) => {
    const v = data[key];
    if (typeof v !== 'string' || (!optional && !v.trim()) || v.length > 300) invalid('Check ' + key + '.');
    return v.trim();
  };
  const choice = (key: string, choices: string[]) => {
    const v = str(key);
    return choices.includes(v) ? v : invalid('Invalid ' + key + '.');
  };
  const ids = (key: string) => {
    const v = data[key];
    if (!Array.isArray(v) || v.some(i => typeof i !== 'string' || !uuid.test(i))) invalid('Invalid assignment.');
    return [...new Set<string>(v)];
  };
  const flag = (key: string) => typeof data[key] === 'boolean' ? data[key] : invalid('Invalid ' + key);
  const kind = str('record');
  const id = str('id', true);
  if (id && !uuid.test(id)) invalid('Invalid record.');
  const found = (rows: {id:string}[]) => {
    if (!rows[0]) throw new NotFoundException('Record no longer available.');
    return rows[0].id;
  };
  if (kind === 'invitation') {
    return found((await c.query(`UPDATE staff_invitations SET revoked_at=now()
      WHERE business_id=$1 AND id=$2 AND accepted_at IS NULL RETURNING id`, [b,id])).rows);
  }
  if (kind === 'member') {
    const status = choice('status',['active','suspended','removed']);
    const role = choice('role',['manager','provider','receptionist']);
    const branch = str('branch',true) || null;
    if (branch && !uuid.test(branch)) invalid('Invalid branch.');
    found((await c.query(`UPDATE business_members m SET job_title=$3,status=$4,updated_at=now()
      FROM businesses biz WHERE m.business_id=$1 AND m.id=$2 AND biz.id=m.business_id
      AND m.user_id<>biz.owner_user_id AND m.status<>'invited'
      AND NOT EXISTS (SELECT 1 FROM member_roles mr JOIN roles r ON r.id=mr.role_id
        WHERE mr.member_id=m.id AND r.code='owner') RETURNING m.id`,[b,id,str('title',true),status])).rows);
    if (flag('replaceRole')) {
      const roleId = found((await c.query('SELECT id FROM roles WHERE business_id=$1 AND code=$2',[b,role])).rows);
      await c.query('DELETE FROM member_roles WHERE business_id=$1 AND member_id=$2',[b,id]);
      await c.query('INSERT INTO member_roles(business_id,member_id,role_id,branch_id) VALUES($1,$2,$3,$4)',[b,id,roleId,branch]);
    }
    if (status !== 'active') {
      await c.query(`UPDATE staff_invitations i SET revoked_at=now() FROM business_members m JOIN users u ON u.id=m.user_id
        WHERE m.business_id=$1 AND m.id=$2 AND i.business_id=$1 AND i.accepted_at IS NULL AND (i.email=u.email OR i.phone=u.phone)`,[b,id]);
      await c.query(`DELETE FROM portal_sessions WHERE scope='business' AND business_id=$1 AND user_id=(SELECT user_id FROM business_members WHERE id=$2 AND business_id=$1)`,[b,id]);
    }
    return id;
  }
  const name = str('name');
  if (kind === 'branch') {
    const status = choice('status',['active','inactive']);
    const slug = str('slug');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) invalid('Use lowercase words separated by hyphens.');
    const zone = str('timezone');
    if (!(await c.query('SELECT 1 FROM pg_timezone_names WHERE name=$1',[zone])).rowCount) invalid('Unknown time zone.');
    const old = id ? (await c.query('SELECT id,status FROM business_branches WHERE business_id=$1 AND id=$2',[b,id])).rows : [];
    if (id) found(old);
    const active = old[0]?.status === 'active';
    if (!active && status === 'active') await limits.assertWithinLimit(c,b,'branches');
    if (active && status === 'inactive' && !(await c.query("SELECT 1 FROM business_branches WHERE business_id=$1 AND id<>$2 AND status='active'",[b,id])).rowCount)
      throw new ConflictException('Keep at least one branch active.');
    if ((await c.query('SELECT 1 FROM business_branches WHERE business_id=$1 AND slug=$2 AND id IS DISTINCT FROM $3::uuid',[b,slug,id||null])).rowCount)
      throw new ConflictException('This branch slug is already in use.');
    const args = [b,name,slug,str('address'),str('city'),zone,str('phone',true),validateHours(data.hours),status];
    return found((await c.query(id ?
      `UPDATE business_branches SET name=$2,slug=$3,address_line1=$4,city=$5,timezone=$6,phone=$7,operating_hours=$8,status=$9,updated_at=now()
       WHERE business_id=$1 AND id=$10 RETURNING id` :
      `INSERT INTO business_branches(business_id,name,slug,address_line1,city,timezone,phone,operating_hours,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, id ? [...args,id] : args)).rows);
  }
  const branches = ids('branches');
  if (!branches.length) invalid('Select at least one branch.');
  const sync = async (table: 'provider_branches'|'provider_services'|'service_branches', key: string, values: string[]) => {
    const left = table === 'service_branches' ? 'service_id' : 'provider_id';
    const right = table === 'provider_services' ? 'service_id' : 'branch_id';
    await c.query(`DELETE FROM ${table} WHERE business_id=$1 AND ${left}=$2 AND NOT (${right}=ANY($3::uuid[]))`,[b,key,values]);
    await c.query(`INSERT INTO ${table}(business_id,${left},${right}) SELECT $1,$2,unnest($3::uuid[]) ON CONFLICT DO NOTHING`,[b,key,values]);
  };
  const fee = str('price',true);
  if (fee && !/^\d{1,10}(\.\d{1,2})?$/.test(fee)) invalid('Enter a non-negative price with up to two decimal places.');
  const minor = Math.round(Number(fee)*100);
  if (kind === 'service') {
    const minutes = Number(str('duration'));
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440 || !fee) invalid('Check price and duration.');
    const args = [b,name,choice('kind',['consultation','salon_service','pt_session','class','other']),minutes,minor,flag('active'),flag('atLocation')];
    const key = found((await c.query(id ?
      `UPDATE services SET name=$2,kind=$3,duration_minutes=$4,price_minor=$5,is_active=$6,allow_pay_at_location=$7,requires_online_payment=NOT $7,updated_at=now()
       WHERE business_id=$1 AND id=$8 RETURNING id` :
      `INSERT INTO services(business_id,name,kind,duration_minutes,price_minor,is_active,allow_pay_at_location,requires_online_payment)
       VALUES($1,$2,$3,$4,$5,$6,$7,NOT $7) RETURNING id`, id ? [...args,id] : args)).rows);
    await sync('service_branches',key,branches);
    return key;
  }
  if (kind !== 'provider') invalid('Unknown record.');
  const status = choice('status',['active','inactive','on_leave']);
  if (status !== 'inactive' && (!id || !(await c.query("SELECT 1 FROM provider_profiles WHERE business_id=$1 AND id=$2 AND status<>'inactive'",[b,id])).rowCount))
    await limits.assertWithinLimit(c,b,'providers');
  const member = str('member',true) || null;
  if (member && (!uuid.test(member) || !(await c.query('SELECT 1 FROM business_members WHERE business_id=$1 AND id=$2',[b,member])).rowCount)) invalid('Invalid staff account.');
  if (member && (await c.query('SELECT 1 FROM provider_profiles WHERE business_id=$1 AND member_id=$2 AND id IS DISTINCT FROM $3::uuid',[b,member,id||null])).rowCount)
    throw new ConflictException('This staff account already has a provider profile.');
  const args = [b,name,choice('type',['doctor','stylist','beautician','trainer','other']),str('specialization',true),fee ? minor : null,status,flag('bookable'),member];
  const key = found((await c.query(id ?
    `UPDATE provider_profiles SET display_name=$2,provider_type=$3,specialization=$4,consultation_fee_minor=$5,status=$6,is_bookable=$7,member_id=$8,updated_at=now()
     WHERE business_id=$1 AND id=$9 RETURNING id` :
    `INSERT INTO provider_profiles(business_id,display_name,provider_type,specialization,consultation_fee_minor,status,is_bookable,member_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, id ? [...args,id] : args)).rows);
  await sync('provider_branches',key,branches);
  await sync('provider_services',key,ids('services'));
  return key;
}

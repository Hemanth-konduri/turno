import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { JwtAuthGuard } from '../auth/auth.guard';
import { CurrentUser, type AuthenticatedPrincipal } from '../auth/auth.types';
import { requestScope } from '../auth/request-scope';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';
import { manageShifts, scheduleDate } from '../scheduling/shift-management';
import { GymService } from './gym.service';

type Input = Record<string, string>;
const invalid = (message: string): never => {
  throw new BadRequestException(message);
};
function allow(ok: boolean) {
  if (!ok)
    throw new ForbiddenException(
      'This action is unavailable for your role at this branch.',
    );
}
function id(value: string) {
  return typeof value === 'string' &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
    ? value
    : invalid('Invalid selection.');
}
function text(value: string, max = 120) {
  return typeof value === 'string' && value.trim() && value.length <= max
    ? value.trim()
    : invalid('Check required fields.');
}
function number(value: string, min = 0, max = 9999) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    invalid('Check the numeric fields.');
  return Number(value);
}
function localTime(value: string) {
  if (!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value))
    invalid('Enter a valid local date and time.');
  scheduleDate(value.slice(0, 10));
  return value;
}
export function gymRange(from: string, to: string) {
  const days =
    (Date.parse(scheduleDate(to)) - Date.parse(scheduleDate(from))) / 86400000;
  if (days < 0 || days > 365)
    invalid('Use an inclusive range of up to 366 days.');
  return [from, to];
}
export function planTerms(data: Input) {
  if (
    !['day', 'month', 'year'].includes(data.unit) ||
    !['single_branch', 'all_branches'].includes(data.scope)
  )
    invalid('Check the plan duration and access.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(data.price))
    invalid('Enter a valid price.');
  const days = number(data.days, 0, 366),
    times = number(data.times, 0, 100);
  if (Boolean(days) !== Boolean(times) || times > days)
    invalid('Set both freeze limits, or set both to zero.');
  return {
    price: Math.round(Number(data.price) * 100),
    days,
    times,
    count: number(
      data.count,
      1,
      data.unit === 'year' ? 20 : data.unit === 'month' ? 240 : 7300,
    ),
    grace: number(data.grace, 0, 365),
  };
}

@Controller()
@UseGuards(JwtAuthGuard)
export class GymDeskController {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly gym: GymService,
  ) {}
  @Post('businesses/:businessId/gym/desk')
  async handle(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') b: string,
    @Body() data: Input,
  ) {
    const scope = requestScope.getStore();
    allow(scope?.scope === 'business' && scope.businessId === b);
    const uid = user.userId,
      br = id(data?.branch),
      action = text(data.action);
    const ctx = await this.db.withUserTransaction(
      uid,
      async (c) =>
        (
          await c.query<{
            timezone: string;
            today: string;
            permissions: string[];
            own: string[];
            global_plan: boolean;
          }>(
            `
      SELECT br.timezone,(now() AT TIME ZONE br.timezone)::date::text AS today,
        array_agg(DISTINCT rp.permission_code) AS permissions,
        bool_or(mr.branch_id IS NULL AND rp.permission_code='service.manage') AS global_plan,
        ARRAY(SELECT p.id FROM provider_profiles p WHERE p.member_id=m.id AND p.provider_type='trainer') AS own
      FROM businesses b JOIN business_branches br ON br.business_id=b.id
      JOIN business_members m ON m.business_id=b.id AND m.status='active' AND m.user_id=$3
      JOIN member_roles mr ON mr.member_id=m.id AND (mr.branch_id IS NULL OR mr.branch_id=br.id)
      JOIN role_permissions rp ON rp.role_id=mr.role_id
      WHERE b.id=$1 AND br.id=$2 AND b.category_code='gym' AND b.status='approved' AND b.deleted_at IS NULL AND br.status='active'
      GROUP BY br.id,m.id`,
            [b, br, uid],
          )
        ).rows[0],
    );
    if (!ctx) throw new ForbiddenException('No gym access at this branch.');
    const has = (p: string) => ctx.permissions.includes(p);
    const rights = {
      members: has('membership.manage'),
      checkin: has('membership.checkin'),
      plans: ctx.global_plan,
      sales: has('membership.manage') && has('finance.read'),
      classes: has('class.manage'),
      reports: has('report.read'),
      schedule: has('schedule.manage'),
      own: ctx.own,
    };
    const zone = ctx.timezone,
      today = ctx.today;
    if (action === 'scan') {
      allow(rights.checkin);
      return this.gym.scanMembershipQr(uid, b, {
        branchId: br,
        facilityId: data.facility ? id(data.facility) : undefined,
        qrPayload: text(data.code, 512),
      });
    }
    if (action === 'pass') {
      allow(rights.members);
      return this.gym.getMembershipQrPass(uid, id(data.member), {
        business: b,
        branch: br,
      });
    }
    if (action === 'freeze') {
      allow(rights.members);
      return this.gym.requestFreeze(
        uid,
        id(data.member),
        {
          startsOn: scheduleDate(data.start),
          endsOn: scheduleDate(data.end),
          reason: data.reason?.slice(0, 250),
        },
        { business: b, branch: br },
      );
    }
    return this.db.withUserTransaction(uid, async (c) => {
      const audit = (entityType: string, entityId: string) =>
        this.rbac.writeAuditLog(c, {
          actorUserId: uid,
          businessId: b,
          entityType,
          entityId,
          action: 'gym.' + action,
        });
      const trainer = async (value: string) => {
        const p = id(value);
        if (
          !(
            await c.query(
              `SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
          WHERE p.business_id=$1 AND pb.branch_id=$2 AND p.id=$3 AND p.provider_type='trainer' AND p.status='active' FOR UPDATE OF p`,
              [b, br, p],
            )
          ).rowCount
        )
          invalid('Choose an active trainer at this branch.');
        return p;
      };
      if (action === 'overview') {
        const facilities = (
          await c.query(
            'SELECT id,name,capacity FROM facilities WHERE business_id=$1 AND branch_id=$2 AND is_active ORDER BY name',
            [b, br],
          )
        ).rows;
        const plans =
          rights.members || rights.plans
            ? (
                await c.query(
                  `SELECT id,name,description,duration_unit,duration_count,price_minor,currency,branch_scope,
          access_scope,start_rule,max_freeze_days,max_freeze_count,grace_days,is_active,benefits FROM membership_plans WHERE business_id=$1 ORDER BY sort_order,name`,
                  [b],
                )
              ).rows
            : [];
        return { rights, today, facilities, plans };
      }
      if (
        ['schedule', 'rule', 'removeRule', 'block', 'removeBlock'].includes(
          action,
        )
      ) {
        allow(
          rights.schedule ||
            (has('schedule.manage_own') && ctx.own.includes(data.doctor)),
        );
        const provider = await trainer(data.doctor);
        if (
          action === 'block' &&
          (
            await c.query(
              `SELECT 1 FROM class_sessions WHERE business_id=$1 AND trainer_provider_id=$2 AND status='scheduled'
          AND tstzrange(starts_at,ends_at) && tstzrange($3::timestamp AT TIME ZONE $5,$4::timestamp AT TIME ZONE $5)`,
              [b, provider, localTime(data.start), localTime(data.end), zone],
            )
          ).rowCount
        )
          throw new ConflictException('Resolve conflicting classes first.');
        return manageShifts(c, b, br, provider, uid, zone, data, audit);
      }
      if (action === 'plan') {
        allow(rights.plans);
        const terms = planTerms(data);
        const args = [
          b,
          text(data.name),
          data.description?.slice(0, 1000) || '',
          data.unit,
          terms.count,
          terms.price,
          data.scope,
          terms.days,
          terms.times,
          terms.grace,
          data.active === 'true',
          JSON.stringify(
            (data.benefits || '')
              .split('\n')
              .map((v) => v.trim())
              .filter(Boolean)
              .slice(0, 30),
          ),
        ];
        const plan = (
          await c.query(
            data.item
              ? `UPDATE membership_plans SET name=$2,description=$3,duration_unit=$4,duration_count=$5,price_minor=$6,branch_scope=$7,
          max_freeze_days=$8,max_freeze_count=$9,grace_days=$10,is_active=$11,benefits=$12,updated_at=now() WHERE business_id=$1 AND id=$13 RETURNING id`
              : `INSERT INTO membership_plans(business_id,name,description,duration_unit,duration_count,price_minor,branch_scope,max_freeze_days,max_freeze_count,grace_days,is_active,benefits)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
            data.item ? [...args, id(data.item)] : args,
          )
        ).rows[0];
        if (!plan) throw new NotFoundException('Plan unavailable.');
        await audit('plan', plan.id);
        return plan;
      }
      if (action === 'members') {
        allow(rights.members);
        const page = number(data.page || '0', 0, 999999);
        return (
          await c.query(
            `WITH list AS (
          SELECT m.id,m.plan_id,m.plan_snapshot->>'name' AS plan,m.starts_on::text,m.ends_on::text,m.total_frozen_days,
          m.plan_snapshot->>'maxFreezeDays' AS freeze_days,m.plan_snapshot->>'maxFreezeCount' AS freeze_count,
          CASE WHEN m.status='active' AND m.starts_on>$3::date THEN 'upcoming'
            WHEN m.status='active' AND m.ends_on+coalesce((m.plan_snapshot->>'graceDays')::int,0)<$3::date THEN 'expired'
            ELSE m.status END AS state,bc.full_name,bc.phone,bc.email,m.customer_user_id IS NOT NULL AS linked,
          (SELECT provider_id FROM trainer_assignments WHERE membership_id=m.id AND is_active ORDER BY created_at DESC LIMIT 1) AS trainer,
          EXISTS(SELECT 1 FROM memberships n WHERE n.renewed_from_id=m.id AND n.status<>'cancelled') AS renewed,
          (SELECT json_build_object('id',f.id,'start',f.starts_on,'end',f.ends_on,'status',f.status) FROM membership_freezes f
            WHERE f.membership_id=m.id AND f.status IN ('scheduled','active') ORDER BY f.starts_on LIMIT 1) AS freeze
          FROM memberships m JOIN business_customers bc ON bc.id=m.business_customer_id
          WHERE m.business_id=$1 AND m.home_branch_id=$2 AND (bc.full_name ILIKE $4 OR bc.phone LIKE $4 OR bc.email::text ILIKE $4))
          SELECT *,count(*) OVER()::int AS total FROM list WHERE $5='' OR state=$5 OR
            ($5='expiring' AND state='active' AND ends_on::date BETWEEN $3::date AND $3::date+7)
          ORDER BY full_name,starts_on DESC,id LIMIT 30 OFFSET $6`,
            [
              b,
              br,
              today,
              '%' + (data.query || '').slice(0, 100) + '%',
              data.filter || '',
              page * 30,
            ],
          )
        ).rows;
      }
      if (action === 'enroll' || action === 'renew') {
        allow(rights.sales);
        const result = await this.sell(c, b, br, today, data);
        await audit('membership', result.id);
        return result;
      }
      if (['cancel', 'resume', 'assign', 'contact'].includes(action)) {
        allow(rights.members);
        const member = id(data.member);
        const m = (
          await c.query(
            `SELECT id,status,business_customer_id,customer_user_id FROM memberships
          WHERE business_id=$1 AND home_branch_id=$2 AND id=$3 FOR UPDATE`,
            [b, br, member],
          )
        ).rows[0];
        if (!m) throw new NotFoundException('Membership unavailable.');
        if (action === 'contact') {
          const phone = text(data.phone, 16);
          if (!/^\+?\d{7,15}$/.test(phone)) invalid('Check the phone number.');
          await c
            .query(
              `UPDATE business_customers SET full_name=$3,phone=$4,email=$5,updated_at=now()
            WHERE business_id=$1 AND id=$2 AND user_id IS NULL RETURNING id`,
              [
                b,
                m.business_customer_id,
                text(data.name),
                phone,
                data.email || null,
              ],
            )
            .then((r) => {
              if (!r.rowCount)
                invalid(
                  'Linked profiles are managed through the customer account.',
                );
            });
        } else if (action === 'assign') {
          if (!['active', 'frozen'].includes(m.status))
            invalid('Choose a current membership.');
          const provider = data.trainer ? await trainer(data.trainer) : null;
          await c.query(
            'UPDATE trainer_assignments SET is_active=false WHERE membership_id=$1 AND is_active',
            [member],
          );
          if (provider)
            await c.query(
              'INSERT INTO trainer_assignments(business_id,membership_id,provider_id) VALUES($1,$2,$3)',
              [b, member, provider],
            );
        } else if (action === 'cancel') {
          if (!['active', 'frozen'].includes(m.status))
            invalid('Membership cannot be cancelled.');
          await c.query(
            "UPDATE memberships SET status='cancelled',cancelled_at=now(),cancel_reason=$2 WHERE id=$1",
            [member, text(data.reason, 250)],
          );
          await c.query(
            "UPDATE membership_freezes SET status='cancelled' WHERE membership_id=$1 AND status IN ('active','scheduled')",
            [member],
          );
          await c.query(
            'UPDATE attendance_records SET checked_out_at=now() WHERE membership_id=$1 AND checked_out_at IS NULL',
            [member],
          );
          await c.query(
            'UPDATE trainer_assignments SET is_active=false WHERE membership_id=$1',
            [member],
          );
        } else {
          const f = (
            await c.query(
              `UPDATE membership_freezes SET status=CASE WHEN starts_on>=$3::date THEN 'cancelled' ELSE 'completed' END,
            ends_on=greatest(starts_on,least(ends_on,$3::date-1))
            WHERE membership_id=$1 AND id=$2 AND status IN ('active','scheduled')
            RETURNING CASE WHEN status='completed' THEN ends_on-starts_on+1 ELSE 0 END AS days`,
              [member, id(data.freeze), today],
            )
          ).rows[0];
          if (!f) throw new ConflictException('Freeze already resolved.');
          await c.query(
            `UPDATE memberships SET status='active',ends_on=ends_on+$2::int,total_frozen_days=total_frozen_days+$2::int
            WHERE id=$1 AND status IN ('active','frozen')`,
            [member, f.days],
          );
        }
        await audit('membership', member);
        return { saved: true };
      }
      if (action === 'attendance') {
        allow(rights.checkin);
        return (
          await c.query(
            `SELECT a.id,a.checked_in_at,a.checked_out_at,bc.full_name,f.name AS facility,m.plan_snapshot->>'name' AS plan
          FROM attendance_records a JOIN memberships m ON m.id=a.membership_id JOIN business_customers bc ON bc.id=m.business_customer_id
          LEFT JOIN facilities f ON f.id=a.facility_id WHERE a.business_id=$1 AND a.branch_id=$2
          AND (($4::date IS NULL AND a.checked_out_at IS NULL) OR (a.checked_in_at AT TIME ZONE $3)::date=$4::date)
          ORDER BY a.checked_in_at DESC`,
            [b, br, zone, data.date ? scheduleDate(data.date) : null],
          )
        ).rows;
      }
      if (action === 'checkout') {
        allow(rights.checkin);
        if (
          !(
            await c.query(
              'UPDATE attendance_records SET checked_out_at=now() WHERE business_id=$1 AND branch_id=$2 AND id=$3 AND checked_out_at IS NULL',
              [b, br, id(data.item)],
            )
          ).rowCount
        )
          throw new ConflictException('This visit is already closed.');
        return { saved: true };
      }
      if (action === 'classes') {
        allow(rights.classes || ctx.own.length > 0);
        return (
          await c.query(
            `SELECT s.id,s.title,s.starts_at,s.ends_at,s.status,s.facility_id,s.trainer_provider_id,s.capacity,s.waitlist_capacity,
          coalesce((SELECT json_agg(json_build_object('id',cb.id,'name',bc.full_name,'status',cb.status) ORDER BY cb.booked_at)
           FROM class_bookings cb JOIN business_customers bc ON bc.id=cb.business_customer_id WHERE cb.class_session_id=s.id AND cb.status<>'cancelled'),'[]') AS roster
          FROM class_sessions s WHERE s.business_id=$1 AND s.branch_id=$2 AND (s.starts_at AT TIME ZONE $3)::date=$4
          AND ($5 OR s.trainer_provider_id=ANY($6::uuid[])) ORDER BY s.starts_at`,
            [b, br, zone, scheduleDate(data.date), rights.classes, ctx.own],
          )
        ).rows;
      }
      if (action === 'facility') {
        allow(has('service.manage'));
        const f = (
          await c.query(
            'INSERT INTO facilities(business_id,branch_id,name,capacity) VALUES($1,$2,$3,$4) RETURNING id',
            [b, br, text(data.name), number(data.capacity, 1)],
          )
        ).rows[0];
        await audit('facility', f.id);
        return f;
      }
      if (action === 'class') {
        allow(rights.classes);
        const provider = await trainer(data.trainer);
        const start = localTime(data.start),
          end = localTime(data.end),
          capacity = number(data.capacity, 1),
          wait = number(data.wait);
        if (start >= end) invalid('Class must end after it starts.');
        const facility = data.facility ? id(data.facility) : null,
          item = data.item ? id(data.item) : null;
        if (
          facility &&
          !(
            await c.query(
              'SELECT id FROM facilities WHERE id=$1 AND branch_id=$2 AND is_active AND (capacity IS NULL OR capacity>=$3) FOR UPDATE',
              [facility, br, capacity],
            )
          ).rowCount
        )
          invalid('Choose an active room with enough capacity.');
        const args = [b, br, provider, facility, start, end, zone, item];
        const period =
          "tstzrange($5::timestamp AT TIME ZONE $7,$6::timestamp AT TIME ZONE $7,'[)')";
        if (
          (
            await c.query(
              `SELECT 1 FROM class_sessions WHERE business_id=$1 AND status='scheduled' AND id IS DISTINCT FROM $8::uuid
          AND (trainer_provider_id=$3 OR (branch_id=$2 AND facility_id=$4)) AND tstzrange(starts_at,ends_at) && ${period}
          UNION ALL SELECT 1 FROM appointments WHERE business_id=$1 AND provider_id=$3 AND status IN ('held','scheduled','checked_in','in_progress') AND block_range && ${period}
          UNION ALL SELECT 1 FROM availability_exceptions WHERE business_id=$1 AND provider_id=$3 AND (branch_id=$2 OR branch_id IS NULL)
          AND kind<>'extra_hours' AND period && ${period}`,
              args,
            )
          ).rowCount
        )
          throw new ConflictException(
            'Trainer or room unavailable for this time.',
          );
        const params = [...args.slice(0, 7), text(data.title), capacity, wait];
        const saved = (
          await c.query(
            item
              ? `UPDATE class_sessions SET trainer_provider_id=$3,facility_id=$4,starts_at=$5::timestamp AT TIME ZONE $7,ends_at=$6::timestamp AT TIME ZONE $7,
          title=$8,capacity=$9,waitlist_capacity=$10 WHERE business_id=$1 AND branch_id=$2 AND id=$11 AND status='scheduled'
          AND NOT EXISTS(SELECT 1 FROM class_bookings WHERE class_session_id=$11 AND status<>'cancelled') RETURNING id`
              : `INSERT INTO class_sessions(business_id,branch_id,trainer_provider_id,facility_id,starts_at,ends_at,title,capacity,waitlist_capacity)
          VALUES($1,$2,$3,$4,$5::timestamp AT TIME ZONE $7,$6::timestamp AT TIME ZONE $7,$8,$9,$10) RETURNING id`,
            item ? [...params, item] : params,
          )
        ).rows[0];
        if (!saved)
          throw new ConflictException(
            'Only unbooked, scheduled classes can be edited.',
          );
        await audit('class', saved.id);
        return saved;
      }
      if (['finishClass', 'cancelClass', 'mark', 'reserve'].includes(action)) {
        const item = id(data.item);
        const s = (
          await c.query(
            `SELECT *, (starts_at AT TIME ZONE $4)::date AS day FROM class_sessions
          WHERE business_id=$1 AND branch_id=$2 AND id=$3 AND status='scheduled' FOR UPDATE`,
            [b, br, item, zone],
          )
        ).rows[0];
        if (!s) throw new ConflictException('Class no longer scheduled.');
        allow(
          rights.classes ||
            (action === 'mark' && ctx.own.includes(s.trainer_provider_id)),
        );
        if (action === 'mark') {
          if (!['attended', 'no_show', 'booked'].includes(data.status))
            invalid('Choose attendance status.');
          if (
            !(
              await c.query(
                "UPDATE class_bookings SET status=$1 WHERE class_session_id=$2 AND id=$3 AND status IN ('booked','attended','no_show')",
                [data.status, item, id(data.booking)],
              )
            ).rowCount
          )
            invalid('Booking unavailable.');
        } else if (action === 'reserve') {
          const member = (
            await c.query(
              `SELECT m.* FROM memberships m WHERE m.id=$1 AND m.business_id=$2 AND m.home_branch_id=$3
            AND m.status='active' AND $4::date BETWEEN m.starts_on AND m.ends_on AND NOT EXISTS(SELECT 1 FROM membership_freezes f
              WHERE f.membership_id=m.id AND f.status IN ('active','scheduled') AND $4::date BETWEEN f.starts_on AND f.ends_on)
            AND NOT EXISTS(SELECT 1 FROM class_bookings cb WHERE cb.class_session_id=$5 AND cb.business_customer_id=m.business_customer_id AND cb.status<>'cancelled')`,
              [id(data.member), b, br, s.day, item],
            )
          ).rows[0];
          if (!member)
            invalid(
              'Choose an eligible member without an existing reservation.',
            );
          const count = (
            await c.query(
              `SELECT count(*) FILTER(WHERE status IN ('booked','attended','no_show'))::int AS seats,
            count(*) FILTER(WHERE status='waitlisted')::int AS waiting FROM class_bookings WHERE class_session_id=$1`,
              [item],
            )
          ).rows[0];
          const full = count.seats >= s.capacity;
          if (full && count.waiting >= s.waitlist_capacity)
            throw new ConflictException('Class and waitlist are full.');
          await c.query(
            `INSERT INTO class_bookings(business_id,class_session_id,business_customer_id,customer_user_id,membership_id,status,waitlist_position)
            VALUES($1,$2,$3,$4,$5,$6,$7)`,
            [
              b,
              item,
              member.business_customer_id,
              member.customer_user_id,
              member.id,
              full ? 'waitlisted' : 'booked',
              full ? count.waiting + 1 : null,
            ],
          );
        } else {
          await c.query('UPDATE class_sessions SET status=$1 WHERE id=$2', [
            action === 'finishClass' ? 'completed' : 'cancelled',
            item,
          ]);
          await c.query(
            "UPDATE class_bookings SET status='cancelled' WHERE class_session_id=$1 AND (status='waitlisted' OR ($2 AND status='booked'))",
            [item, action === 'cancelClass'],
          );
        }
        await audit('class', item);
        return { saved: true };
      }
      if (action === 'report') {
        allow(rights.reports);
        const range = gymRange(data.from, data.to),
          args = [b, br, zone, ...range];
        const plans = (
          await c.query(
            `SELECT m.plan_snapshot->>'name' AS plan,m.plan_snapshot->>'currency' AS currency,count(*)::int AS terms,
          count(*) FILTER(WHERE m.renewed_from_id IS NOT NULL)::int AS renewals,coalesce(sum(o.amount_minor) FILTER(WHERE o.status='paid'),0)::text AS paid
          FROM memberships m LEFT JOIN payment_orders o ON o.id=m.payment_order_id WHERE m.business_id=$1 AND m.home_branch_id=$2
          AND (m.activated_at AT TIME ZONE $3)::date BETWEEN $4 AND $5 GROUP BY 1,2 ORDER BY 1`,
            args,
          )
        ).rows;
        const attendance = (
          await c.query(
            `SELECT count(*)::int AS visits,count(DISTINCT m.business_customer_id)::int AS visitors
          FROM attendance_records a JOIN memberships m ON m.id=a.membership_id WHERE a.business_id=$1 AND a.branch_id=$2
          AND (a.checked_in_at AT TIME ZONE $3)::date BETWEEN $4 AND $5`,
            args,
          )
        ).rows[0];
        const classes = (
          await c.query(
            `SELECT count(DISTINCT s.id)::int AS sessions,count(*) FILTER(WHERE cb.status='attended')::int AS attended,
          count(*) FILTER(WHERE cb.status='no_show')::int AS missed FROM class_sessions s LEFT JOIN class_bookings cb ON cb.class_session_id=s.id
          WHERE s.business_id=$1 AND s.branch_id=$2 AND s.status<>'cancelled' AND (s.starts_at AT TIME ZONE $3)::date BETWEEN $4 AND $5`,
            args,
          )
        ).rows[0];
        return { plans, ...attendance, ...classes };
      }
      invalid('Unknown gym action.');
    });
  }

  private async sell(
    c: PoolClient,
    b: string,
    br: string,
    today: string,
    data: Input,
  ) {
    const plan = (
      await c.query(
        'SELECT * FROM membership_plans WHERE business_id=$1 AND id=$2 AND is_active FOR UPDATE',
        [b, id(data.plan)],
      )
    ).rows[0];
    if (
      !plan ||
      String(plan.price_minor) !== data.total ||
      !['cash', 'card', 'upi'].includes(data.method)
    )
      invalid('Verify the selected plan, price and payment method.');
    let start = today,
      customer: string,
      user: string | null,
      previous: string | null = null;
    if (data.action === 'renew') {
      previous = id(data.member);
      const old = (
        await c.query(
          `SELECT m.*,greatest(m.ends_on+1,$4::date)::text AS next FROM memberships m
        WHERE m.id=$1 AND m.business_id=$2 AND m.home_branch_id=$3 AND m.status IN ('active','expired') AND m.starts_on<=$4 FOR UPDATE`,
          [previous, b, br, today],
        )
      ).rows[0];
      if (
        !old ||
        (
          await c.query(
            `SELECT 1 FROM memberships WHERE renewed_from_id=$1 AND status<>'cancelled'
        UNION ALL SELECT 1 FROM membership_freezes WHERE membership_id=$1 AND status IN ('active','scheduled')`,
            [previous],
          )
        ).rowCount
      )
        throw new ConflictException(
          'This term is frozen, already renewed or unavailable.',
        );
      start = old.next;
      customer = old.business_customer_id;
      user = old.customer_user_id;
    } else {
      const phone = text(data.phone, 16);
      if (!/^\+?\d{7,15}$/.test(phone)) invalid('Check the phone number.');
      const record = (
        await c.query(
          `INSERT INTO business_customers(business_id,full_name,phone,email,user_id,last_seen_at)
        VALUES($1,$2,$3,$4,(SELECT id FROM users WHERE phone=$3 AND phone_verified_at IS NOT NULL AND status='active'),now())
        ON CONFLICT (business_id,phone) WHERE phone IS NOT NULL DO UPDATE SET last_seen_at=now(),user_id=coalesce(business_customers.user_id,EXCLUDED.user_id)
        WHERE lower(trim(business_customers.full_name))=lower(EXCLUDED.full_name) RETURNING id,user_id`,
          [b, text(data.name), phone, data.email || null],
        )
      ).rows[0];
      if (!record)
        throw new ConflictException(
          'This number is already registered under another name.',
        );
      customer = record.id;
      user = record.user_id;
    }
    await c.query('SELECT id FROM business_customers WHERE id=$1 FOR UPDATE', [
      customer,
    ]);
    if (
      (
        await c.query(
          `SELECT 1 FROM memberships WHERE business_customer_id=$1 AND home_branch_id=$2 AND
      (status='pending_payment' OR (status IN ('active','frozen') AND ends_on>=$3::date))`,
          [customer, br, start],
        )
      ).rowCount
    )
      throw new ConflictException(
        'An existing membership overlaps this term. Check the member record.',
      );
    const snapshot = {
      id: plan.id,
      name: plan.name,
      durationUnit: plan.duration_unit,
      durationCount: plan.duration_count,
      priceMinor: Number(plan.price_minor),
      currency: plan.currency,
      accessScope: plan.access_scope,
      branchScope: plan.branch_scope,
      startRule: 'chosen_date',
      chosenStartDate: start,
      maxFreezeDays: plan.max_freeze_days,
      maxFreezeCount: plan.max_freeze_count,
      graceDays: plan.grace_days,
    };
    const m = (
      await c.query(
        `INSERT INTO memberships(business_id,home_branch_id,business_customer_id,customer_user_id,plan_id,plan_snapshot,renewed_from_id)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [b, br, customer, user, plan.id, snapshot, previous],
      )
    ).rows[0];
    const order = (
      await c.query(
        `INSERT INTO payment_orders(business_id,customer_user_id,purpose,reference_type,reference_id,amount_minor,currency,provider,status,paid_at)
      VALUES($1,$2,'membership','membership',$3,$4,$5,'in_person','paid',now()) RETURNING id`,
        [b, user, m.id, plan.price_minor, plan.currency],
      )
    ).rows[0];
    await c.query(
      `INSERT INTO payment_transactions(business_id,payment_order_id,provider_payment_id,status,amount_minor,method)
      VALUES($1,$2,$3,'captured',$4,$5)`,
      [b, order.id, 'local_' + order.id, plan.price_minor, data.method],
    );
    await c.query(
      `INSERT INTO invoices(business_id,payment_order_id,invoice_number,subtotal_minor,total_minor,currency)
      VALUES($1,$2,'GYM-'||app.next_counter($1,'invoice'),$3,$3,$4)`,
      [b, order.id, plan.price_minor, plan.currency],
    );
    await this.gym.activateMembershipOnPayment(c, m.id, order.id, start);
    if (previous)
      await c.query(
        `INSERT INTO trainer_assignments(business_id,membership_id,provider_id)
      SELECT business_id,$2,provider_id FROM trainer_assignments WHERE membership_id=$1 AND is_active`,
        [previous, m.id],
      );
    return { id: m.id, start };
  }
}

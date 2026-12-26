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
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { JwtAuthGuard } from '../auth/auth.guard';
import { CurrentUser, type AuthenticatedPrincipal } from '../auth/auth.types';
import { requestScope } from '../auth/request-scope';
import { DatabaseService } from '../database/database.service';
import { PlanLimitsService } from '../rbac/plan-limits.service';
import { RbacService } from '../rbac/rbac.service';
import { manageShifts, scheduleDate } from '../scheduling/shift-management';
import { SchedulingService } from '../scheduling/scheduling.service';

type Fields = Record<string, string>;
type Bundle = {
  id: string;
  name: string;
  services: string[];
  price: number;
  currency: string;
  active: boolean;
};
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function invalid(message: string): never {
  throw new BadRequestException(message);
}
function text(value: string, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    invalid('Check the required fields.');
  return value.trim();
}
function id(value: string) {
  if (typeof value !== 'string' || !uuid.test(value))
    invalid('Invalid selection.');
  return value;
}
function allow(ok: boolean) {
  if (!ok)
    throw new ForbiddenException(
      'This role cannot perform that action at this branch.',
    );
}
export function serviceIds(value: string, min = 1) {
  const ids = text(value, 1500).split(',').map(id);
  if (ids.length < min || ids.length > 30 || new Set(ids).size !== ids.length)
    invalid('Choose distinct services in this branch.');
  return ids;
}
export function minorUnits(value: string) {
  if (typeof value !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(value))
    invalid('Enter a valid price with up to two decimal places.');
  return Math.round(Number(value) * 100);
}
export function allocatePrice(prices: number[], total: number) {
  const sum = prices.reduce((n, v) => n + v, 0);
  let before = 0,
    weight = 0;
  return prices.map((v, i) => {
    weight += sum ? v : 1;
    const cumulative =
      i === prices.length - 1
        ? total
        : Math.round(total * (weight / (sum || prices.length)));
    const amount = cumulative - before;
    before = cumulative;
    return amount;
  });
}

@Controller()
@UseGuards(JwtAuthGuard)
export class SalonDeskController {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly scheduling: SchedulingService,
    private readonly limits: PlanLimitsService,
  ) {}

  @Post('businesses/:businessId/salon/desk')
  handle(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') business: string,
    @Body() input: Fields,
  ) {
    const scope = requestScope.getStore();
    allow(scope?.scope === 'business' && scope.businessId === business);
    const branch = id(input?.branch),
      action = text(input.action),
      uid = user.userId;
    const key = 'salonPackages_' + branch;
    return this.db.withUserTransaction(uid, async (c) => {
      const ctx = (
        await c.query<{
          timezone: string;
          permissions: string[];
          own: string[];
          packages: Bundle[];
          status: string;
        }>(
          `
        SELECT br.timezone,br.status,coalesce(b.settings->$4::text,'[]'::jsonb) AS packages,
          ARRAY(SELECT p.id FROM provider_profiles p JOIN business_members m ON m.id=p.member_id
            WHERE p.business_id=b.id AND m.user_id=$3) AS own,
          ARRAY(SELECT DISTINCT rp.permission_code FROM business_members bm
            JOIN member_roles mr ON mr.member_id=bm.id
            JOIN role_permissions rp ON rp.role_id=mr.role_id
            WHERE bm.business_id=b.id AND bm.status='active' AND bm.user_id=$3
            AND (mr.branch_id IS NULL OR mr.branch_id=br.id)) AS permissions
        FROM businesses b JOIN business_branches br ON br.business_id=b.id
        WHERE b.id=$1 AND br.id=$2 AND b.category_code='salon' AND b.status='approved' AND b.deleted_at IS NULL
        ${action === 'package' || action === 'book' ? 'FOR UPDATE OF b' : ''}`,
          [business, branch, uid, key],
        )
      ).rows[0];
      if (!ctx?.permissions.length)
        throw new ForbiddenException('No salon access at this branch.');
      const has = (p: string) => ctx.permissions.includes(p);
      const rights = {
        manage: has('service.manage'),
        book: has('appointment.manage'),
        bill: has('finance.read') && has('appointment.manage'),
        reports: has('report.read'),
        schedule: has('schedule.manage'),
        own: ctx.own,
      };
      const audit = (entityType: string, entityId: string) =>
        this.rbac.writeAuditLog(c, {
          businessId: business,
          actorUserId: uid,
          action: 'salon.' + action,
          entityType,
          entityId,
        });
      if (action === 'overview') {
        allow(has('appointment.read') || has('appointment.read_own'));
        const date = scheduleDate(input.date);
        const resources = (
          await c.query(
            `SELECT r.id,r.name,r.resource_type,r.is_active,
          EXISTS(SELECT 1 FROM appointments a WHERE a.resource_id=r.id AND a.status IN ('held','scheduled','checked_in','in_progress')
            AND a.block_range @> now()) AS occupied,
          (SELECT count(*)::int FROM appointments a WHERE a.resource_id=r.id AND (a.starts_at AT TIME ZONE $3)::date=$4
            AND a.status IN ('scheduled','checked_in','in_progress','completed')) AS visits
          FROM resources r WHERE r.business_id=$1 AND r.branch_id=$2 ORDER BY r.name`,
            [business, branch, ctx.timezone, date],
          )
        ).rows;
        const visits = (
          await c.query(
            `SELECT a.id,a.provider_id,a.status,a.starts_at,a.ends_at,a.resource_id,a.price_minor,a.currency,
          a.payment_status,a.payment_order_id IS NOT NULL AS ordered,bc.full_name AS customer,p.display_name AS stylist,
          r.name AS resource, q.queue_session_id,q.token_label, a.intake->>'salonPackageName' AS package_name,
          coalesce((SELECT string_agg(l.name_snapshot,' + ' ORDER BY l.position) FROM appointment_services l WHERE l.appointment_id=a.id),s.name) AS services
          FROM appointments a JOIN business_customers bc ON bc.id=a.business_customer_id JOIN provider_profiles p ON p.id=a.provider_id
          JOIN services s ON s.id=a.service_id LEFT JOIN resources r ON r.id=a.resource_id
          LEFT JOIN queue_entries q ON q.appointment_id=a.id AND q.status IN ('waiting','called','in_service','skipped')
          WHERE a.business_id=$1 AND a.branch_id=$2 AND (a.starts_at AT TIME ZONE $3)::date=$4
          AND ($5::boolean OR a.provider_id=ANY($6::uuid[])) AND a.status NOT IN ('expired','held','rescheduled')
          ORDER BY a.starts_at`,
            [
              business,
              branch,
              ctx.timezone,
              date,
              has('appointment.read'),
              ctx.own,
            ],
          )
        ).rows;
        return { rights, resources, visits, packages: ctx.packages };
      }
      if (
        ['schedule', 'rule', 'block', 'removeRule', 'removeBlock'].includes(
          action,
        )
      ) {
        const provider = id(input.doctor);
        allow(
          rights.schedule ||
            (has('schedule.manage_own') && ctx.own.includes(provider)),
        );
        await this.provider(c, business, branch, provider);
        return manageShifts(
          c,
          business,
          branch,
          provider,
          uid,
          ctx.timezone,
          input,
          audit,
        );
      }
      if (action === 'resource') {
        allow(rights.manage);
        const type = input.type,
          active = input.active === 'true',
          name = text(input.name);
        if (!['chair', 'room', 'equipment', 'other'].includes(type))
          invalid('Choose a resource type.');
        const item = input.item ? id(input.item) : null;
        await c.query(
          'SELECT id FROM business_branches WHERE business_id=$1 AND id=$2 FOR UPDATE',
          [business, branch],
        );
        if (
          (
            await c.query(
              'SELECT 1 FROM resources WHERE branch_id=$1 AND lower(name)=lower($2) AND id IS DISTINCT FROM $3',
              [branch, name, item],
            )
          ).rowCount
        )
          throw new ConflictException('Resource name already in use.');
        if (item && !active) {
          await c.query(
            'SELECT id FROM resources WHERE id=$1 AND branch_id=$2 FOR UPDATE',
            [item, branch],
          );
          if (
            (
              await c.query(
                `SELECT 1 FROM appointments WHERE resource_id=$1 AND branch_id=$2
            AND status IN ('held','scheduled','checked_in','in_progress') AND block_ends_at>now()`,
                [item, branch],
              )
            ).rowCount
          )
            throw new ConflictException(
              'Resolve upcoming bookings before deactivating this resource.',
            );
        }
        const args = [business, branch, name, type, active];
        const row = (
          await c.query(
            item
              ? 'UPDATE resources SET name=$3,resource_type=$4,is_active=$5 WHERE business_id=$1 AND branch_id=$2 AND id=$6 RETURNING id'
              : 'INSERT INTO resources(business_id,branch_id,name,resource_type,is_active) VALUES($1,$2,$3,$4,$5) RETURNING id',
            item ? [...args, item] : args,
          )
        ).rows[0];
        if (!row) throw new NotFoundException('Resource unavailable.');
        await audit('resource', row.id);
        return row;
      }
      if (action === 'assign') {
        allow(rights.book);
        const visit = id(input.visit),
          resource = input.resource ? id(input.resource) : null;
        if (
          resource &&
          !(
            await c.query(
              'SELECT 1 FROM resources WHERE id=$1 AND branch_id=$2 AND is_active FOR UPDATE',
              [resource, branch],
            )
          ).rowCount
        )
          invalid('Choose an active resource at this branch.');
        const updated = await c.query(
          `UPDATE appointments a SET resource_id=$4
          WHERE a.business_id=$1 AND a.branch_id=$2 AND a.id=$3 AND a.status IN ('scheduled','checked_in')
          AND a.resource_id IS NOT DISTINCT FROM $5::uuid
          AND NOT EXISTS(SELECT 1 FROM availability_exceptions x WHERE x.resource_id=$4 AND x.period && a.block_range AND x.kind<>'extra_hours')
          RETURNING id`,
          [
            business,
            branch,
            visit,
            resource,
            input.previous ? id(input.previous) : null,
          ],
        );
        if (!updated.rowCount)
          throw new ConflictException(
            'Resource unavailable or visit changed. Refresh and retry.',
          );
        await audit('appointment', visit);
        return { saved: true };
      }
      if (action === 'package') {
        allow(rights.manage);
        const item = input.item ? id(input.item) : randomUUID();
        const previous = ctx.packages.find((x) => x.id === item);
        if (input.item && !previous)
          throw new NotFoundException('Package unavailable.');
        const services = serviceIds(input.services, 2);
        const valid = (
          await c.query(
            `SELECT s.currency FROM services s WHERE s.id=ANY($1::uuid[]) AND s.business_id=$2
          AND (NOT $4::boolean OR (s.is_active AND s.allow_pay_at_location AND NOT s.requires_online_payment
          AND (NOT EXISTS(SELECT 1 FROM service_branches sb WHERE sb.service_id=s.id)
           OR EXISTS(SELECT 1 FROM service_branches sb WHERE sb.service_id=s.id AND sb.branch_id=$3))))`,
            [services, business, branch, input.active === 'true'],
          )
        ).rows;
        if (
          valid.length !== services.length ||
          new Set(valid.map((r) => r.currency)).size !== 1
        )
          invalid(
            'Use services available at this branch in the same currency.',
          );
        const bundle = {
          id: item,
          name: text(input.name),
          price: minorUnits(input.price),
          services,
          currency: valid[0].currency,
          active: input.active === 'true',
        };
        const packages = [...ctx.packages.filter((x) => x.id !== item), bundle];
        await c.query(
          'UPDATE businesses SET settings=jsonb_set(settings,ARRAY[$2::text],$3::jsonb) WHERE id=$1',
          [business, key, JSON.stringify(packages)],
        );
        await audit('package', item);
        return bundle;
      }
      if (action === 'slots' || action === 'book') {
        allow(rights.book);
        const provider = id(input.provider),
          resource = input.resource ? id(input.resource) : undefined;
        await this.provider(c, business, branch, provider);
        if (
          resource &&
          !(
            await c.query(
              'SELECT 1 FROM resources WHERE id=$1 AND branch_id=$2 AND is_active FOR UPDATE',
              [resource, branch],
            )
          ).rowCount
        )
          invalid('Choose an available resource.');
        const pack = ctx.packages.find(
          (x) => x.id === input.package && x.active,
        );
        if (input.package && !pack) invalid('Package unavailable.');
        const ids = pack?.services ?? serviceIds(input.services);
        const result = await this.scheduling.getProviderSlots(
          {
            branchId: branch,
            providerId: provider,
            serviceIds: ids,
            date: scheduleDate(input.date),
            resourceId: resource,
            includeWalkinReserved: true,
          },
          c,
        );
        const lines = (
          await c.query(
            `SELECT s.id,s.name,s.currency,s.buffer_before_minutes,s.buffer_after_minutes,
          COALESCE(ps.price_override_minor,sb.price_override_minor,s.price_minor) AS price,
          COALESCE(ps.duration_override_minutes,s.duration_minutes) AS minutes
          FROM services s LEFT JOIN provider_services ps ON ps.service_id=s.id AND ps.provider_id=$3
          LEFT JOIN service_branches sb ON sb.service_id=s.id AND sb.branch_id=$2
          WHERE s.business_id=$1 AND s.id=ANY($4::uuid[]) AND s.allow_pay_at_location AND NOT s.requires_online_payment
          ORDER BY array_position($4::uuid[],s.id)`,
            [business, branch, provider, ids],
          )
        ).rows;
        if (
          lines.length !== ids.length ||
          new Set(lines.map((l) => l.currency)).size !== 1
        )
          invalid('Select services payable at the salon in one currency.');
        const total = pack?.price ?? result.totalPriceMinor;
        const currency = lines[0].currency;
        if (action === 'slots')
          return { ...result, totalPriceMinor: total, currency };
        const slot = result.slots.find(
          (s) => s.startsAt === input.start && s.available,
        );
        if (!slot || total !== Number(input.total))
          throw new ConflictException(
            'Availability or price changed. Refresh the booking.',
          );
        await this.limits.assertWithinLimit(c, business, 'bookings_per_month');
        const name = text(input.name),
          phone = text(input.phone);
        if (!/^\+?\d{7,15}$/.test(phone)) invalid('Check the phone number.');
        const customer = (
          await c.query(
            `INSERT INTO business_customers(business_id,full_name,phone,last_seen_at)
          VALUES($1,$2,$3,now()) ON CONFLICT (business_id,phone) WHERE phone IS NOT NULL
          DO UPDATE SET last_seen_at=now() WHERE lower(trim(business_customers.full_name))=lower(EXCLUDED.full_name)
          RETURNING id,user_id`,
            [business, name, phone],
          )
        ).rows[0];
        if (!customer)
          throw new ConflictException(
            'This phone is already registered to another name.',
          );
        const visit = (
          await c.query(
            `INSERT INTO appointments(business_id,branch_id,provider_id,service_id,resource_id,
          business_customer_id,customer_user_id,booked_by_user_id,source,status,starts_at,ends_at,buffer_before_minutes,
          buffer_after_minutes,price_minor,currency,payment_status,intake)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,'reception','scheduled',$9,$10,$11,$12,$13,$14,'pay_at_location',$15)
          RETURNING id`,
            [
              business,
              branch,
              provider,
              ids[0],
              resource,
              customer.id,
              customer.user_id,
              uid,
              slot.startsAt,
              slot.endsAt,
              lines[0].buffer_before_minutes,
              lines[lines.length - 1].buffer_after_minutes,
              total,
              currency,
              pack
                ? { salonPackageName: pack.name, salonPackageId: pack.id }
                : {},
            ],
          )
        ).rows[0];
        const prices = allocatePrice(
          lines.map((l) => Number(l.price)),
          total,
        );
        for (const [i, line] of lines.entries()) {
          await c.query(
            `INSERT INTO appointment_services(business_id,appointment_id,service_id,name_snapshot,duration_minutes,price_minor,position)
            VALUES($1,$2,$3,$4,$5,$6,$7)`,
            [
              business,
              visit.id,
              line.id,
              line.name,
              line.minutes,
              prices[i],
              i + 1,
            ],
          );
        }
        await c.query(
          `INSERT INTO appointment_events(business_id,appointment_id,event_type,to_status,actor_user_id)
          VALUES($1,$2,'booked','scheduled',$3)`,
          [business, visit.id, uid],
        );
        await audit('appointment', visit.id);
        return visit;
      }
      if (action === 'bill' || action === 'receipt') {
        allow(rights.bill);
        const visit = id(input.visit);
        if (action === 'bill') {
          const a = (
            await c.query(
              `SELECT * FROM appointments WHERE business_id=$1 AND branch_id=$2 AND id=$3 FOR UPDATE`,
              [business, branch, visit],
            )
          ).rows[0];
          if (
            !a ||
            a.status !== 'completed' ||
            a.payment_order_id ||
            !['pay_at_location', 'unpaid'].includes(a.payment_status)
          )
            throw new ConflictException(
              'Only completed, unpaid visits without a payment order can be settled.',
            );
          if (
            !['cash', 'card', 'upi'].includes(input.method) ||
            Number(input.total) !== Number(a.price_minor)
          )
            invalid('Verify the amount and payment method.');
          const order = (
            await c.query(
              `INSERT INTO payment_orders(business_id,customer_user_id,purpose,reference_type,reference_id,
            amount_minor,currency,provider,status,paid_at,idempotency_key)
            VALUES($1,$2,'appointment','appointment',$3,$4,$5,'in_person','paid',now(),$6) RETURNING id`,
              [
                business,
                a.customer_user_id,
                visit,
                a.price_minor,
                a.currency,
                'salon:' + visit,
              ],
            )
          ).rows[0];
          await c.query(
            `INSERT INTO payment_transactions(business_id,payment_order_id,provider_payment_id,status,amount_minor,method)
            VALUES($1,$2,$3,'captured',$4,$5)`,
            [
              business,
              order.id,
              'local_' + order.id,
              a.price_minor,
              input.method,
            ],
          );
          const num = (
            await c.query("SELECT app.next_counter($1,'invoice') AS seq", [
              business,
            ])
          ).rows[0].seq;
          await c.query(
            `INSERT INTO invoices(business_id,payment_order_id,invoice_number,subtotal_minor,total_minor,currency)
            VALUES($1,$2,$3,$4,$4,$5)`,
            [
              business,
              order.id,
              'INV-' +
                new Date().getFullYear() +
                '-' +
                String(num).padStart(5, '0'),
              a.price_minor,
              a.currency,
            ],
          );
          await c.query(
            "UPDATE appointments SET payment_order_id=$1,payment_status='paid' WHERE id=$2",
            [order.id, visit],
          );
          await audit('appointment', visit);
        }
        const receipt = (
          await c.query(
            `SELECT i.invoice_number,i.total_minor,i.currency,i.issued_at,b.name AS salon,br.name AS branch,
          bc.full_name AS customer,coalesce(tx.method,o.provider) AS method,s.name AS service,
          (SELECT json_agg(json_build_object('name',l.name_snapshot,'price',l.price_minor::text) ORDER BY l.position)
           FROM appointment_services l WHERE l.appointment_id=a.id) AS lines
          FROM appointments a JOIN businesses b ON b.id=a.business_id JOIN business_branches br ON br.id=a.branch_id
          JOIN business_customers bc ON bc.id=a.business_customer_id JOIN services s ON s.id=a.service_id
          JOIN payment_orders o ON o.id=a.payment_order_id JOIN invoices i ON i.payment_order_id=o.id
          LEFT JOIN payment_transactions tx ON tx.payment_order_id=o.id AND tx.status='captured'
          WHERE a.business_id=$1 AND a.branch_id=$2 AND a.id=$3 AND a.payment_status='paid'`,
            [business, branch, visit],
          )
        ).rows[0];
        if (!receipt) throw new NotFoundException('Receipt unavailable.');
        return receipt;
      }
      if (action === 'report') {
        allow(rights.reports);
        const from = scheduleDate(input.from),
          to = scheduleDate(input.to);
        if (from > to || Date.parse(to) - Date.parse(from) > 365 * 86400000)
          invalid('Select up to 366 days.');
        return (
          await c.query(
            `SELECT p.display_name AS stylist,a.currency,count(*)::int AS bookings,
          count(*) FILTER(WHERE a.status='completed')::int AS completed,
          count(*) FILTER(WHERE a.status='cancelled')::int AS cancelled,
          count(*) FILTER(WHERE a.status='no_show')::int AS missed,
          coalesce(sum(coalesce(o.amount_minor,a.price_minor)) FILTER(WHERE a.payment_status='paid'),0)::text AS paid,
          coalesce(sum(a.price_minor) FILTER(WHERE a.status='completed' AND a.payment_status IN ('unpaid','pay_at_location','pending')),0)::text AS due
          FROM appointments a JOIN provider_profiles p ON p.id=a.provider_id LEFT JOIN payment_orders o ON o.id=a.payment_order_id
          WHERE a.business_id=$1 AND a.branch_id=$2 AND (a.starts_at AT TIME ZONE $3)::date BETWEEN $4 AND $5
          AND a.status NOT IN ('expired','held','rescheduled') GROUP BY p.id,a.currency ORDER BY completed DESC`,
            [business, branch, ctx.timezone, from, to],
          )
        ).rows;
      }
      invalid('Unknown salon action.');
    });
  }

  private async provider(
    c: PoolClient,
    business: string,
    branch: string,
    provider: string,
  ) {
    if (
      !(
        await c.query(
          `SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
      WHERE p.business_id=$1 AND pb.branch_id=$2 AND p.id=$3 AND p.provider_type IN ('stylist','beautician','other')
      FOR UPDATE OF p`,
          [business, branch, provider],
        )
      ).rowCount
    )
      throw new NotFoundException('Stylist unavailable at this branch.');
  }
}

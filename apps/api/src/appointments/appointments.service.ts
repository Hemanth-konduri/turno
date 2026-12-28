import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AppointmentDto,
  AppointmentPaymentStatus,
  AppointmentStatus,
} from '@turno/shared';
import { SchedulingService } from '../scheduling/scheduling.service';
import { DatabaseService } from '../database/database.service';
import { WaitlistAllocatorService } from '../queues/waitlist-allocator.service';
import { PlanLimitsService } from '../rbac/plan-limits.service';
import { RbacService } from '../rbac/rbac.service';
import type { PoolClient } from 'pg';
import { days, type Hours } from '../businesses/management';
import { zonedWallTimeToUtcMs } from '../scheduling/slot-calculator';
import { aggregateServiceLines } from '../scheduling/slot-calculator';

export interface BookAppointmentInput {
  businessId: string;
  branchId: string;
  providerId: string;
  serviceId?: string;
  serviceIds?: string[];
  resourceId?: string;
  startsAt: string; // ISO UTC
  paymentMethod: 'online' | 'pay_at_location';
  dependentId?: string;
  reason?: string;
  intake?: Record<string, unknown>;
  idempotencyKey?: string;
}

@Injectable()
export class AppointmentsService {
  private async confirmCustomerAppointment(
    client: PoolClient,
    event: 'appointment.booked' | 'appointment.rescheduled' | 'appointment.cancelled',
    input: { businessId: string; appointmentId: string; customerUserId: string | null; startsAt: string; reason?: string },
  ) {
    const payload = JSON.stringify({
      customerUserId: input.customerUserId,
      startsAt: input.startsAt,
      reason: input.reason,
    });
    await client.query(
      `WITH event AS (
         INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
         VALUES ($1,'appointment',$2,$3,$4::jsonb) RETURNING id
       )
       INSERT INTO notifications (
         business_id,user_id,channel,event_type,payload,related_type,related_id,status,dedupe_key,sent_at
       )
       SELECT $1,$5,'in_app',$3,$4::jsonb,'appointment',$2,'sent','outbox:' || event.id || ':' || $3,now()
       FROM event WHERE $5::uuid IS NOT NULL
       ON CONFLICT (dedupe_key, channel) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [input.businessId, input.appointmentId, event, payload, input.customerUserId],
    );
  }

  private async checkTrainerClass(client: PoolClient, provider: string, start: Date, end: Date) {
    // Serialize class changes and appointment writes on the trainer profile.
    const trainer = await client.query(
      "SELECT id FROM provider_profiles WHERE id=$1 AND provider_type='trainer' FOR UPDATE", [provider],
    );
    if (!trainer.rowCount) return;
    const conflict = await client.query(
      `SELECT 1 FROM class_sessions WHERE trainer_provider_id=$1 AND status='scheduled'
       AND tstzrange(starts_at,ends_at,'[)') && tstzrange($2,$3,'[)') LIMIT 1`,
      [provider, start, end],
    );
    if (conflict.rowCount) throw new ConflictException('This trainer has a class at that time.');
  }

  private async checkHours(client: PoolClient, businessId: string, branchId: string, start: Date, end: Date) {
    const { rows } = await client.query<{timezone:string; operating_hours:Hours}>(
      "SELECT timezone,operating_hours FROM business_branches WHERE business_id=$1 AND id=$2 AND status='active'",
      [businessId,branchId],
    );
    const branch = rows[0];
    if (!branch) throw new NotFoundException('Branch unavailable.');
    if (!Object.keys(branch.operating_hours).length) return;
    const date = new Intl.DateTimeFormat('sv-SE',{timeZone:branch.timezone}).format(start);
    const day = days[(new Date(date).getUTCDay()+6)%7];
    if (!branch.operating_hours[day]?.some(([open,close]) =>
      start.getTime() >= zonedWallTimeToUtcMs(date,open,branch.timezone) &&
      end.getTime() <= zonedWallTimeToUtcMs(date,close,branch.timezone)))
      throw new BadRequestException('This appointment falls outside branch opening hours.');
  }

  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly waitlist: WaitlistAllocatorService,
    private readonly planLimits: PlanLimitsService,
    private readonly scheduling: SchedulingService,
  ) {}

  async bookAppointment(
    userId: string,
    input: BookAppointmentInput,
  ): Promise<AppointmentDto> {
    const startDate = new Date(input.startsAt);
    if (Number.isNaN(startDate.getTime()) || startDate.getTime() <= Date.now()) {
      throw new BadRequestException(
        'Please select a valid future appointment time.',
      );
    }

    return this.db.withUserTransaction(userId, async (client) => {
      // Expire stale holds on this provider first
      await client.query(`SELECT app.expire_stale_holds($1)`, [input.providerId]);

      if (input.idempotencyKey) {
        const existing = await client.query<{ id: string }>(
          `SELECT id FROM appointments
           WHERE business_id = $1 AND booked_by_user_id = $2 AND idempotency_key = $3`,
          [input.businessId, userId, input.idempotencyKey],
        );
        if (existing.rows[0]) {
          return this.fetchAppointmentDto(client, existing.rows[0].id);
        }
      }

      const bizRes = await client.query<{
        status: string;
        settings: { holdDurationMinutes?: number; websitePublished?: boolean };
      }>(`SELECT status, settings FROM businesses WHERE id = $1`, [
        input.businessId,
      ]);
      const biz = bizRes.rows[0];
      if (!biz || biz.status !== 'approved' || biz.settings?.websitePublished === false) {
        throw new NotFoundException('Business is not available for booking.');
      }

      await this.planLimits.assertWithinLimit(
        client,
        input.businessId,
        'bookings_per_month',
      );

      if (input.resourceId && !(await client.query(
        'SELECT 1 FROM resources WHERE id=$1 AND branch_id=$2 AND business_id=$3 AND is_active FOR SHARE',
        [input.resourceId,input.branchId,input.businessId])).rowCount)
        throw new NotFoundException('Resource unavailable at this branch.');
      const requestedIds = (
        input.serviceIds && input.serviceIds.length > 0
          ? input.serviceIds
          : input.serviceId
            ? [input.serviceId]
            : []
      ).filter(Boolean);
      if (requestedIds.length === 0) {
        throw new BadRequestException('At least one serviceId is required.');
      }

      const svcRes = await client.query<{
        id: string;
        name: string;
        duration_minutes: number;
        buffer_before_minutes: number;
        buffer_after_minutes: number;
        price_minor: string;
        currency: string;
        requires_online_payment: boolean;
        allow_pay_at_location: boolean;
        has_skill: boolean;
      }>(
        `SELECT s.id, s.name,
                COALESCE(ps.duration_override_minutes, s.duration_minutes) AS duration_minutes,
                s.buffer_before_minutes, s.buffer_after_minutes,
                COALESCE(ps.price_override_minor, sb.price_override_minor, s.price_minor)::text AS price_minor,
                s.currency, s.requires_online_payment, s.allow_pay_at_location,
                (ps.provider_id IS NOT NULL) AS has_skill
         FROM services s
         LEFT JOIN service_branches sb ON sb.service_id = s.id AND sb.branch_id = $2
         LEFT JOIN provider_services ps ON ps.service_id = s.id AND ps.provider_id = $3
         WHERE s.id = ANY($1::uuid[]) AND s.business_id = $4 AND s.is_active = true
           AND (sb.branch_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM service_branches x WHERE x.service_id=s.id))
           AND EXISTS (SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
             JOIN business_branches br ON br.id=pb.branch_id WHERE p.business_id=$4 AND p.id=$3 AND pb.branch_id=$2
             AND p.is_bookable AND p.status='active' AND br.status='active')`,
        [requestedIds, input.branchId, input.providerId, input.businessId],
      );

      if (svcRes.rows.length !== new Set(requestedIds).size) {
        throw new NotFoundException('One or more selected services were not found.');
      }

      const providerSkillCountRes = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM provider_services WHERE provider_id = $1`,
        [input.providerId],
      );
      if (Number(providerSkillCountRes.rows[0]?.cnt ?? 0) > 0) {
        const missingSkill = svcRes.rows.find((r) => !r.has_skill);
        if (missingSkill) {
          throw new BadRequestException(
            `Selected provider cannot perform "${missingSkill.name}".`,
          );
        }
      }

      const byId = new Map(svcRes.rows.map((r) => [r.id, r]));
      const orderedLines = requestedIds.map((id) => {
        const r = byId.get(id)!;
        return {
          serviceId: r.id,
          name: r.name,
          durationMinutes: r.duration_minutes,
          bufferBeforeMinutes: r.buffer_before_minutes,
          bufferAfterMinutes: r.buffer_after_minutes,
          priceMinor: Number(r.price_minor),
          currency: r.currency,
          requiresOnlinePayment: r.requires_online_payment,
          allowPayAtLocation: r.allow_pay_at_location,
        };
      });

      const requiresOnline = orderedLines.some((l) => l.requiresOnlinePayment);
      const allowsPayAtLocation = orderedLines.every((l) => l.allowPayAtLocation);
      if (
        input.paymentMethod === 'pay_at_location' &&
        (requiresOnline || !allowsPayAtLocation)
      ) {
        throw new BadRequestException(
          'One or more selected services require online payment to confirm.',
        );
      }

      const aggregated = aggregateServiceLines(orderedLines);
      const primaryServiceId = orderedLines[0].serviceId;
      const currency = orderedLines[0].currency;

      const endsAt = new Date(
        startDate.getTime() + aggregated.totalDurationMinutes * 60_000,
      );
      await this.checkHours(client,input.businessId,input.branchId,startDate,endsAt);
      const blockStarts = new Date(
        startDate.getTime() - aggregated.bufferBeforeMinutes * 60_000,
      );
      const blockEnds = new Date(
        endsAt.getTime() + aggregated.bufferAfterMinutes * 60_000,
      );
      await this.checkTrainerClass(client, input.providerId, blockStarts, blockEnds);

      // Re-check exceptions right before inserting (provider, resource, branch)
      const excRes = await client.query<{ exists: boolean }>(
        `SELECT EXISTS(
           SELECT 1 FROM availability_exceptions
           WHERE business_id = $1
             AND (
               (provider_id = $2 AND (branch_id IS NULL OR branch_id = $3))
               OR ($6::uuid IS NOT NULL AND resource_id = $6)
               OR (provider_id IS NULL AND resource_id IS NULL AND branch_id = $3)
             )
             AND kind <> 'extra_hours'
             AND period && tstzrange($4::timestamptz, $5::timestamptz, '[)')
         ) AS exists`,
        [
          input.businessId,
          input.providerId,
          input.branchId,
          blockStarts.toISOString(),
          blockEnds.toISOString(),
          input.resourceId ?? null,
        ],
      );
      if (excRes.rows[0]?.exists) {
        throw new ConflictException(
          'Provider or resource is unavailable during this time window.',
        );
      }

      // Ensure user has a business_customers CRM row
      const userRes = await client.query<{
        full_name: string;
        phone: string | null;
        email: string | null;
      }>(`SELECT full_name, phone, email FROM users WHERE id = $1`, [userId]);
      const usr = userRes.rows[0];
      if (!usr) {
        throw new NotFoundException('User not found.');
      }

      const bcRes = await client.query<{ id: string }>(
        `INSERT INTO business_customers (business_id, user_id, full_name, phone, email, last_seen_at)
         VALUES ($1,$2,$3,$4,$5,now())
         ON CONFLICT (business_id, user_id) WHERE user_id IS NOT NULL
         DO UPDATE SET last_seen_at = now()
         RETURNING id`,
        [input.businessId, userId, usr.full_name, usr.phone, usr.email],
      );
      const businessCustomerId = bcRes.rows[0].id;

      const isOnline = input.paymentMethod === 'online';
      const holdMins = Number(biz.settings?.holdDurationMinutes ?? 10);
      const status: AppointmentStatus = isOnline ? 'held' : 'scheduled';
      const paymentStatus: AppointmentPaymentStatus = isOnline
        ? 'pending'
        : 'pay_at_location';
      const holdExpiresAt = isOnline
        ? new Date(Date.now() + holdMins * 60_000).toISOString()
        : null;

      // Protected by GiST exclusion constraints no_provider_overlap & no_resource_overlap
      const apptRes = await client.query<{ id: string }>(
        `INSERT INTO appointments (
           business_id, branch_id, provider_id, service_id, resource_id, business_customer_id,
           customer_user_id, dependent_id, booked_by_user_id, source, status,
           starts_at, ends_at, buffer_before_minutes, buffer_after_minutes,
           block_starts_at, block_ends_at, hold_expires_at, reason, intake,
           price_minor, currency, payment_status, idempotency_key
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,'online',$10,
           $11::timestamptz,$12::timestamptz,$13,$14,
           $15::timestamptz,$16::timestamptz,$17::timestamptz,$18,$19::jsonb,
           $20,$21,$22,$23
         ) RETURNING id`,
        [
          input.businessId,
          input.branchId,
          input.providerId,
          primaryServiceId,
          input.resourceId ?? null,
          businessCustomerId,
          userId,
          input.dependentId ?? null,
          userId,
          status,
          startDate.toISOString(),
          endsAt.toISOString(),
          aggregated.bufferBeforeMinutes,
          aggregated.bufferAfterMinutes,
          blockStarts.toISOString(),
          blockEnds.toISOString(),
          holdExpiresAt,
          input.reason ?? null,
          JSON.stringify(input.intake ?? {}),
          aggregated.totalPriceMinor,
          currency,
          paymentStatus,
          input.idempotencyKey ?? null,
        ],
      );
      const appointmentId = apptRes.rows[0].id;

      // Persist line-item snapshots for multi-service appointments
      for (let i = 0; i < orderedLines.length; i += 1) {
        const line = orderedLines[i];
        await client.query(
          `INSERT INTO appointment_services (
             business_id, appointment_id, service_id, name_snapshot, duration_minutes, price_minor, position
           ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            input.businessId,
            appointmentId,
            line.serviceId,
            line.name,
            line.durationMinutes,
            line.priceMinor,
            i + 1,
          ],
        );
      }

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, to_status, actor_user_id)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          input.businessId,
          appointmentId,
          isOnline ? 'slot_held' : 'booked',
          status,
          userId,
        ],
      );

      if (!isOnline) {
        await this.confirmCustomerAppointment(client, 'appointment.booked', {
          businessId: input.businessId, appointmentId, customerUserId: userId, startsAt: startDate.toISOString(),
        });
      }

      return this.fetchAppointmentDto(client, appointmentId);
    });
  }

  async listBusinessAppointments(
    userId: string,
    businessId: string,
    filter: {
      branchId?: string;
      providerId?: string;
      status?: string;
      date?: string;
    },
  ): Promise<AppointmentDto[]> {
    const hasReadAll = await this.rbac.hasPermissions(
      userId,
      businessId,
      filter.branchId ?? null,
      ['appointment.read'],
    );
    const hasReadOwn = await this.rbac.hasPermissions(
      userId,
      businessId,
      filter.branchId ?? null,
      ['appointment.read_own'],
    );
    if (!hasReadAll && !hasReadOwn) {
      throw new ForbiddenException(
        'You do not have permission to view appointments.',
      );
    }

    const canReadSensitive = await this.rbac.hasPermissions(
      userId,
      businessId,
      filter.branchId ?? null,
      ['customer.sensitive_read'],
    );

    return this.db.withUserTransaction(userId, async (client) => {
      let scopedProviderId = filter.providerId ?? null;
      if (!hasReadAll && hasReadOwn) {
        const ownRes = await client.query<{ id: string }>(
          `SELECT pp.id FROM provider_profiles pp
           JOIN business_members bm ON bm.id = pp.member_id
           WHERE pp.business_id = $1 AND bm.user_id = $2 LIMIT 1`,
          [businessId, userId],
        );
        scopedProviderId = ownRes.rows[0]?.id ?? '00000000-0000-0000-0000-000000000000';
      }

      const res = await client.query<{
        id: string;
        business_id: string;
        branch_id: string;
        branch_name: string;
        provider_id: string;
        provider_name: string;
        service_id: string;
        service_name: string;
        customer_name: string;
        customer_phone: string | null;
        source: 'online' | 'reception' | 'phone' | 'waitlist';
        status: AppointmentStatus;
        starts_at: string;
        ends_at: string;
        reason: string | null;
        intake: Record<string, unknown>;
        price_minor: string;
        currency: string;
        payment_status: AppointmentPaymentStatus;
        payment_order_id: string | null;
        hold_expires_at: string | null;
        created_at: string;
      }>(
        `SELECT a.id, a.business_id, a.branch_id, br.name AS branch_name,
                a.provider_id, pp.display_name AS provider_name,
                a.service_id, sv.name AS service_name,
                bc.full_name AS customer_name, bc.phone AS customer_phone,
                a.source, a.status, a.starts_at::text, a.ends_at::text,
                a.reason, a.intake, a.price_minor::text, a.currency,
                a.payment_status, a.payment_order_id, a.hold_expires_at::text, a.created_at::text
         FROM appointments a
         JOIN business_branches br ON br.id = a.branch_id
         JOIN provider_profiles pp ON pp.id = a.provider_id
         JOIN services sv ON sv.id = a.service_id
         JOIN business_customers bc ON bc.id = a.business_customer_id
         WHERE a.business_id = $1
           AND ($2::uuid IS NULL OR a.branch_id = $2)
           AND ($3::uuid IS NULL OR a.provider_id = $3)
           AND ($4::text IS NULL OR a.status = $4)
           AND ($5::date IS NULL OR (a.starts_at AT TIME ZONE br.timezone)::date = $5::date)
         ORDER BY a.starts_at ASC
         LIMIT 100`,
        [
          businessId,
          filter.branchId ?? null,
          scopedProviderId,
          filter.status ?? null,
          filter.date ?? null,
        ],
      );

      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        branchId: r.branch_id,
        branchName: r.branch_name,
        providerId: r.provider_id,
        providerName: r.provider_name,
        serviceId: r.service_id,
        serviceName: r.service_name,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        source: r.source,
        status: r.status,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        reason: canReadSensitive ? r.reason : null,
        intake: canReadSensitive ? r.intake : {},
        priceMinor: Number(r.price_minor),
        currency: r.currency,
        paymentStatus: r.payment_status,
        paymentOrderId: r.payment_order_id,
        holdExpiresAt: r.hold_expires_at,
        createdAt: r.created_at,
      }));
    });
  }

  async transitionByStaff(
    userId: string,
    businessId: string,
    appointmentId: string,
    nextStatus: AppointmentStatus,
    reason?: string,
    expectedStatus?: AppointmentStatus,
  ) {
    let releasedSlot: {
      businessId: string;
      branchId: string;
      providerId: string;
      serviceId: string;
      releasedAppointmentId: string;
      startsAt: string;
      endsAt: string;
      priceMinor: number;
      currency: string;
    } | null = null;

    const result = await this.db.withUserTransaction(userId, async (client) => {
      const currRes = await client.query<{
        id: string;
        branch_id: string;
        provider_id: string;
        service_id: string;
        status: AppointmentStatus;
        starts_at: string;
        ends_at: string;
        price_minor: string;
        currency: string;
        customer_user_id: string | null;
      }>(
        `SELECT id, branch_id, provider_id, service_id, status, starts_at::text, ends_at::text,
                price_minor::text, currency, customer_user_id
         FROM appointments WHERE id = $1 AND business_id = $2 FOR UPDATE`,
        [appointmentId, businessId],
      );
      const curr = currRes.rows[0];
      if (!curr) {
        throw new NotFoundException('Appointment not found.');
      }

      const canManage = await this.rbac.hasPermissions(userId, businessId, curr.branch_id, [
        'appointment.manage',
      ], client);
      const canReadOwn = await this.rbac.hasPermissions(userId, businessId, curr.branch_id, [
        'appointment.read_own',
      ], client);
      if (!canManage && !canReadOwn) {
        throw new ForbiddenException(
          'You do not have permission to update appointments.',
        );
      }
  
      if (expectedStatus !== undefined && curr.status !== expectedStatus) {
        throw new ConflictException('Appointment changed. Refresh the schedule.');
      }

      const validNext: Partial<Record<AppointmentStatus,AppointmentStatus[]>> = {
        scheduled:['checked_in','no_show','cancelled'], checked_in:['in_progress','no_show','cancelled'], in_progress:['completed'],
      };
      if (!validNext[curr.status]?.includes(nextStatus)) throw new ConflictException('This appointment cannot move to that status.');
      if ((await client.query(`SELECT 1 FROM queue_entries WHERE appointment_id=$1 AND business_id=$2
          AND status IN ('waiting','called','skipped','in_service')`,[appointmentId,businessId])).rowCount)
        throw new ConflictException('Manage this visit from the live queue.');
      if (!canManage && canReadOwn) {
        const ownRes = await client.query<{ exists: boolean }>(
          `SELECT EXISTS(
             SELECT 1 FROM provider_profiles pp
             JOIN business_members bm ON bm.id = pp.member_id
             WHERE pp.id = $1 AND bm.user_id = $2
           ) AS exists`,
          [curr.provider_id, userId],
        );
        if (!ownRes.rows[0]?.exists) {
          throw new ForbiddenException(
            'Doctors can only update their own assigned appointments.',
          );
        }
      }

      await client.query(
        `UPDATE appointments
         SET status = $2,
             checked_in_at = CASE WHEN $2 = 'checked_in' THEN COALESCE(checked_in_at, now()) ELSE checked_in_at END,
             started_at = CASE WHEN $2 = 'in_progress' THEN COALESCE(started_at, now()) ELSE started_at END,
             completed_at = CASE WHEN $2 = 'completed' THEN COALESCE(completed_at, now()) ELSE completed_at END,
             cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END,
             cancelled_by = CASE WHEN $2 = 'cancelled' THEN $3 ELSE cancelled_by END,
             cancel_reason = CASE WHEN $2 = 'cancelled' THEN $4 ELSE cancel_reason END
         WHERE id = $1`,
        [appointmentId, nextStatus, userId, reason ?? null],
      );

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, from_status, to_status, actor_user_id, metadata)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [
          businessId,
          appointmentId,
          `status.${nextStatus}`,
          curr.status,
          nextStatus,
          userId,
          JSON.stringify({ reason: reason ?? null }),
        ],
      );

      if (nextStatus === 'cancelled') {
        await this.confirmCustomerAppointment(client, 'appointment.cancelled', {
          businessId, appointmentId, customerUserId: curr.customer_user_id, startsAt: curr.starts_at, reason,
        });

        releasedSlot = {
          businessId,
          branchId: curr.branch_id,
          providerId: curr.provider_id,
          serviceId: curr.service_id,
          releasedAppointmentId: curr.id,
          startsAt: curr.starts_at,
          endsAt: curr.ends_at,
          priceMinor: Number(curr.price_minor),
          currency: curr.currency,
        };
      }

      return this.fetchAppointmentDto(client, appointmentId);
    });

    if (releasedSlot) {
      await this.waitlist.handleReleasedSlot(releasedSlot);
    }
    return result;
  }

  async cancelByCustomer(
    userId: string,
    appointmentId: string,
    reason?: string,
  ) {
    let releasedSlot: {
      businessId: string;
      branchId: string;
      providerId: string;
      serviceId: string;
      releasedAppointmentId: string;
      startsAt: string;
      endsAt: string;
      priceMinor: number;
      currency: string;
    } | null = null;

    const dto = await this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        branch_id: string;
        provider_id: string;
        service_id: string;
        customer_user_id: string | null;
        status: AppointmentStatus;
        starts_at: string;
        ends_at: string;
        price_minor: string;
        currency: string;
        settings: { cancellationWindowMinutes?: number };
      }>(
        `SELECT a.id, a.business_id, a.branch_id, a.provider_id, a.service_id,
                a.customer_user_id, a.status, a.starts_at::text, a.ends_at::text,
                a.price_minor::text, a.currency, b.settings
         FROM appointments a
         JOIN businesses b ON b.id = a.business_id
         WHERE a.id = $1
         FOR UPDATE OF a`,
        [appointmentId],
      );
      const appt = res.rows[0];
      if (!appt || appt.customer_user_id !== userId) {
        throw new NotFoundException('Appointment not found.');
      }
      if (!['held', 'scheduled'].includes(appt.status)) {
        throw new ConflictException(
          `Cannot cancel an appointment with status "${appt.status}".`,
        );
      }

      const windowMins = Number(appt.settings?.cancellationWindowMinutes ?? 60);
      const minutesRemaining =
        (new Date(appt.starts_at).getTime() - Date.now()) / 60_000;
      if (minutesRemaining < windowMins && appt.status === 'scheduled') {
        throw new BadRequestException(
          `Online cancellation closes ${windowMins} minutes before the appointment.`,
        );
      }

      await client.query(
        `UPDATE appointments
         SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3
         WHERE id = $1`,
        [appointmentId, userId, reason ?? 'Cancelled by customer'],
      );

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, from_status, to_status, actor_user_id)
         VALUES ($1,$2,'cancelled',$3,'cancelled',$4)`,
        [appt.business_id, appointmentId, appt.status, userId],
      );

      await this.confirmCustomerAppointment(client, 'appointment.cancelled', {
        businessId: appt.business_id, appointmentId, customerUserId: userId, startsAt: appt.starts_at, reason,
      });

      if (appt.status === 'scheduled') {
        releasedSlot = {
          businessId: appt.business_id,
          branchId: appt.branch_id,
          providerId: appt.provider_id,
          serviceId: appt.service_id,
          releasedAppointmentId: appt.id,
          startsAt: appt.starts_at,
          endsAt: appt.ends_at,
          priceMinor: Number(appt.price_minor),
          currency: appt.currency,
        };
      }

      return this.fetchAppointmentDto(client, appointmentId);
    });

    if (releasedSlot) {
      await this.waitlist.handleReleasedSlot(releasedSlot);
    }
    return dto;
  }

  async createByStaff(
    userId: string,
    businessId: string,
    input: {
      branchId: string;
      providerId: string;
      serviceId: string;
      startsAt: string;
      customerName: string;
      customerPhone: string;
      source?: 'reception' | 'phone';
      reason?: string;
      intake?: Record<string, unknown>;
    },
  ): Promise<AppointmentDto> {
    await this.rbac.assertPermissions(userId, businessId, input.branchId, [
      'appointment.manage',
    ]);
    const startDate = new Date(input.startsAt);
    if (Number.isNaN(startDate.getTime())) {
      throw new BadRequestException('Invalid startsAt timestamp.');
    }
    if (!input.customerName?.trim() || !input.customerPhone?.trim()) {
      throw new BadRequestException('Customer name and phone are required.');
    }

    return this.db.withUserTransaction(userId, async (client) => {
      await client.query(`SELECT app.expire_stale_holds($1)`, [input.providerId]);

      const hospital = (await client.query(`SELECT br.timezone FROM business_branches br JOIN businesses b ON b.id=br.business_id
        JOIN provider_profiles p ON p.business_id=b.id WHERE br.id=$1 AND b.id=$2 AND p.id=$3 AND b.category_code='hospital'
        FOR UPDATE OF p`,[input.branchId,businessId,input.providerId])).rows[0];
      await this.planLimits.assertWithinLimit(client,businessId,'bookings_per_month');
      if (hospital) {
        const date = new Intl.DateTimeFormat('sv-SE',{timeZone:hospital.timezone}).format(startDate);
        const { slots } = await this.scheduling.getProviderSlots({
          providerId:input.providerId, branchId:input.branchId, serviceId:input.serviceId, date, includeWalkinReserved:true,
        },client);
        if (!slots.some(slot=>slot.available && Date.parse(slot.startsAt)===startDate.getTime()))
          throw new ConflictException('This slot is no longer available. Choose another time.');
      }

      const svcRes = await client.query<{
        duration_minutes: number;
        buffer_before_minutes: number;
        buffer_after_minutes: number;
        price_minor: string;
        currency: string;
      }>(
        `SELECT COALESCE(ps.duration_override_minutes, s.duration_minutes) AS duration_minutes,
                s.buffer_before_minutes, s.buffer_after_minutes,
                COALESCE(ps.price_override_minor, sb.price_override_minor, s.price_minor)::text AS price_minor,
                s.currency
         FROM services s
         LEFT JOIN service_branches sb ON sb.service_id = s.id AND sb.branch_id = $2
         LEFT JOIN provider_services ps ON ps.service_id = s.id AND ps.provider_id = $3
         WHERE s.id = $1 AND s.business_id = $4 AND s.is_active = true
           AND (sb.branch_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM service_branches x WHERE x.service_id=s.id))
           AND (ps.provider_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM provider_services x WHERE x.provider_id=$3))
           AND EXISTS (SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
             JOIN business_branches br ON br.id=pb.branch_id WHERE p.business_id=$4 AND p.id=$3 AND pb.branch_id=$2
             AND p.is_bookable AND p.status='active' AND br.status='active')`,
        [input.serviceId, input.branchId, input.providerId, businessId],
      );
      const svc = svcRes.rows[0];
      if (!svc) {
        throw new NotFoundException('Service not found.');
      }

      const endsAt = new Date(
        startDate.getTime() + svc.duration_minutes * 60_000,
      );
      await this.checkHours(client,businessId,input.branchId,startDate,endsAt);
      const blockStarts = new Date(
        startDate.getTime() - svc.buffer_before_minutes * 60_000,
      );
      const blockEnds = new Date(
        endsAt.getTime() + svc.buffer_after_minutes * 60_000,
      );
      await this.checkTrainerClass(client, input.providerId, blockStarts, blockEnds);

      const userMatch = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE phone = $1 LIMIT 1`,
        [input.customerPhone.trim()],
      );
      const matchedUserId = userMatch.rows[0]?.id ?? null;

      const bcRes = await client.query<{ id: string }>(
        `INSERT INTO business_customers (business_id, user_id, full_name, phone, last_seen_at)
         VALUES ($1,$2,$3,$4,now())
         ON CONFLICT (business_id, phone) WHERE phone IS NOT NULL
         DO UPDATE SET last_seen_at = now()
         WHERE lower(trim(business_customers.full_name)) = lower(trim(EXCLUDED.full_name))
         RETURNING id`,
        [
          businessId,
          matchedUserId,
          input.customerName.trim(),
          input.customerPhone.trim(),
        ],
      );

      if (!bcRes.rowCount) throw new ConflictException('This phone belongs to a different patient. Check the patient directory.');
      const apptRes = await client.query<{ id: string }>(
        `INSERT INTO appointments (
           business_id, branch_id, provider_id, service_id, business_customer_id,
           customer_user_id, booked_by_user_id, source, status,
           starts_at, ends_at, buffer_before_minutes, buffer_after_minutes,
           block_starts_at, block_ends_at, reason, intake,
           price_minor, currency, payment_status
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,'scheduled',
           $9::timestamptz,$10::timestamptz,$11,$12,
           $13::timestamptz,$14::timestamptz,$15,$16::jsonb,
           $17,$18,'pay_at_location'
         ) RETURNING id`,
        [
          businessId,
          input.branchId,
          input.providerId,
          input.serviceId,
          bcRes.rows[0].id,
          matchedUserId,
          userId,
          input.source ?? 'reception',
          startDate.toISOString(),
          endsAt.toISOString(),
          svc.buffer_before_minutes,
          svc.buffer_after_minutes,
          blockStarts.toISOString(),
          blockEnds.toISOString(),
          input.reason ?? null,
          JSON.stringify(input.intake ?? {}),
          Number(svc.price_minor),
          svc.currency,
        ],
      );
      const appointmentId = apptRes.rows[0].id;

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, to_status, actor_user_id)
         VALUES ($1,$2,'booked','scheduled',$3)`,
        [businessId, appointmentId, userId],
      );

      return this.fetchAppointmentDto(client, appointmentId);
    });
  }

  async rescheduleByCustomer(
    userId: string,
    appointmentId: string,
    newStartsAt: string,
  ): Promise<AppointmentDto> {
    const newStart = new Date(newStartsAt);
    if (Number.isNaN(newStart.getTime()) || newStart.getTime() <= Date.now()) {
      throw new BadRequestException('Please choose a valid future time slot.');
    }

    let releasedSlot: {
      businessId: string;
      branchId: string;
      providerId: string;
      serviceId: string;
      releasedAppointmentId: string;
      startsAt: string;
      endsAt: string;
      priceMinor: number;
      currency: string;
    } | null = null;

    const dto = await this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        branch_id: string;
        provider_id: string;
        service_id: string;
        resource_id: string | null;
        business_customer_id: string;
        customer_user_id: string | null;
        dependent_id: string | null;
        status: AppointmentStatus;
        starts_at: string;
        ends_at: string;
        buffer_before_minutes: number;
        buffer_after_minutes: number;
        reason: string | null;
        intake: Record<string, unknown>;
        price_minor: string;
        currency: string;
        payment_status: AppointmentPaymentStatus;
        payment_order_id: string | null;
        settings: { cancellationWindowMinutes?: number };
      }>(
        `SELECT a.*, b.settings
         FROM appointments a
         JOIN businesses b ON b.id = a.business_id
         WHERE a.id = $1 FOR UPDATE OF a`,
        [appointmentId],
      );
      const old = res.rows[0];
      if (!old || old.customer_user_id !== userId) {
        throw new NotFoundException('Appointment not found.');
      }
      if (old.status !== 'scheduled') {
        throw new ConflictException(
          `Only scheduled appointments can be rescheduled (current: ${old.status}).`,
        );
      }

      const windowMins = Number(old.settings?.cancellationWindowMinutes ?? 60);
      if ((new Date(old.starts_at).getTime() - Date.now()) / 60_000 < windowMins) {
        throw new BadRequestException(
          `Rescheduling closes ${windowMins} minutes before the appointment.`,
        );
      }

      await client.query(`SELECT app.expire_stale_holds($1)`, [old.provider_id]);

      const durationMs =
        new Date(old.ends_at).getTime() - new Date(old.starts_at).getTime();
      const newEnd = new Date(newStart.getTime() + durationMs);
      const blockStarts = new Date(
        newStart.getTime() - old.buffer_before_minutes * 60_000,
      );
      const blockEnds = new Date(
        newEnd.getTime() + old.buffer_after_minutes * 60_000,
      );
      await this.checkTrainerClass(client, old.provider_id, blockStarts, blockEnds);

      await client.query(
        `UPDATE appointments SET status = 'rescheduled' WHERE id = $1`,
        [old.id],
      );

      const salon = (await client.query(`SELECT br.timezone FROM businesses b JOIN business_branches br ON br.business_id=b.id
        WHERE b.category_code='salon' AND b.id=$1 AND br.id=$2`,[old.business_id,old.branch_id])).rows[0];
      if (salon) {
        const lines = await client.query<{service_id:string}>(
          'SELECT service_id FROM appointment_services WHERE appointment_id=$1 ORDER BY position',[old.id]);
        const date = new Intl.DateTimeFormat('sv-SE',{timeZone:salon.timezone}).format(newStart);
        const availability = await this.scheduling.getProviderSlots({
          providerId:old.provider_id,branchId:old.branch_id,date,resourceId:old.resource_id??undefined,
          serviceIds:lines.rows.length ? lines.rows.map(line=>line.service_id) : [old.service_id],
        },client);
        if (!availability.slots.some(slot=>slot.available && Date.parse(slot.startsAt)===newStart.getTime() && Date.parse(slot.endsAt)===newEnd.getTime()))
          throw new ConflictException('Choose an available slot for these salon services.');
      }
      const newRes = await client.query<{ id: string }>(
        `INSERT INTO appointments (
           business_id, branch_id, provider_id, service_id, business_customer_id,
           customer_user_id, dependent_id, booked_by_user_id, source, status,
           starts_at, ends_at, buffer_before_minutes, buffer_after_minutes,
           block_starts_at, block_ends_at, reason, intake,
           price_minor, currency, payment_status, payment_order_id, rescheduled_from_id, resource_id
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,'online','scheduled',
           $9::timestamptz,$10::timestamptz,$11,$12,
           $13::timestamptz,$14::timestamptz,$15,$16::jsonb,
           $17,$18,$19,$20,$21,$22
         ) RETURNING id`,
        [
          old.business_id,
          old.branch_id,
          old.provider_id,
          old.service_id,
          old.business_customer_id,
          userId,
          old.dependent_id,
          userId,
          newStart.toISOString(),
          newEnd.toISOString(),
          old.buffer_before_minutes,
          old.buffer_after_minutes,
          blockStarts.toISOString(),
          blockEnds.toISOString(),
          old.reason,
          JSON.stringify(old.intake ?? {}),
          Number(old.price_minor),
          old.currency,
          old.payment_status,
          old.payment_order_id,
          old.id,old.resource_id,
        ],
      );
      const newApptId = newRes.rows[0].id;
      await client.query(`INSERT INTO appointment_services
          (business_id,appointment_id,service_id,name_snapshot,duration_minutes,price_minor,position)
        SELECT business_id,$1,service_id,name_snapshot,duration_minutes,price_minor,position
        FROM appointment_services WHERE appointment_id=$2 AND business_id=$3`,[newApptId,old.id,old.business_id]);

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, from_status, to_status, actor_user_id, metadata)
         VALUES ($1,$2,'rescheduled','scheduled','rescheduled',$3,$4::jsonb)`,
        [
          old.business_id,
          old.id,
          userId,
          JSON.stringify({ rescheduledToId: newApptId }),
        ],
      );

      await this.confirmCustomerAppointment(client, 'appointment.rescheduled', {
        businessId: old.business_id, appointmentId: newApptId, customerUserId: userId, startsAt: newStart.toISOString(),
      });
      releasedSlot = {
        businessId: old.business_id,
        branchId: old.branch_id,
        providerId: old.provider_id,
        serviceId: old.service_id,
        releasedAppointmentId: old.id,
        startsAt: old.starts_at,
        endsAt: old.ends_at,
        priceMinor: Number(old.price_minor),
        currency: old.currency,
      };

      return this.fetchAppointmentDto(client, newApptId);
    });

    if (releasedSlot) {
      await this.waitlist.handleReleasedSlot(releasedSlot);
    }
    return dto;
  }

  async submitReview(
    userId: string,
    appointmentId: string,
    rating: number,
    comment?: string,
  ) {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be an integer between 1 and 5.');
    }

    return this.db.withUserTransaction(userId, async (client) => {
      const apptRes = await client.query<{
        id: string;
        business_id: string;
        provider_id: string;
        customer_user_id: string | null;
        status: AppointmentStatus;
      }>(
        `SELECT id, business_id, provider_id, customer_user_id, status
         FROM appointments WHERE id = $1`,
        [appointmentId],
      );
      const appt = apptRes.rows[0];
      if (!appt || appt.customer_user_id !== userId) {
        throw new NotFoundException('Appointment not found.');
      }
      if (appt.status !== 'completed') {
        throw new ConflictException(
          'Reviews can only be submitted after a completed appointment.',
        );
      }

      const revRes = await client.query<{ id: string }>(
        `INSERT INTO reviews (
           business_id, customer_user_id, provider_id, appointment_id, rating, comment, is_verified, status
         ) VALUES ($1,$2,$3,$4,$5,$6,true,'published')
         RETURNING id`,
        [
          appt.business_id,
          userId,
          appt.provider_id,
          appt.id,
          rating,
          comment?.trim() ?? null,
        ],
      );

      // Recompute aggregate ratings on business and provider
      await client.query(
        `UPDATE businesses b
         SET rating_avg = sub.avg_r, rating_count = sub.cnt
         FROM (
           SELECT ROUND(AVG(rating)::numeric, 2) AS avg_r, count(*)::int AS cnt
           FROM reviews WHERE business_id = $1 AND status = 'published'
         ) sub
         WHERE b.id = $1`,
        [appt.business_id],
      );
      await client.query(
        `UPDATE provider_profiles p
         SET rating_avg = sub.avg_r, rating_count = sub.cnt
         FROM (
           SELECT ROUND(AVG(rating)::numeric, 2) AS avg_r, count(*)::int AS cnt
           FROM reviews WHERE provider_id = $1 AND status = 'published'
         ) sub
         WHERE p.id = $1`,
        [appt.provider_id],
      );

      return { id: revRes.rows[0].id, rating, comment: comment ?? null };
    });
  }

  private async fetchAppointmentDto(
    client: import('pg').PoolClient,
    appointmentId: string,
  ): Promise<AppointmentDto> {
      const res = await client.query<{
      id: string;
      business_id: string;
      business_name: string;
      business_slug: string;
      branch_id: string;
      branch_name: string;
      provider_id: string;
      provider_name: string;
      service_id: string;
      service_name: string;
      resource_id: string | null;
      customer_name: string;
      customer_phone: string | null;
      source: 'online' | 'reception' | 'phone' | 'waitlist';
      status: AppointmentStatus;
      starts_at: string;
      ends_at: string;
      reason: string | null;
      intake: Record<string, unknown>;
      price_minor: string;
      currency: string;
      payment_status: AppointmentPaymentStatus;
      payment_order_id: string | null;
      hold_expires_at: string | null;
      created_at: string;
      services: Array<{
        serviceId: string;
        name: string;
        durationMinutes: number;
        priceMinor: number;
        position: number;
      }>;
    }>(
      `SELECT a.id, a.business_id, b.name AS business_name, b.slug AS business_slug,
              a.branch_id, br.name AS branch_name,
              a.provider_id, pp.display_name AS provider_name,
              a.service_id, sv.name AS service_name, a.resource_id,
              bc.full_name AS customer_name, bc.phone AS customer_phone,
              a.source, a.status, a.starts_at::text, a.ends_at::text,
              a.reason, a.intake, a.price_minor::text, a.currency,
              a.payment_status, a.payment_order_id, a.hold_expires_at::text, a.created_at::text,
              COALESCE(
                (SELECT json_agg(
                   json_build_object(
                     'serviceId', aps.service_id,
                     'name', aps.name_snapshot,
                     'durationMinutes', aps.duration_minutes,
                     'priceMinor', aps.price_minor,
                     'position', aps.position
                   ) ORDER BY aps.position ASC
                 ) FROM appointment_services aps WHERE aps.appointment_id = a.id),
                '[]'
              ) AS services
       FROM appointments a
       JOIN businesses b ON b.id = a.business_id
       JOIN business_branches br ON br.id = a.branch_id
       JOIN provider_profiles pp ON pp.id = a.provider_id
       JOIN services sv ON sv.id = a.service_id
       JOIN business_customers bc ON bc.id = a.business_customer_id
       WHERE a.id = $1`,
      [appointmentId],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      businessId: r.business_id,
      businessName: r.business_name,
      businessSlug: r.business_slug,
      branchId: r.branch_id,
      branchName: r.branch_name,
      providerId: r.provider_id,
      providerName: r.provider_name,
      serviceId: r.service_id,
      serviceName: r.service_name,
      resourceId: r.resource_id,
      services: r.services,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      source: r.source,
      status: r.status,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      reason: r.reason,
      intake: r.intake,
      priceMinor: Number(r.price_minor),
      currency: r.currency,
      paymentStatus: r.payment_status,
      paymentOrderId: r.payment_order_id,
      holdExpiresAt: r.hold_expires_at,
      createdAt: r.created_at,
    };
  }
}

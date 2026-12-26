import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AvailableSlotDto } from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';
import {
  aggregateServiceLines,
  calculateAvailableSlots,
  zonedWallTimeToUtcMs,
} from './slot-calculator';

@Injectable()
export class SchedulingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  async getProviderSlots(params: {
    providerId: string;
    branchId: string;
    serviceId?: string;
    serviceIds?: string[];
    resourceId?: string;
    date: string;
    includeWalkinReserved?: boolean;
  }, transaction?: PoolClient): Promise<{
    timezone: string;
    combinedDurationMinutes: number;
    totalPriceMinor: number;
    slots: AvailableSlotDto[];
  }> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
      throw new BadRequestException('date must be in YYYY-MM-DD format.');
    }

    const requestedIds = (
      params.serviceIds && params.serviceIds.length > 0
        ? params.serviceIds
        : params.serviceId
          ? [params.serviceId]
          : []
    ).filter(Boolean);

    if (requestedIds.length === 0) {
      throw new BadRequestException('At least one serviceId is required.');
    }

    const calculate = async (client: PoolClient) => {
      // Clean expired holds first so freed slots are immediately visible
      await client.query(`SELECT app.expire_stale_holds($1)`, [params.providerId]);

      const branchRes = await client.query<{
        business_id: string;
        timezone: string;
        operating_hours: Record<string,[string,string][]>;
        custom_schedule: boolean;
      }>(
        `SELECT business_id, timezone, operating_hours,
          EXISTS(SELECT 1 FROM availability_rules WHERE branch_id=$1 AND provider_id=$2) AS custom_schedule
          FROM business_branches br WHERE id = $1 AND status = 'active'
            AND ($3::boolean OR EXISTS (SELECT 1 FROM businesses b WHERE b.id=br.business_id
              AND b.status='approved' AND b.deleted_at IS NULL AND b.settings->>'websitePublished' IS DISTINCT FROM 'false'))`,
        [params.branchId,params.providerId,Boolean(transaction)],
      );
      const branch = branchRes.rows[0];
      if (!branch) {
        throw new NotFoundException('Branch not found.');
      }

      if (params.resourceId && !(await client.query(
        'SELECT 1 FROM resources WHERE id=$1 AND branch_id=$2 AND is_active',
        [params.resourceId,params.branchId])).rowCount) throw new NotFoundException('Resource unavailable at this branch.');
      const svcRes = await client.query<{
        id: string;
        name: string;
        duration_minutes: number;
        buffer_before_minutes: number;
        buffer_after_minutes: number;
        price_minor: string;
        has_skill: boolean;
      }>(
        `SELECT s.id, s.name,
                COALESCE(ps.duration_override_minutes, s.duration_minutes) AS duration_minutes,
                s.buffer_before_minutes, s.buffer_after_minutes,
                COALESCE(ps.price_override_minor, sb.price_override_minor, s.price_minor)::text AS price_minor,
                (ps.provider_id IS NOT NULL) AS has_skill
         FROM services s
         LEFT JOIN service_branches sb ON sb.service_id = s.id AND sb.branch_id = $2
         LEFT JOIN provider_services ps ON ps.service_id = s.id AND ps.provider_id = $3
         WHERE s.id = ANY($1::uuid[]) AND s.business_id = $4 AND s.is_active = true
           AND (sb.branch_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM service_branches x WHERE x.service_id=s.id))
           AND EXISTS (SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
             JOIN business_branches br ON br.id=pb.branch_id WHERE p.business_id=$4 AND p.id=$3 AND pb.branch_id=$2
             AND p.is_bookable AND p.status='active' AND br.status='active')`,
        [requestedIds, params.branchId, params.providerId, branch.business_id],
      );

      if (svcRes.rows.length !== new Set(requestedIds).size) {
        throw new NotFoundException('One or more selected services were not found.');
      }

      // If this provider has explicit skill assignments, require all requested services to match
      const providerSkillCountRes = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM provider_services WHERE provider_id = $1`,
        [params.providerId],
      );
      if (Number(providerSkillCountRes.rows[0]?.cnt ?? 0) > 0) {
        const missingSkill = svcRes.rows.find((r) => !r.has_skill);
        if (missingSkill) {
          throw new BadRequestException(
            `Selected provider is not assigned to perform "${missingSkill.name}".`,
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
        };
      });
      const aggregated = aggregateServiceLines(orderedLines);

      // Compute ISO day_of_week (1=Mon .. 7=Sun) in branch local date
      const [y, m, d] = params.date.split('-').map(Number);
      const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const isoDow = utcDay === 0 ? 7 : utcDay;

      const rulesRes = await client.query<{
        start_time: string;
        end_time: string;
        slot_minutes: number;
        walkin_reserved_slots: number;
      }>(
        `SELECT start_time::text, end_time::text, slot_minutes, walkin_reserved_slots
         FROM availability_rules
         WHERE provider_id = $1
           AND branch_id = $2
           AND day_of_week = $3
           AND is_active = true
           AND valid_from <= $4::date
           AND (valid_to IS NULL OR valid_to >= $4::date)
         ORDER BY start_time ASC`,
        [params.providerId, params.branchId, isoDow, params.date],
      );

      const dayStartMs = zonedWallTimeToUtcMs(
        params.date,
        '00:00:00',
        branch.timezone,
      );
      const dayEndMs = dayStartMs + 24 * 60 * 60_000;
      const dayStartIso = new Date(dayStartMs - 12 * 3600_000).toISOString();
      const dayEndIso = new Date(dayEndMs + 12 * 3600_000).toISOString();

      const excRes = await client.query<{
          kind: 'leave' | 'holiday' | 'break' | 'blocked' | 'extra_hours';
          starts: string;
          ends: string;
        }>(
          `SELECT kind, lower(period)::text AS starts, upper(period)::text AS ends
           FROM availability_exceptions
           WHERE business_id = $1
             AND (
               (provider_id = $2 AND (branch_id IS NULL OR branch_id = $3))
               OR ($6::uuid IS NOT NULL AND resource_id = $6)
               OR (provider_id IS NULL AND resource_id IS NULL AND branch_id = $3)
             )
             AND period && tstzrange($4::timestamptz, $5::timestamptz, '[)')`,
          [
            branch.business_id,
            params.providerId,
            params.branchId,
            dayStartIso,
            dayEndIso,
            params.resourceId ?? null,
          ],
        );
      const apptRes = await client.query<{ block_starts_at: string; block_ends_at: string }>(
          `SELECT block_starts_at::text, block_ends_at::text
           FROM appointments
           WHERE provider_id = $1
             AND status IN ('held','scheduled','checked_in','in_progress')
             AND block_range && tstzrange($2::timestamptz, $3::timestamptz, '[)')
           UNION ALL
           SELECT starts_at::text, ends_at::text FROM class_sessions
           WHERE trainer_provider_id=$1 AND status='scheduled'
             AND tstzrange(starts_at,ends_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)')`,
          [params.providerId, dayStartIso, dayEndIso],
        );
      const resourceApptRes = params.resourceId
          ? await client.query<{ block_starts_at: string; block_ends_at: string }>(
              `SELECT block_starts_at::text, block_ends_at::text
               FROM appointments
               WHERE resource_id = $1
                 AND status IN ('held','scheduled','checked_in','in_progress')
                 AND block_range && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
              [params.resourceId, dayStartIso, dayEndIso],
            )
          : { rows: [] };

      const hours = branch.operating_hours;
      const windows = hours[['sun','mon','tue','wed','thu','fri','sat'][utcDay]] ?? [];
      const rules = branch.custom_schedule ? rulesRes.rows : windows.map(([start_time,end_time]) => ({
        start_time, end_time, slot_minutes: 30, walkin_reserved_slots: 0,
      }));
      const slots = calculateAvailableSlots({
        date: params.date,
        timezone: branch.timezone,
        rules: rules.map((r) => ({
          startTime: r.start_time,
          endTime: r.end_time,
          slotMinutes: r.slot_minutes,
          walkinReservedSlots: r.walkin_reserved_slots,
        })),
        exceptions: excRes.rows.map((e) => ({
          kind: e.kind,
          startMs: new Date(e.starts).getTime(),
          endMs: new Date(e.ends).getTime(),
        })),
        bookedBlocks: apptRes.rows.map((a) => ({
          startMs: new Date(a.block_starts_at).getTime(),
          endMs: new Date(a.block_ends_at).getTime(),
        })),
        resourceBookedBlocks: resourceApptRes.rows.map((a) => ({
          startMs: new Date(a.block_starts_at).getTime(),
          endMs: new Date(a.block_ends_at).getTime(),
        })),
        serviceDurationMinutes: aggregated.totalDurationMinutes,
        bufferBeforeMinutes: aggregated.bufferBeforeMinutes,
        bufferAfterMinutes: aggregated.bufferAfterMinutes,
        includeWalkinReserved: params.includeWalkinReserved ?? false,
      });

      return {
        timezone: branch.timezone,
        combinedDurationMinutes: aggregated.totalDurationMinutes,
        totalPriceMinor: aggregated.totalPriceMinor,
        slots: !Object.keys(hours).length ? slots : slots.filter(slot =>
          windows.some(([open,close]) => Date.parse(slot.startsAt) >= zonedWallTimeToUtcMs(params.date,open,branch.timezone)
            && Date.parse(slot.endsAt) <= zonedWallTimeToUtcMs(params.date,close,branch.timezone))),
      };
    };
    return transaction ? calculate(transaction) : this.db.withServiceTransaction(calculate);
  }

  async getProviderSchedule(
    userId: string,
    businessId: string,
    providerId: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const [rulesRes, exceptionsRes] = await Promise.all([
        client.query(
          `SELECT r.id, r.branch_id, br.name AS branch_name, r.day_of_week,
                  r.start_time::text, r.end_time::text, r.slot_minutes, r.walkin_reserved_slots, r.is_active
           FROM availability_rules r
           JOIN business_branches br ON br.id = r.branch_id
           WHERE r.business_id = $1 AND r.provider_id = $2
           ORDER BY r.day_of_week ASC, r.start_time ASC`,
          [businessId, providerId],
        ),
        client.query(
          `SELECT id, branch_id, kind, lower(period)::text AS starts_at, upper(period)::text AS ends_at, reason
           FROM availability_exceptions
           WHERE business_id = $1 AND provider_id = $2 AND upper(period) > now() - interval '7 days'
           ORDER BY lower(period) ASC`,
          [businessId, providerId],
        ),
      ]);

      return {
        rules: rulesRes.rows,
        exceptions: exceptionsRes.rows,
      };
    });
  }

  async upsertAvailabilityRule(
    userId: string,
    businessId: string,
    providerId: string,
    input: {
      branchId: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      slotMinutes: number;
      walkinReservedSlots?: number;
    },
  ) {
    await this.assertSchedulePermission(userId, businessId, input.branchId, providerId);

    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO availability_rules (
           business_id, branch_id, provider_id, day_of_week,
           start_time, end_time, slot_minutes, walkin_reserved_slots
         ) VALUES ($1,$2,$3,$4,$5::time,$6::time,$7,$8)
         RETURNING id, branch_id, day_of_week, start_time::text, end_time::text, slot_minutes, walkin_reserved_slots`,
        [
          businessId,
          input.branchId,
          providerId,
          input.dayOfWeek,
          input.startTime,
          input.endTime,
          input.slotMinutes,
          input.walkinReservedSlots ?? 0,
        ],
      );
      return res.rows[0];
    });
  }

  async createAvailabilityException(
    userId: string,
    businessId: string,
    providerId: string,
    input: {
      branchId?: string;
      kind: 'leave' | 'holiday' | 'break' | 'blocked' | 'extra_hours';
      startsAt: string;
      endsAt: string;
      reason?: string;
    },
  ) {
    await this.assertSchedulePermission(
      userId,
      businessId,
      input.branchId ?? null,
      providerId,
    );

    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO availability_exceptions (
           business_id, branch_id, provider_id, kind, period, reason, created_by
         ) VALUES ($1,$2,$3,$4,tstzrange($5::timestamptz, $6::timestamptz, '[)'),$7,$8)
         RETURNING id, kind, lower(period)::text AS starts_at, upper(period)::text AS ends_at, reason`,
        [
          businessId,
          input.branchId ?? null,
          providerId,
          input.kind,
          input.startsAt,
          input.endsAt,
          input.reason ?? null,
          userId,
        ],
      );

      // Identify impacted scheduled appointments when blocking capacity
      let impactedAppointments: Array<{ id: string; starts_at: string }> = [];
      if (input.kind !== 'extra_hours') {
        const impRes = await client.query<{ id: string; starts_at: string }>(
          `SELECT id, starts_at::text
           FROM appointments
           WHERE business_id = $1
             AND provider_id = $2
             AND status IN ('held','scheduled')
             AND block_range && tstzrange($3::timestamptz, $4::timestamptz, '[)')`,
          [businessId, providerId, input.startsAt, input.endsAt],
        );
        impactedAppointments = impRes.rows;
      }

      return {
        exception: res.rows[0],
        impactedAppointments,
      };
    });
  }

  private async assertSchedulePermission(
    userId: string,
    businessId: string,
    branchId: string | null,
    providerId: string,
  ): Promise<void> {
    const canManageAll = await this.rbac.hasPermissions(
      userId,
      businessId,
      branchId,
      ['schedule.manage'],
    );
    if (canManageAll) return;

    const canManageOwn = await this.rbac.hasPermissions(
      userId,
      businessId,
      branchId,
      ['schedule.manage_own'],
    );
    if (canManageOwn) {
      const ownRes = await this.db.withServiceTransaction((client) =>
        client.query<{ exists: boolean }>(
          `SELECT EXISTS(
             SELECT 1 FROM provider_profiles pp
             JOIN business_members bm ON bm.id = pp.member_id
             WHERE pp.id = $1 AND pp.business_id = $2 AND bm.user_id = $3
           ) AS exists`,
          [providerId, businessId, userId],
        ),
      );
      if (ownRes.rows[0]?.exists) return;
    }

    throw new ForbiddenException(
      'You do not have permission to edit this provider schedule.',
    );
  }
}

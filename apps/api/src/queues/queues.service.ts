import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PRIORITY_RANK_MAP,
  type PublicQueueTrackerDto,
  type QueueEntryDto,
  type QueueEntryStatus,
  type QueuePriority,
  type QueueSessionDto,
  type QueueSessionStatus,
} from '@turno/shared';
import type { PoolClient } from 'pg';
import { AuthService } from '../auth/auth.service';
import { generateOpaqueToken, sha256Buffer } from '../auth/crypto.util';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';
import { WaitlistAllocatorService } from './waitlist-allocator.service';

@Injectable()
export class QueuesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly auth: AuthService,
    private readonly waitlist: WaitlistAllocatorService,
  ) {}

  // Lock the session before its entries so allocation, recall and call-next serialize.
  private async sessionFor(client: PoolClient, userId: string, businessId: string,
    id: string, mode: 'session'|'entry'|'read'|'priority' = 'session') {
    const byEntry = mode === 'entry' || mode === 'priority';
    const { rows } = await client.query<{
      id:string; branch_id:string; status:QueueSessionStatus; now_serving_entry_id:string|null;
    }>(`SELECT qs.id,qs.branch_id,qs.status,qs.now_serving_entry_id FROM queue_sessions qs
      WHERE qs.business_id=$1 AND qs.id=${byEntry ? '(SELECT queue_session_id FROM queue_entries WHERE id=$2 AND business_id=$1)' : '$2'}
      ${mode === 'read' ? '' : 'FOR UPDATE'}`,[businessId,id]);
    const session = rows[0];
    if (!session) throw new NotFoundException('Queue not found.');
    const permission = mode === 'read' ? 'queue.read' : mode === 'priority' ? 'queue.override' : 'queue.manage';
    if (!await this.rbac.hasPermissions(userId,businessId,session.branch_id,[permission],client))
      throw new NotFoundException('Queue not found.');
    return session;
  }

  async listSessions(
    userId: string,
    businessId: string,
    date?: string,
    branchId?: string,
  ): Promise<QueueSessionDto[]> {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        branch_id: string;
        branch_name: string;
        department_id: string | null;
        department_name: string | null;
        provider_id: string | null;
        provider_name: string | null;
        session_date: string;
        status: QueueSessionStatus;
        token_prefix: string;
        last_token_number: number;
        avg_service_minutes: number;
        walkin_capacity: number | null;
        now_serving_entry_id: string | null;
        now_serving_token_label: string | null;
        delay_minutes: number;
      }>(
        `SELECT qs.id, qs.business_id, qs.branch_id, br.name AS branch_name,
                qs.department_id, d.name AS department_name,
                qs.provider_id, pp.display_name AS provider_name,
                qs.session_date::text, qs.status, qs.token_prefix, qs.last_token_number,
                qs.avg_service_minutes, qs.walkin_capacity, qs.now_serving_entry_id,
                qe.token_label AS now_serving_token_label, qs.delay_minutes
         FROM queue_sessions qs
         JOIN business_branches br ON br.id = qs.branch_id
         LEFT JOIN departments d ON d.id = qs.department_id
         LEFT JOIN provider_profiles pp ON pp.id = qs.provider_id
         LEFT JOIN queue_entries qe ON qe.id = qs.now_serving_entry_id
         WHERE qs.business_id = $1
           AND ($2::date IS NULL OR qs.session_date = $2::date)
           AND ($3::uuid IS NULL OR qs.branch_id=$3)
         ORDER BY qs.session_date DESC, qs.created_at ASC
         LIMIT CASE WHEN $2::date IS NULL THEN 50 ELSE NULL END`,
        [businessId, date ?? null, branchId ?? null],
      );

      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        branchId: r.branch_id,
        branchName: r.branch_name,
        departmentId: r.department_id,
        departmentName: r.department_name,
        providerId: r.provider_id,
        providerName: r.provider_name,
        sessionDate: r.session_date,
        status: r.status,
        tokenPrefix: r.token_prefix,
        lastTokenNumber: r.last_token_number,
        avgServiceMinutes: r.avg_service_minutes,
        walkinCapacity: r.walkin_capacity,
        nowServingEntryId: r.now_serving_entry_id,
        nowServingTokenLabel: r.now_serving_token_label,
        delayMinutes: r.delay_minutes,
      }));
    });
  }

  async createSession(
    userId: string,
    businessId: string,
    input: {
      branchId: string;
      departmentId?: string;
      providerId?: string;
      sessionDate?: string;
      tokenPrefix?: string;
      avgServiceMinutes?: number;
      walkinCapacity?: number;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      if (!/^[A-Z0-9]{1,6}$/.test(input.tokenPrefix ?? 'Q') ||
          !Number.isInteger(input.avgServiceMinutes ?? 12) || (input.avgServiceMinutes ?? 12)<1 ||
          (input.walkinCapacity != null && (!Number.isInteger(input.walkinCapacity) || input.walkinCapacity<1)))
        throw new BadRequestException('Check the prefix, duration and capacity.');
      const valid = await client.query(`SELECT 1 FROM business_branches br WHERE br.id=$1 AND br.business_id=$2 AND br.status='active'
        AND ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM provider_branches pb JOIN provider_profiles p ON p.id=pb.provider_id
          WHERE pb.branch_id=br.id AND pb.provider_id=$3 AND p.status='active'))
        AND ($4::uuid IS NULL OR EXISTS(SELECT 1 FROM departments d WHERE d.branch_id=br.id AND d.id=$4))`,
        [input.branchId,businessId,input.providerId,input.departmentId]);
      if (!valid.rowCount) throw new BadRequestException('Choose an active branch and an assigned provider.');
      const res = await client.query<{ id: string }>(
        `INSERT INTO queue_sessions (
           business_id, branch_id, department_id, provider_id, session_date,
           status, token_prefix, avg_service_minutes, walkin_capacity
         ) VALUES ($1,$2,$3,$4,COALESCE($5::date,(now() AT TIME ZONE 'Asia/Kolkata')::date),'open',$6,$7,$8) ON CONFLICT DO NOTHING
         RETURNING id`,
        [
          businessId,
          input.branchId,
          input.departmentId ?? null,
          input.providerId ?? null,
          input.sessionDate ?? null,
          input.tokenPrefix ?? 'Q',
          input.avgServiceMinutes ?? 12,
          input.walkinCapacity ?? null,
        ],
      );
      if (!res.rowCount) throw new ConflictException('A queue already exists for this branch and provider today.');
      return { id: res.rows[0].id };
    });
  }

  async updateSession(
    userId: string,
    businessId: string,
    sessionId: string,
    patch: {
      status?: QueueSessionStatus;
      delayMinutes?: number;
      avgServiceMinutes?: number;
    },
  ) {
    const updated = await this.db.withUserTransaction(userId, async (client) => {
      await this.sessionFor(client,userId,businessId,sessionId);
      if ((patch.delayMinutes !== undefined && (!Number.isInteger(patch.delayMinutes) || patch.delayMinutes<0)) ||
          (patch.avgServiceMinutes !== undefined && (!Number.isInteger(patch.avgServiceMinutes) || patch.avgServiceMinutes<1)))
        throw new BadRequestException('Check the delay and service duration.');
      if (patch.status === 'closed' && (await client.query(
        "SELECT 1 FROM queue_entries WHERE queue_session_id=$1 AND status IN ('waiting','called','in_service','skipped') LIMIT 1",
        [sessionId])).rowCount) throw new ConflictException('Resolve all active and skipped tokens before closing.');
      const res = await client.query(
        `UPDATE queue_sessions
         SET status = COALESCE($3, status),
             delay_minutes = COALESCE($4, delay_minutes),
             avg_service_minutes = COALESCE($5, avg_service_minutes)
         WHERE id = $1 AND business_id = $2
         RETURNING id, status, delay_minutes, avg_service_minutes`,
        [
          sessionId,
          businessId,
          patch.status ?? null,
          patch.delayMinutes ?? null,
          patch.avgServiceMinutes ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Queue session not found.');
      }

      if (patch.delayMinutes !== undefined) {
        await client.query(
          `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
           VALUES ($1,'queue_session',$2,'queue.delayed',$3::jsonb)`,
          [
            businessId,
            sessionId,
            JSON.stringify({ delayMinutes: patch.delayMinutes }),
          ],
        );
      }
      return res.rows[0];
    });

    await this.waitlist.broadcastSessionSnapshot(sessionId, 'session_updated');
    return updated;
  }

  async listEntries(
    userId: string,
    businessId: string,
    sessionId: string,
  ): Promise<QueueEntryDto[]> {
    return this.db.withUserTransaction(userId, async (client) => {
      await this.sessionFor(client,userId,businessId,sessionId,'read');
      const res = await client.query<{
        id: string;
        business_id: string;
        queue_session_id: string;
        token_number: number;
        token_label: string;
        customer_name: string;
        customer_phone: string | null;
        appointment_id: string | null;
        entry_type: 'walk_in' | 'appointment_checkin';
        priority: QueuePriority;
        priority_rank: number;
        status: QueueEntryStatus;
        patients_ahead: number | null;
        est_wait_minutes: number | null;
        joined_at: string;
        called_at: string | null;
        service_started_at: string | null;
        completed_at: string | null;
        notes: string | null;
      }>(
        `SELECT qe.id, qe.business_id, qe.queue_session_id, qe.token_number, qe.token_label,
                bc.full_name AS customer_name, bc.phone AS customer_phone,
                qe.appointment_id, qe.entry_type, qe.priority, qe.priority_rank, qe.status,
                v.patients_ahead::int, v.est_wait_minutes::int,
                qe.joined_at::text, qe.called_at::text, qe.service_started_at::text,
                qe.completed_at::text, qe.notes
         FROM queue_entries qe
         JOIN business_customers bc ON bc.id = qe.business_customer_id
         LEFT JOIN v_queue_live v ON v.queue_entry_id = qe.id
         WHERE qe.business_id = $1 AND qe.queue_session_id = $2
         ORDER BY
           CASE qe.status
             WHEN 'in_service' THEN 0
             WHEN 'called' THEN 1
             WHEN 'waiting' THEN 2
             ELSE 3
           END,
           qe.priority_rank ASC,
           qe.effective_at ASC,
           qe.token_number ASC`,
        [businessId, sessionId],
      );

      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        queueSessionId: r.queue_session_id,
        tokenNumber: r.token_number,
        tokenLabel: r.token_label,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        appointmentId: r.appointment_id,
        entryType: r.entry_type,
        priority: r.priority,
        priorityRank: r.priority_rank,
        status: r.status,
        patientsAhead: r.patients_ahead,
        estWaitMinutes: r.est_wait_minutes,
        joinedAt: r.joined_at,
        calledAt: r.called_at,
        serviceStartedAt: r.service_started_at,
        completedAt: r.completed_at,
        notes: r.notes,
      }));
    });
  }

  async registerWalkIn(
    userId: string,
    businessId: string,
    sessionId: string,
    input: {
      fullName: string;
      phone: string;
      priority?: QueuePriority;
      notes?: string;
      idempotencyKey?: string;
    },
  ) {
    if (!input.fullName?.trim() || !input.phone?.trim()) {
      throw new BadRequestException('Patient name and phone are required.');
    }
    const priority: QueuePriority = input.priority ?? 'normal';
    const priorityRank = PRIORITY_RANK_MAP[priority];
    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Buffer(rawToken);
    const cfg = loadConfig();

    const result = await this.db.withUserTransaction(userId, async (client) => {
      const session = await this.sessionFor(client,userId,businessId,sessionId);
      if (!Object.hasOwn(PRIORITY_RANK_MAP,priority) || !/^\+?\d{7,15}$/.test(input.phone.trim()) ||
          input.fullName.trim().length>120 || (input.notes?.length ?? 0)>500)
        throw new BadRequestException('Check the name, phone number, priority and notes.');
      // Idempotent duplicate protection
      if (input.idempotencyKey) {
        const dup = await client.query<{
          id: string;
          token_label: string;
        }>(
          `SELECT id, token_label FROM queue_entries
           WHERE queue_session_id = $1 AND idempotency_key = $2`,
          [sessionId, input.idempotencyKey],
        );
        if (dup.rows[0]) {
          // Issue fresh link credential for recovery on idempotent retry
          await client.query(
            `INSERT INTO queue_token_credentials (business_id, queue_entry_id, token_hash, expires_at)
             VALUES ($1,$2,$3, now() + interval '24 hours')`,
            [businessId, dup.rows[0].id, tokenHash],
          );
          return {
            entryId: dup.rows[0].id,
            tokenLabel: dup.rows[0].token_label,
            qrToken: rawToken,
            qrUrl: `${cfg.webUrl}/q/${rawToken}`,
            deduplicated: true,
          };
        }
      }

      if (session.status !== 'open') throw new ConflictException('Open the queue before adding a walk-in.');
      if ((await client.query(`SELECT 1 FROM queue_entries e JOIN business_customers bc ON bc.id=e.business_customer_id
          WHERE e.queue_session_id=$1 AND bc.phone=$2 AND e.status IN ('waiting','called','in_service','skipped')`,
          [sessionId,input.phone.trim()])).rowCount)
        throw new ConflictException('This phone already has an active token in this queue.');
      // Check walk-in capacity if configured
      const capRes = await client.query<{
        walkin_capacity: number | null;
        active_count: string;
      }>(
        `SELECT qs.walkin_capacity,
                (SELECT count(*) FROM queue_entries qe
                 WHERE qe.queue_session_id = qs.id AND qe.entry_type = 'walk_in'
                   AND qe.status IN ('waiting','called','in_service'))::text AS active_count
         FROM queue_sessions qs WHERE qs.id = $1 AND qs.business_id = $2`,
        [sessionId, businessId],
      );
      const cap = capRes.rows[0];
      if (!cap) {
        throw new NotFoundException('Queue session not found.');
      }
      if (
        cap.walkin_capacity !== null &&
        Number(cap.active_count) >= cap.walkin_capacity
      ) {
        throw new ConflictException(
          'Walk-in queue capacity has been reached for this session.',
        );
      }

      // Match existing platform user by phone if registered
      const userMatch = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE phone = $1 LIMIT 1`,
        [input.phone.trim()],
      );
      const matchedUserId = userMatch.rows[0]?.id ?? null;

      // Upsert business_customers guest/CRM row
      const custRes = await client.query<{ id: string }>(
        `INSERT INTO business_customers (business_id, user_id, full_name, phone, last_seen_at)
         VALUES ($1,$2,$3,$4,now())
         ON CONFLICT (business_id, phone) WHERE phone IS NOT NULL
         DO UPDATE SET full_name = EXCLUDED.full_name, last_seen_at = now()
         RETURNING id`,
        [businessId, matchedUserId, input.fullName.trim(), input.phone.trim()],
      );
      const businessCustomerId = custRes.rows[0].id;

      // Atomic, gap-free token allocation
      const tokRes = await client.query<{
        token_number: number;
        token_label: string;
      }>(`SELECT * FROM app.allocate_queue_token($1)`, [sessionId]);
      const allocated = tokRes.rows[0];
      if (!allocated) {
        throw new ConflictException(
          'Queue session is closed and not accepting walk-ins.',
        );
      }

      const entryRes = await client.query<{ id: string }>(
        `INSERT INTO queue_entries (
           business_id, queue_session_id, token_number, token_label,
           business_customer_id, customer_user_id, entry_type, priority, priority_rank,
           status, notes, created_by, idempotency_key
         ) VALUES ($1,$2,$3,$4,$5,$6,'walk_in',$7,$8,'waiting',$9,$10,$11)
         RETURNING id`,
        [
          businessId,
          sessionId,
          allocated.token_number,
          allocated.token_label,
          businessCustomerId,
          matchedUserId,
          priority,
          priorityRank,
          input.notes ?? null,
          userId,
          input.idempotencyKey ?? null,
        ],
      );
      const entryId = entryRes.rows[0].id;

      await client.query(
        `INSERT INTO queue_token_credentials (business_id, queue_entry_id, token_hash, expires_at)
         VALUES ($1,$2,$3, now() + interval '24 hours')`,
        [businessId, entryId, tokenHash],
      );

      await client.query(
        `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, to_status, actor_user_id, actor_kind)
         VALUES ($1,$2,$3,'joined','waiting',$4,'staff')`,
        [businessId, sessionId, entryId, userId],
      );

      await client.query(
        `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
         VALUES ($1,'queue_entry',$2,'queue.joined',$3::jsonb)`,
        [
          businessId,
          entryId,
          JSON.stringify({
            tokenLabel: allocated.token_label,
            phone: input.phone.trim(),
            customerUserId: matchedUserId,
          }),
        ],
      );

      return {
        entryId,
        tokenLabel: allocated.token_label,
        qrToken: rawToken,
        qrUrl: `${cfg.webUrl}/q/${rawToken}`,
        deduplicated: false,
      };
    });

    await this.waitlist.broadcastSessionSnapshot(sessionId, 'walkin_joined');
    return result;
  }

  async issueTrackingLink(userId: string, businessId: string, entryId: string) {
    return this.db.withUserTransaction(userId, async client => {
      await this.sessionFor(client,userId,businessId,entryId,'entry');
      const {rows} = await client.query<{token_label:string}>(`SELECT token_label FROM queue_entries
        WHERE id=$1 AND business_id=$2 AND status IN ('waiting','called','in_service','skipped') FOR UPDATE`,[entryId,businessId]);
      if (!rows.length) throw new ConflictException('Only active tokens can be shared.');
      const token = generateOpaqueToken(32);
      await client.query(`INSERT INTO queue_token_credentials (business_id,queue_entry_id,token_hash,expires_at)
        VALUES ($1,$2,$3,now()+interval '24 hours')`,[businessId,entryId,sha256Buffer(token)]);
      return {tokenLabel:rows[0].token_label,qrUrl:loadConfig().webUrl+'/q/'+token};
    });
  }

  async checkInAppointment(
    userId: string,
    businessId: string,
    sessionId: string,
    appointmentId: string,
  ) {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Buffer(rawToken);
    const cfg = loadConfig();

    const result = await this.db.withUserTransaction(userId, async (client) => {
      const session = await this.sessionFor(client,userId,businessId,sessionId);
      if (session.status !== 'open') throw new ConflictException('Open this queue before checking in.');
      const apptRes = await client.query<{
        id: string;
        business_customer_id: string;
        customer_user_id: string | null;
        starts_at: string;
        status: string;
      }>(
        `SELECT id, business_customer_id, customer_user_id, starts_at::text, status
         FROM appointments a
         WHERE id = $1 AND business_id = $2 AND EXISTS (
           SELECT 1 FROM queue_sessions qs JOIN business_branches br ON br.id=qs.branch_id
           WHERE qs.id=$3 AND qs.branch_id=a.branch_id AND (qs.provider_id IS NULL OR qs.provider_id=a.provider_id)
           AND qs.session_date=(a.starts_at AT TIME ZONE br.timezone)::date)
         FOR UPDATE`,
        [appointmentId, businessId,sessionId],
      );
      const appt = apptRes.rows[0];
      if (!appt) {
        throw new NotFoundException('Appointment not found.');
      }
      if (appt.status !== 'scheduled') {
        throw new ConflictException(
          `Cannot check in an appointment in "${appt.status}" state.`,
        );
      }

      const tokRes = await client.query<{
        token_number: number;
        token_label: string;
      }>(`SELECT * FROM app.allocate_queue_token($1)`, [sessionId]);
      const allocated = tokRes.rows[0];
      if (!allocated) {
        throw new ConflictException('Queue session is closed.');
      }

      const entryRes = await client.query<{ id: string }>(
        `INSERT INTO queue_entries (
           business_id, queue_session_id, token_number, token_label,
           business_customer_id, customer_user_id, appointment_id,
           entry_type, priority, priority_rank, status, effective_at, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'appointment_checkin','priority',1,'waiting',LEAST(now(), $8::timestamptz),$9)
         RETURNING id`,
        [
          businessId,
          sessionId,
          allocated.token_number,
          allocated.token_label,
          appt.business_customer_id,
          appt.customer_user_id,
          appt.id,
          appt.starts_at,
          userId,
        ],
      );
      const entryId = entryRes.rows[0].id;

      await client.query(
        `INSERT INTO queue_token_credentials (business_id, queue_entry_id, token_hash, expires_at)
         VALUES ($1,$2,$3, now() + interval '24 hours')`,
        [businessId, entryId, tokenHash],
      );

      await client.query(
        `UPDATE appointments SET status = 'checked_in', checked_in_at = now() WHERE id = $1`,
        [appt.id],
      );

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, from_status, to_status, actor_user_id)
         VALUES ($1,$2,'checked_in','scheduled','checked_in',$3)`,
        [businessId, appt.id, userId],
      );

      await client.query(
        `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, to_status, actor_user_id, actor_kind)
         VALUES ($1,$2,$3,'appointment_checked_in','waiting',$4,'staff')`,
        [businessId, sessionId, entryId, userId],
      );

      return {
        entryId,
        tokenLabel: allocated.token_label,
        qrToken: rawToken,
        qrUrl: `${cfg.webUrl}/q/${rawToken}`,
      };
    });

    await this.waitlist.broadcastSessionSnapshot(
      sessionId,
      'appointment_checked_in',
    );
    return result;
  }

  private async notifyCalled(client:PoolClient,entryId:string){
    await client.query(`INSERT INTO notifications
       (business_id,user_id,channel,event_type,payload,related_type,related_id,status,sent_at)
       SELECT business_id,customer_user_id,'in_app','queue.called',jsonb_build_object('tokenLabel',token_label),'queue_entry',id,'sent',now()
       FROM queue_entries WHERE id=$1 AND customer_user_id IS NOT NULL
       AND NOT EXISTS(SELECT 1 FROM notification_preferences WHERE user_id=queue_entries.customer_user_id
       AND channel='in_app' AND event_type='queue.called' AND NOT enabled)`,[entryId]);
  }

  async callNext(userId: string, businessId: string, sessionId: string) {
    const called = await this.db.withUserTransaction(userId, async (client) => {
      const session = await this.sessionFor(client,userId,businessId,sessionId);
      if (session.status !== 'open' || session.now_serving_entry_id)
        throw new ConflictException('Open the queue and resolve the current token first.');
      const nextRes = await client.query<{
        id: string;
        token_label: string;
        customer_user_id: string | null;
      }>(
        `SELECT id, token_label, customer_user_id
         FROM queue_entries
         WHERE business_id = $1 AND queue_session_id = $2 AND status = 'waiting'
         ORDER BY priority_rank ASC, effective_at ASC, token_number ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED`,
        [businessId, sessionId],
      );
      const next = nextRes.rows[0];
      if (!next) {
        throw new NotFoundException('No waiting patients in this queue.');
      }

      await client.query(
        `UPDATE queue_entries SET status = 'called', called_at = now() WHERE id = $1`,
        [next.id],
      );
      await client.query(
        `UPDATE queue_sessions SET now_serving_entry_id = $1 WHERE id = $2`,
        [next.id, sessionId],
      );
      await client.query(
        `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, from_status, to_status, actor_user_id, actor_kind)
         VALUES ($1,$2,$3,'called','waiting','called',$4,'staff')`,
        [businessId, sessionId, next.id, userId],
      );
      await this.notifyCalled(client,next.id);
      return next;
    });

    await this.waitlist.broadcastSessionSnapshot(sessionId, 'called_next');
    return called;
  }

  async transitionEntry(
    userId: string,
    businessId: string,
    entryId: string,
    nextStatus: QueueEntryStatus,
    reason?: string,
  ) {
    const allowed: QueueEntryStatus[] = [
      'called',
      'in_service',
      'completed',
      'skipped',
      'no_show',
      'cancelled',
    ];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException('Invalid queue entry transition.');
    }

    const updated = await this.db.withUserTransaction(userId, async (client) => {
      const session = await this.sessionFor(client,userId,businessId,entryId,'entry');
      const currRes = await client.query<{
        id: string;
        queue_session_id: string;
        status: QueueEntryStatus;
        appointment_id: string | null;
      }>(
        `SELECT id, queue_session_id, status, appointment_id
         FROM queue_entries WHERE id = $1 AND business_id = $2 FOR UPDATE`,
        [entryId, businessId],
      );
      const curr = currRes.rows[0];
      if (!curr) {
        throw new NotFoundException('Queue entry not found.');
      }

      const transitions: Partial<Record<QueueEntryStatus, QueueEntryStatus[]>> = {
        waiting: ['called','cancelled','skipped'],
        called: ['in_service','skipped','no_show','cancelled'],
        skipped: ['called','no_show','cancelled'],
        in_service: ['completed'],
      };
      if (!transitions[curr.status]?.includes(nextStatus) || session.status === 'closed' ||
          (nextStatus === 'called' && (session.status !== 'open' || session.now_serving_entry_id)) ||
          (nextStatus === 'in_service' && session.now_serving_entry_id !== entryId))
        throw new ConflictException('This action is no longer available. Check the current queue.');
      await client.query(
        `UPDATE queue_entries
         SET status = $2,
             called_at = CASE WHEN $2 = 'called' THEN now() ELSE called_at END,
             service_started_at = CASE WHEN $2 = 'in_service' THEN COALESCE(service_started_at, now()) ELSE service_started_at END,
             completed_at = CASE WHEN $2 IN ('completed','no_show','cancelled') THEN now() ELSE completed_at END,
             skip_count = CASE WHEN $2 = 'skipped' THEN skip_count + 1 ELSE skip_count END
         WHERE id = $1`,
        [entryId, nextStatus],
      );

      if(nextStatus==='called')await this.notifyCalled(client,entryId);
      if (nextStatus === 'in_service' || nextStatus === 'called') {
        await client.query(
          `UPDATE queue_sessions SET now_serving_entry_id = $1 WHERE id = $2`,
          [entryId, curr.queue_session_id],
        );
      }

      if (session.now_serving_entry_id === entryId && nextStatus !== 'in_service') {
        await client.query('UPDATE queue_sessions SET now_serving_entry_id=NULL WHERE id=$1',[session.id]);
      }
      // Sync linked appointment status when applicable
      if (curr.appointment_id) {
        const apptTarget =
          nextStatus === 'in_service'
            ? 'in_progress'
            : nextStatus === 'completed'
              ? 'completed'
              : nextStatus === 'cancelled' ? 'scheduled' : nextStatus === 'no_show'
                ? 'no_show'
                : null;
        if (apptTarget) {
          await client.query(
            `UPDATE appointments SET status = $2,
              checked_in_at=CASE WHEN $2='scheduled' THEN NULL ELSE checked_in_at END,
              started_at=CASE WHEN $2='in_progress' THEN now() ELSE started_at END,
              completed_at=CASE WHEN $2='completed' THEN now() ELSE completed_at END
             WHERE id = $1`,
            [curr.appointment_id, apptTarget],
          );
        }
      }

      await client.query(
        `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, from_status, to_status, actor_user_id, actor_kind, reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'staff',$8)`,
        [
          businessId,
          curr.queue_session_id,
          entryId,
          `status.${nextStatus}`,
          curr.status,
          nextStatus,
          userId,
          reason ?? null,
        ],
      );

      return { id: entryId, queueSessionId: curr.queue_session_id, status: nextStatus };
    });

    await this.waitlist.broadcastSessionSnapshot(
      updated.queueSessionId,
      `entry_${nextStatus}`,
    );
    return updated;
  }

  async overridePriority(
    userId: string,
    businessId: string,
    entryId: string,
    priority: QueuePriority,
    reason: string,
  ) {
    if (!reason?.trim()) {
      throw new BadRequestException(
        'A clear reason is required for manual queue priority overrides.',
      );
    }

    const updated = await this.db.withUserTransaction(userId, async (client) => {
      await this.sessionFor(client,userId,businessId,entryId,'priority');
      if (!Object.hasOwn(PRIORITY_RANK_MAP,priority)) throw new BadRequestException('Unknown priority.');
      const currRes = await client.query<{
        queue_session_id: string;
        priority: QueuePriority;
      }>(
        `SELECT queue_session_id, priority FROM queue_entries WHERE id = $1 AND business_id = $2 AND status='waiting' FOR UPDATE`,
        [entryId, businessId],
      );
      const curr = currRes.rows[0];
      if (!curr) {
        throw new NotFoundException('Queue entry not found.');
      }

      const rank = PRIORITY_RANK_MAP[priority];
      await client.query(
        `UPDATE queue_entries SET priority = $2, priority_rank = $3 WHERE id = $1`,
        [entryId, priority, rank],
      );

      await client.query(
        `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, actor_user_id, actor_kind, reason, metadata)
         VALUES ($1,$2,$3,'priority_set',$4,'staff',$5,$6::jsonb)`,
        [
          businessId,
          curr.queue_session_id,
          entryId,
          userId,
          reason.trim(),
          JSON.stringify({ from: curr.priority, to: priority }),
        ],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'queue.override',
        entityType: 'queue_entry',
        entityId: entryId,
        beforeData: { priority: curr.priority },
        afterData: { priority },
        reason: reason.trim(),
      });

      return { id: entryId, queueSessionId: curr.queue_session_id, priority };
    });

    await this.waitlist.broadcastSessionSnapshot(
      updated.queueSessionId,
      'priority_overridden',
    );
    return updated;
  }

  // ------------------------------------------------------------------
  // Public Guest QR Tracking & Recovery (NO PII exposed in URL/payload)
  // ------------------------------------------------------------------
  async getPublicQueueTracker(rawToken: string): Promise<PublicQueueTrackerDto & { queueSessionId: string }> {
    const tokenHash = sha256Buffer(rawToken.trim());

    return this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        cred_id: string;
        queue_entry_id: string;
        queue_session_id: string;
        token_label: string;
        status: QueueEntryStatus;
        priority: QueuePriority;
        joined_at: string;
        patients_ahead: number | null;
        est_wait_minutes: number | null;
        session_status: QueueSessionStatus;
        delay_minutes: number;
        now_serving_token_label: string | null;
        business_name: string;
        business_slug: string;
        branch_name: string;
        department_name: string | null;
        provider_name: string | null;
      }>(
        `SELECT
           qtc.id AS cred_id,
           qe.id AS queue_entry_id,
           qe.queue_session_id,
           qe.token_label,
           qe.status,
           qe.priority,
           qe.joined_at::text,
           v.patients_ahead::int,
           v.est_wait_minutes::int,
           qs.status AS session_status,
           qs.delay_minutes,
           ns.token_label AS now_serving_token_label,
           b.name AS business_name,
           b.slug AS business_slug,
           br.name AS branch_name,
           d.name AS department_name,
           pp.display_name AS provider_name
         FROM queue_token_credentials qtc
         JOIN queue_entries qe ON qe.id = qtc.queue_entry_id
         JOIN queue_sessions qs ON qs.id = qe.queue_session_id
         JOIN businesses b ON b.id = qe.business_id
         JOIN business_branches br ON br.id = qs.branch_id
         LEFT JOIN departments d ON d.id = qs.department_id
         LEFT JOIN provider_profiles pp ON pp.id = qs.provider_id
         LEFT JOIN queue_entries ns ON ns.id = qs.now_serving_entry_id
         LEFT JOIN v_queue_live v ON v.queue_entry_id = qe.id
         WHERE qtc.token_hash = $1
           AND qtc.revoked_at IS NULL
           AND qtc.expires_at > now()`,
        [tokenHash],
      );

      const row = res.rows[0];
      if (!row) {
        throw new NotFoundException(
          'Queue token is invalid, expired, or has been revoked.',
        );
      }

      await client.query(
        `UPDATE queue_token_credentials SET last_used_at = now() WHERE id = $1`,
        [row.cred_id],
      );

      const offerRes = await client.query<{
        id: string;
        queue_session_id: string;
        released_appointment_id: string;
        starts_at: string;
        ends_at: string;
        policy: 'auto_allocate' | 'offer_and_accept';
        status: 'offered' | 'accepted' | 'declined' | 'expired' | 'withdrawn';
        expires_at: string;
      }>(
        `SELECT id, queue_session_id, released_appointment_id,
                lower(slot_range)::text AS starts_at, upper(slot_range)::text AS ends_at,
                policy, status, expires_at::text
         FROM queue_offers
         WHERE offered_to_entry_id = $1 AND status = 'offered' AND expires_at > now()
         ORDER BY offered_at DESC
         LIMIT 1`,
        [row.queue_entry_id],
      );
      const offer = offerRes.rows[0];

      return {
        queueSessionId: row.queue_session_id,
        tokenLabel: row.token_label,
        status: row.status,
        priority: row.priority,
        patientsAhead: row.patients_ahead,
        estWaitMinutes: row.est_wait_minutes,
        nowServingTokenLabel: row.now_serving_token_label,
        sessionStatus: row.session_status,
        delayMinutes: row.delay_minutes,
        businessName: row.business_name,
        businessSlug: row.business_slug,
        branchName: row.branch_name,
        departmentName: row.department_name,
        providerName: row.provider_name,
        joinedAt: row.joined_at,
        activeOffer: offer
          ? {
              id: offer.id,
              queueSessionId: offer.queue_session_id,
              releasedAppointmentId: offer.released_appointment_id,
              slotStartsAt: offer.starts_at,
              slotEndsAt: offer.ends_at,
              policy: offer.policy,
              status: offer.status,
              expiresAt: offer.expires_at,
            }
          : null,
      };
    });
  }

  async leavePublicQueue(rawToken: string) {
    const tokenHash = sha256Buffer(rawToken.trim());

    const result = await this.db.withServiceTransaction(async (client) => {
      await client.query(`SELECT qs.id FROM queue_sessions qs JOIN queue_entries e ON e.queue_session_id=qs.id
        JOIN queue_token_credentials t ON t.queue_entry_id=e.id WHERE t.token_hash=$1 FOR UPDATE OF qs`,[tokenHash]);
      const res = await client.query<{
        id: string;
        business_id: string;
        queue_session_id: string;
        status: QueueEntryStatus;
      }>(
        `SELECT qe.id, qe.business_id, qe.queue_session_id, qe.status
         FROM queue_token_credentials qtc
         JOIN queue_entries qe ON qe.id = qtc.queue_entry_id
         WHERE qtc.token_hash = $1 AND qtc.revoked_at IS NULL AND qtc.expires_at > now()
         FOR UPDATE OF qe`,
        [tokenHash],
      );
      const entry = res.rows[0];
      if (!entry) {
        throw new NotFoundException('Queue entry not found or token expired.');
      }
      if (!['waiting', 'called'].includes(entry.status)) {
        return { left: false, status: entry.status, queueSessionId: entry.queue_session_id };
      }

      await client.query(`UPDATE appointments SET status='scheduled',checked_in_at=NULL
        WHERE id=(SELECT appointment_id FROM queue_entries WHERE id=$1) AND status='checked_in'`,[entry.id]);
      await client.query('UPDATE queue_sessions SET now_serving_entry_id=NULL WHERE id=$1 AND now_serving_entry_id=$2',[entry.queue_session_id,entry.id]);
      await client.query(
        `UPDATE queue_entries SET status = 'left', left_at = now() WHERE id = $1`,
        [entry.id],
      );
      await client.query(
        `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, from_status, to_status, actor_kind, reason)
         VALUES ($1,$2,$3,'left',$4,'left','customer','Patient explicitly left the queue')`,
        [entry.business_id, entry.queue_session_id, entry.id, entry.status],
      );
      return { left: true, status: 'left', queueSessionId: entry.queue_session_id };
    });

    await this.waitlist.broadcastSessionSnapshot(
      result.queueSessionId,
      'patient_left',
    );
    return result;
  }

  async respondToOfferByToken(
    rawToken: string,
    offerId: string,
    accept: boolean,
  ) {
    const tokenHash = sha256Buffer(rawToken.trim());
    const entryId = await this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{ queue_entry_id: string }>(
        `SELECT queue_entry_id FROM queue_token_credentials
         WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()`,
        [tokenHash],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Queue token invalid or expired.');
      }
      return res.rows[0].queue_entry_id;
    });

    return this.waitlist.respondToOffer(offerId, entryId, accept);
  }

  async requestQueueRecoveryOtp(phone: string) {
    const hasActive = await this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{ exists: boolean }>(
        `SELECT EXISTS(
           SELECT 1 FROM queue_entries qe
           JOIN business_customers bc ON bc.id = qe.business_customer_id
           WHERE bc.phone = $1 AND qe.status IN ('waiting','called')
         ) AS exists`,
        [phone.trim()],
      );
      return Boolean(res.rows[0]?.exists);
    });

    if (!hasActive) {
      throw new NotFoundException(
        'No active queue entry found for this phone number.',
      );
    }

    return this.auth.requestOtp(phone, 'queue_recovery');
  }

  async verifyQueueRecoveryOtp(phone: string, code: string) {
    const ok = await this.auth.verifyOtp(phone, code, 'queue_recovery');
    if (!ok) {
      throw new BadRequestException('Invalid or expired OTP code.');
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Buffer(rawToken);
    const cfg = loadConfig();

    const recovered = await this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        token_label: string;
      }>(
        `SELECT qe.id, qe.business_id, qe.token_label
         FROM queue_entries qe
         JOIN business_customers bc ON bc.id = qe.business_customer_id
         WHERE bc.phone = $1 AND qe.status IN ('waiting','called')
         ORDER BY qe.joined_at DESC
         LIMIT 1`,
        [phone.trim()],
      );
      const entry = res.rows[0];
      if (!entry) {
        throw new NotFoundException('Active queue entry no longer exists.');
      }

      await client.query(
        `INSERT INTO queue_token_credentials (business_id, queue_entry_id, token_hash, expires_at)
         VALUES ($1,$2,$3, now() + interval '24 hours')`,
        [entry.business_id, entry.id, tokenHash],
      );

      return entry;
    });

      return {
        tokenLabel: recovered.token_label,
        qrToken: rawToken,
        trackerUrl: `${cfg.webUrl}/q/${rawToken}`,
      };
    }

  /**
   * Public waiting-room display board for a branch (NO patient PII).
   */
  async getWaitingRoomBoard(businessSlug: string, branchSlug: string) {
    return this.db.withServiceTransaction(async (client) => {
      const branchRes = await client.query<{
        business_id: string;
        business_name: string;
        branch_id: string;
        branch_name: string;
        timezone: string;
      }>(
        `SELECT b.id AS business_id, b.name AS business_name,
                br.id AS branch_id, br.name AS branch_name, br.timezone
         FROM businesses b
         JOIN business_branches br ON br.business_id = b.id
         WHERE b.slug = $1::citext AND br.slug = $2::citext
           AND b.status = 'approved' AND b.settings->>'websitePublished' IS DISTINCT FROM 'false' AND b.deleted_at IS NULL`,
        [businessSlug.trim(), branchSlug.trim()],
      );
      const info = branchRes.rows[0];
      if (!info) {
        throw new NotFoundException('Clinic branch not found.');
      }

      const sessionsRes = await client.query<{
        id: string;
        department_name: string | null;
        provider_name: string | null;
        status: QueueSessionStatus;
        delay_minutes: number;
        now_serving_token_label: string | null;
        upcoming_tokens: string[];
      }>(
        `SELECT qs.id,
                d.name AS department_name,
                pp.display_name AS provider_name,
                qs.status,
                qs.delay_minutes,
                ns.token_label AS now_serving_token_label,
                COALESCE(
                  (SELECT array_agg(qe.token_label ORDER BY qe.priority_rank ASC, qe.effective_at ASC, qe.token_number ASC)
                   FROM queue_entries qe
                   WHERE qe.queue_session_id = qs.id AND qe.status = 'waiting'),
                  '{}'
                ) AS upcoming_tokens
         FROM queue_sessions qs
         LEFT JOIN departments d ON d.id = qs.department_id
         LEFT JOIN provider_profiles pp ON pp.id = qs.provider_id
         LEFT JOIN queue_entries ns ON ns.id = qs.now_serving_entry_id
         WHERE qs.branch_id = $1
           AND qs.session_date = (now() AT TIME ZONE $2)::date
           AND qs.status IN ('open','paused')
         ORDER BY qs.created_at ASC`,
        [info.branch_id, info.timezone],
      );

      return {
        businessName: info.business_name,
        branchName: info.branch_name,
        sessions: sessionsRes.rows.map((s) => ({
          queueSessionId: s.id,
          departmentName: s.department_name,
          providerName: s.provider_name,
          status: s.status,
          delayMinutes: s.delay_minutes,
          nowServingTokenLabel: s.now_serving_token_label,
          upcomingTokens: s.upcoming_tokens.slice(0, 10),
        })),
      };
    });
  }
}

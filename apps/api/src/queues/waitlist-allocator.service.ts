import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { WaitlistPolicy } from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import { QueueGateway } from './queue.gateway';

export interface ReleasedSlotContext {
  businessId: string;
  branchId: string;
  providerId: string;
  serviceId: string;
  releasedAppointmentId: string;
  startsAt: string;
  endsAt: string;
  priceMinor: number;
  currency: string;
}

@Injectable()
export class WaitlistAllocatorService {
  constructor(
    private readonly db: DatabaseService,
    private readonly gateway: QueueGateway,
  ) {}

  /**
   * Evaluates a newly cancelled appointment slot against the clinic's waitlist policy.
   * Respects arrival order, priority rank, branch/provider match, and slot availability.
   */
  async handleReleasedSlot(ctx: ReleasedSlotContext): Promise<void> {
    if (new Date(ctx.startsAt).getTime() <= Date.now()) {
      return;
    }

    const emitSessionId = await this.db.withServiceTransaction(
      async (client) => {
        // 1. Verify slot is genuinely available (no live overlap or exception)
        const overlapRes = await client.query<{ blocked: boolean }>(
          `SELECT (
             EXISTS(
               SELECT 1 FROM appointments
               WHERE provider_id = $1
                 AND status IN ('held','scheduled','checked_in','in_progress')
                 AND block_range && tstzrange($2::timestamptz, $3::timestamptz, '[)')
             )
             OR EXISTS(
               SELECT 1 FROM availability_exceptions
               WHERE business_id = $4
                 AND (provider_id = $1 OR (provider_id IS NULL AND branch_id = $5))
                 AND kind <> 'extra_hours'
                 AND period && tstzrange($2::timestamptz, $3::timestamptz, '[)')
             )
           ) AS blocked`,
          [
            ctx.providerId,
            ctx.startsAt,
            ctx.endsAt,
            ctx.businessId,
            ctx.branchId,
          ],
        );
        if (overlapRes.rows[0]?.blocked) {
          return null;
        }

        // 2. Read clinic waitlist policy
        const bizRes = await client.query<{
          settings: {
            waitlistPolicy?: WaitlistPolicy;
            waitlistOfferExpiryMinutes?: number;
          };
        }>(`SELECT settings FROM businesses WHERE id = $1`, [ctx.businessId]);
        const settings = bizRes.rows[0]?.settings ?? {};
        const policy: WaitlistPolicy =
          settings.waitlistPolicy === 'auto_allocate'
            ? 'auto_allocate'
            : 'offer_and_accept';
        const expiryMinutes = Number(settings.waitlistOfferExpiryMinutes ?? 10);

        // 3. Find today's active queue session for this branch & provider
        const tzRes = await client.query<{ timezone: string }>(
          `SELECT timezone FROM business_branches WHERE id = $1`,
          [ctx.branchId],
        );
        const tz = tzRes.rows[0]?.timezone ?? 'Asia/Kolkata';

        const sessionRes = await client.query<{ id: string }>(
          `SELECT id FROM queue_sessions
           WHERE business_id = $1
             AND branch_id = $2
             AND provider_id = $3
             AND session_date = ($4::timestamptz AT TIME ZONE $5)::date
             AND status IN ('open','paused')
           LIMIT 1`,
          [ctx.businessId, ctx.branchId, ctx.providerId, ctx.startsAt, tz],
        );
        const session = sessionRes.rows[0];
        if (!session) {
          return null;
        }

        // 4. Pick next eligible waiting entry (respecting priority_rank + arrival order)
        const candidateRes = await client.query<{
          id: string;
          business_customer_id: string;
          customer_user_id: string | null;
        }>(
          `SELECT qe.id, qe.business_customer_id, qe.customer_user_id
           FROM queue_entries qe
           WHERE qe.queue_session_id = $1
             AND qe.status = 'waiting'
             AND qe.entry_type = 'walk_in'
             AND NOT EXISTS (
               SELECT 1 FROM queue_offers qo
               WHERE qo.offered_to_entry_id = qe.id
                 AND (
                   qo.status = 'offered'
                   OR (qo.released_appointment_id = $2 AND qo.status = 'declined')
                 )
             )
           ORDER BY qe.priority_rank ASC, qe.effective_at ASC, qe.token_number ASC
           LIMIT 1
           FOR UPDATE OF qe SKIP LOCKED`,
          [session.id, ctx.releasedAppointmentId],
        );
        const candidate = candidateRes.rows[0];
        if (!candidate) {
          return null;
        }

        if (policy === 'auto_allocate') {
          const apptId = await this.promoteWaitlistCandidate(client, {
            businessId: ctx.businessId,
            branchId: ctx.branchId,
            providerId: ctx.providerId,
            serviceId: ctx.serviceId,
            businessCustomerId: candidate.business_customer_id,
            customerUserId: candidate.customer_user_id,
            startsAt: ctx.startsAt,
            endsAt: ctx.endsAt,
            priceMinor: ctx.priceMinor,
            currency: ctx.currency,
            queueEntryId: candidate.id,
          });

          await client.query(
            `INSERT INTO queue_offers (
               business_id, queue_session_id, released_appointment_id, provider_id,
               slot_range, offered_to_entry_id, policy, status, expires_at, responded_at, resulting_appointment_id
             ) VALUES ($1,$2,$3,$4,tstzrange($5::timestamptz,$6::timestamptz,'[)'),$7,'auto_allocate','accepted',now(),now(),$8)`,
            [
              ctx.businessId,
              session.id,
              ctx.releasedAppointmentId,
              ctx.providerId,
              ctx.startsAt,
              ctx.endsAt,
              candidate.id,
              apptId,
            ],
          );

          await client.query(
            `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
             VALUES ($1,'queue_entry',$2,'queue.waitlist_allocated',$3::jsonb)`,
            [
              ctx.businessId,
              candidate.id,
              JSON.stringify({
                appointmentId: apptId,
                startsAt: ctx.startsAt,
                customerUserId: candidate.customer_user_id,
              }),
            ],
          );
          return session.id;
        }

        // offer_and_accept mode
        const offerRes = await client.query<{ id: string }>(
          `INSERT INTO queue_offers (
             business_id, queue_session_id, released_appointment_id, provider_id,
             slot_range, offered_to_entry_id, policy, status, expires_at
           ) VALUES ($1,$2,$3,$4,tstzrange($5::timestamptz,$6::timestamptz,'[)'),$7,'offer_and_accept','offered',now() + make_interval(mins => $8))
           RETURNING id`,
          [
            ctx.businessId,
            session.id,
            ctx.releasedAppointmentId,
            ctx.providerId,
            ctx.startsAt,
            ctx.endsAt,
            candidate.id,
            expiryMinutes,
          ],
        );

        await client.query(
          `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
           VALUES ($1,'queue_offer',$2,'queue.slot_offered',$3::jsonb)`,
          [
            ctx.businessId,
            offerRes.rows[0].id,
            JSON.stringify({
              queueEntryId: candidate.id,
              startsAt: ctx.startsAt,
              customerUserId: candidate.customer_user_id,
            }),
          ],
        );

        return session.id;
      },
    );

    if (emitSessionId) {
      await this.broadcastSessionSnapshot(emitSessionId, 'waitlist_updated');
    }
  }

  async respondToOffer(
    offerId: string,
    queueEntryId: string,
    accept: boolean,
  ) {
    let sessionToEmit: string | null = null;
    let cascadeCtx: ReleasedSlotContext | null = null;

    const result = await this.db.withServiceTransaction(async (client) => {
      const offerRes = await client.query<{
        id: string;
        business_id: string;
        queue_session_id: string;
        released_appointment_id: string;
        provider_id: string;
        starts_at: string;
        ends_at: string;
        status: string;
        expires_at: string;
        branch_id: string;
        service_id: string;
        price_minor: string;
        currency: string;
        business_customer_id: string;
        customer_user_id: string | null;
      }>(
        `SELECT qo.id, qo.business_id, qo.queue_session_id, qo.released_appointment_id,
                qo.provider_id, lower(qo.slot_range)::text AS starts_at, upper(qo.slot_range)::text AS ends_at,
                qo.status, qo.expires_at::text,
                a.branch_id, a.service_id, a.price_minor::text, a.currency,
                qe.business_customer_id, qe.customer_user_id
         FROM queue_offers qo
         JOIN appointments a ON a.id = qo.released_appointment_id
         JOIN queue_entries qe ON qe.id = qo.offered_to_entry_id
         WHERE qo.id = $1 AND qo.offered_to_entry_id = $2
         FOR UPDATE OF qo`,
        [offerId, queueEntryId],
      );

      const offer = offerRes.rows[0];
      if (!offer) {
        throw new NotFoundException('Waitlist offer not found.');
      }
      if (offer.status !== 'offered') {
        throw new ConflictException(`Offer is already ${offer.status}.`);
      }
      if (new Date(offer.expires_at).getTime() <= Date.now()) {
        await client.query(
          `UPDATE queue_offers SET status = 'expired', responded_at = now() WHERE id = $1`,
          [offer.id],
        );
        throw new ConflictException('This waitlist slot offer has expired.');
      }

      sessionToEmit = offer.queue_session_id;

      if (!accept) {
        await client.query(
          `UPDATE queue_offers SET status = 'declined', responded_at = now() WHERE id = $1`,
          [offer.id],
        );
        cascadeCtx = {
          businessId: offer.business_id,
          branchId: offer.branch_id,
          providerId: offer.provider_id,
          serviceId: offer.service_id,
          releasedAppointmentId: offer.released_appointment_id,
          startsAt: offer.starts_at,
          endsAt: offer.ends_at,
          priceMinor: Number(offer.price_minor),
          currency: offer.currency,
        };
        return { status: 'declined', appointmentId: null };
      }

      const apptId = await this.promoteWaitlistCandidate(client, {
        businessId: offer.business_id,
        branchId: offer.branch_id,
        providerId: offer.provider_id,
        serviceId: offer.service_id,
        businessCustomerId: offer.business_customer_id,
        customerUserId: offer.customer_user_id,
        startsAt: offer.starts_at,
        endsAt: offer.ends_at,
        priceMinor: Number(offer.price_minor),
        currency: offer.currency,
        queueEntryId,
      });

      await client.query(
        `UPDATE queue_offers
         SET status = 'accepted', responded_at = now(), resulting_appointment_id = $2
         WHERE id = $1`,
        [offer.id, apptId],
      );

      return { status: 'accepted', appointmentId: apptId };
    });

    if (sessionToEmit) {
      await this.broadcastSessionSnapshot(sessionToEmit, 'offer_responded');
    }
    if (cascadeCtx) {
      await this.handleReleasedSlot(cascadeCtx);
    }

    return result;
  }

  async expireAndCascadeOffers(): Promise<number> {
    const expired = await this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        branch_id: string;
        provider_id: string;
        service_id: string;
        released_appointment_id: string;
        starts_at: string;
        ends_at: string;
        price_minor: string;
        currency: string;
      }>(
        `UPDATE queue_offers qo
         SET status = 'expired'
         FROM appointments a
         WHERE qo.status = 'offered'
           AND qo.expires_at < now()
           AND a.id = qo.released_appointment_id
         RETURNING qo.id, qo.business_id, a.branch_id, qo.provider_id, a.service_id,
                   qo.released_appointment_id, lower(qo.slot_range)::text AS starts_at,
                   upper(qo.slot_range)::text AS ends_at, a.price_minor::text, a.currency`,
      );
      return res.rows;
    });

    for (const row of expired) {
      await this.handleReleasedSlot({
        businessId: row.business_id,
        branchId: row.branch_id,
        providerId: row.provider_id,
        serviceId: row.service_id,
        releasedAppointmentId: row.released_appointment_id,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        priceMinor: Number(row.price_minor),
        currency: row.currency,
      });
    }

    return expired.length;
  }

  private async promoteWaitlistCandidate(
    client: PoolClient,
    input: {
      businessId: string;
      branchId: string;
      providerId: string;
      serviceId: string;
      businessCustomerId: string;
      customerUserId: string | null;
      startsAt: string;
      endsAt: string;
      priceMinor: number;
      currency: string;
      queueEntryId: string;
    },
  ): Promise<string> {
    const apptRes = await client.query<{ id: string }>(
      `INSERT INTO appointments (
         business_id, branch_id, provider_id, service_id, business_customer_id,
         customer_user_id, source, status, starts_at, ends_at, price_minor, currency, payment_status
       ) VALUES ($1,$2,$3,$4,$5,$6,'waitlist','scheduled',$7::timestamptz,$8::timestamptz,$9,$10,'pay_at_location')
       RETURNING id`,
      [
        input.businessId,
        input.branchId,
        input.providerId,
        input.serviceId,
        input.businessCustomerId,
        input.customerUserId,
        input.startsAt,
        input.endsAt,
        input.priceMinor,
        input.currency,
      ],
    );
    const appointmentId = apptRes.rows[0].id;

    await client.query(
      `INSERT INTO appointment_events (business_id, appointment_id, event_type, to_status, metadata)
       VALUES ($1,$2,'waitlist_allocated','scheduled',$3::jsonb)`,
      [
        input.businessId,
        appointmentId,
        JSON.stringify({ queueEntryId: input.queueEntryId }),
      ],
    );

    await client.query(
      `UPDATE queue_entries
       SET appointment_id = $2,
           status = 'completed',
           completed_at = now(),
           notes = COALESCE(notes || ' ', '') || 'Allocated to cancelled appointment slot'
       WHERE id = $1`,
      [input.queueEntryId, appointmentId],
    );

    await client.query(
      `INSERT INTO queue_events (business_id, queue_session_id, queue_entry_id, event_type, from_status, to_status, actor_kind, reason)
       SELECT business_id, queue_session_id, id, 'waitlist_promoted', 'waiting', 'completed', 'system', 'Promoted to cancelled online slot'
       FROM queue_entries WHERE id = $1`,
      [input.queueEntryId],
    );

    return appointmentId;
  }

  async broadcastSessionSnapshot(
    queueSessionId: string,
    reason: string,
  ): Promise<void> {
    const res = await this.db.withServiceTransaction((client) =>
      client.query<{
        status: 'scheduled' | 'open' | 'paused' | 'closed';
        delay_minutes: number;
        now_serving_label: string | null;
      }>(
        `SELECT qs.status, qs.delay_minutes, qe.token_label AS now_serving_label
         FROM queue_sessions qs
         LEFT JOIN queue_entries qe ON qe.id = qs.now_serving_entry_id
         WHERE qs.id = $1`,
        [queueSessionId],
      ),
    );
    const row = res.rows[0];
    if (!row) return;

    this.gateway.emitSessionUpdate({
      queueSessionId,
      reason,
      nowServingTokenLabel: row.now_serving_label,
      delayMinutes: row.delay_minutes,
      sessionStatus: row.status,
      timestamp: new Date().toISOString(),
    });
  }
}

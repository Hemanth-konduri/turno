import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class CustomersService {
  constructor(private readonly db: DatabaseService) {}

  async favourites(userId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const result = await client.query<{ business_id: string }>(
        `SELECT f.business_id FROM customer_favourites f JOIN businesses b ON b.id=f.business_id
         WHERE f.user_id=$1 AND b.status='approved' AND b.settings->>'websitePublished' IS DISTINCT FROM 'false' AND b.deleted_at IS NULL ORDER BY f.created_at DESC`,
        [userId],
      );
      return result.rows.map((row) => row.business_id);
    });
  }

  async saveFavourite(userId: string, businessId: string, saved: boolean) {
    if (
      typeof saved !== 'boolean' ||
      typeof businessId !== 'string' ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(businessId)
    )
      throw new BadRequestException('Invalid favourite');
    return this.db.withUserTransaction(userId, async (client) => {
      if (saved) {
        const result = await client.query(
          `INSERT INTO customer_favourites(user_id,business_id)
           SELECT $1,id FROM businesses WHERE id=$2 AND status='approved' AND settings->>'websitePublished' IS DISTINCT FROM 'false' AND deleted_at IS NULL
           ON CONFLICT(user_id,business_id) DO UPDATE SET business_id=excluded.business_id`,
          [userId, businessId],
        );
        if (!result.rowCount) throw new NotFoundException('Place unavailable');
      } else
        await client.query(
          'DELETE FROM customer_favourites WHERE user_id=$1 AND business_id=$2',
          [userId, businessId],
        );
      return { saved };
    });
  }

  private queueFeed(client: import('pg').PoolClient, userId: string) {
    return client.query(
      `SELECT qe.id, qe.queue_session_id, qs.status AS session_status, qs.delay_minutes, ns.token_label AS now_serving, qe.token_label, qe.status, qe.priority, qe.joined_at,
                    b.name AS business_name, b.slug AS business_slug,
                    br.name AS branch_name, pp.display_name AS provider_name,
                    v.patients_ahead::int, v.est_wait_minutes::int
             FROM queue_entries qe
             JOIN queue_sessions qs ON qs.id = qe.queue_session_id
             JOIN businesses b ON b.id = qe.business_id
             JOIN business_branches br ON br.id = qs.branch_id
             LEFT JOIN provider_profiles pp ON pp.id = qs.provider_id
             LEFT JOIN queue_entries ns ON ns.id=qs.now_serving_entry_id
             LEFT JOIN v_queue_live v ON v.queue_entry_id = qe.id
             WHERE qe.customer_user_id = $1
             ORDER BY (qe.status IN ('called','waiting','in_service','skipped') AND qs.status <> 'closed') DESC, (qe.status='called') DESC, qe.joined_at DESC
             LIMIT 25`,
      [userId],
    );
  }

  private inbox(client: import('pg').PoolClient, userId: string) {
    return client.query(
      `SELECT id, channel, event_type, related_type, related_id, status, created_at,
                    jsonb_build_object('tokenLabel',payload->>'tokenLabel','endsOn',payload->>'endsOn','startsAt',CASE WHEN related_type='appointment' THEN payload->>'startsAt' END) AS payload,
                    (SELECT name FROM businesses b WHERE b.id=notifications.business_id) AS business_name
             FROM notifications
             WHERE user_id = $1 AND channel='in_app' AND status IN ('sent','delivered','read')
             ORDER BY (status='read'), created_at DESC
             LIMIT 100`,
      [userId],
    );
  }

  async live(userId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const queues = (await this.queueFeed(client, userId)).rows;
      const notifications = (await this.inbox(client, userId)).rows;
      return { queues, notifications };
    });
  }
  async readInbox(userId: string, ids: string[]) {
    if (
      !Array.isArray(ids) ||
      ids.length > 100 ||
      !ids.every(
        (id) =>
          typeof id === 'string' &&
          /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id),
      )
    )
      throw new BadRequestException('Invalid notifications');
    return this.db.withUserTransaction(userId, async (client) => {
      const result = await client.query(
        "UPDATE notifications SET status='read' WHERE user_id=$1 AND id=ANY($2::uuid[]) AND channel='in_app' AND status IN ('sent','delivered')",
        [userId, ids],
      );
      return { updated: result.rowCount };
    });
  }
  async getAccountSummary(userId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const [
        profileRes,
        appointmentsRes,
        queuesRes,
        membershipsRes,
        classBookingsRes,
        attendanceRes,
        paymentsRes,
        dependentsRes,
        notificationsRes,
      ] = await Promise.all([
        client.query(
          'SELECT phone,preferred_language AS language,created_at AS joined FROM users WHERE id=$1',
          [userId],
        ),
        client.query(
          `SELECT a.id, a.business_id, a.branch_id, a.provider_id, a.service_id,
                    b.name AS business_name, b.slug AS business_slug,
                    br.name AS branch_name, pp.display_name AS provider_name,
                    COALESCE((SELECT string_agg(l.name_snapshot, ' + ' ORDER BY l.position) FROM appointment_services l WHERE l.appointment_id=a.id),sv.name) AS service_name,
                    ARRAY(SELECT l.service_id FROM appointment_services l WHERE l.appointment_id=a.id ORDER BY l.position) AS service_ids,
                    a.resource_id, a.rescheduled_from_id, br.city, br.address_line1,
                    COALESCE(b.settings->>'cancellationWindowMinutes','60')::numeric AS window_minutes,
                    (SELECT d.full_name FROM customer_dependents d WHERE d.id=a.dependent_id AND d.user_id=$1) AS attendee,
                    (SELECT r.rating FROM reviews r WHERE r.appointment_id=a.id AND r.customer_user_id=$1) AS review_rating,
                    COALESCE((SELECT json_agg(json_build_object('name',e.event_type,'at',e.created_at) ORDER BY e.created_at,e.id) FROM appointment_events e WHERE e.appointment_id=a.id),'[]') AS events,
                    a.status, a.starts_at, a.ends_at, a.price_minor, a.currency, a.payment_status,
                    a.reason, a.created_at
             FROM appointments a
             JOIN businesses b ON b.id = a.business_id
             JOIN business_branches br ON br.id = a.branch_id
             JOIN provider_profiles pp ON pp.id = a.provider_id
             JOIN services sv ON sv.id = a.service_id
             WHERE a.customer_user_id = $1
             ORDER BY a.starts_at DESC`,
          [userId],
        ),
        this.queueFeed(client, userId),
        client.query(
          `SELECT m.id, m.business_id, b.name AS business_name, b.slug AS business_slug,
                    br.name AS home_branch_name, m.plan_snapshot->>'name' AS plan_name,
                    m.plan_id,m.home_branch_id,mp.price_minor::int AS price,mp.currency,mp.is_active AS renewable,mp.duration_unit,mp.duration_count,
                    (now() AT TIME ZONE coalesce(br.timezone,'Asia/Kolkata'))::date::text AS today,
                    (m.plan_snapshot->>'maxFreezeDays')::int AS freeze_days,(m.plan_snapshot->>'maxFreezeCount')::int AS freeze_count,
                    m.plan_snapshot->>'branchScope' AS scope,
                    EXISTS(SELECT 1 FROM memberships n WHERE n.renewed_from_id=m.id AND n.status!='cancelled') AS renewed,
                    ARRAY(SELECT pp.display_name FROM trainer_assignments ta JOIN provider_profiles pp ON pp.id=ta.provider_id WHERE ta.membership_id=m.id AND ta.is_active) AS trainers,
                    COALESCE((SELECT json_agg(json_build_object('starts',f.starts_on,'ends',f.ends_on,'status',f.status) ORDER BY f.starts_on DESC) FROM membership_freezes f WHERE f.membership_id=m.id AND f.status<>'cancelled'),'[]') AS freezes,
                    m.status, m.starts_on::text, m.ends_on::text, m.total_frozen_days, m.created_at
             FROM memberships m
             JOIN businesses b ON b.id = m.business_id
             LEFT JOIN membership_plans mp ON mp.id=m.plan_id LEFT JOIN business_branches br ON br.id = m.home_branch_id
             WHERE m.customer_user_id = $1
             ORDER BY m.created_at DESC`,
          [userId],
        ),
        client.query(
          `SELECT cb.id,cb.class_session_id,cs.status AS session_status,(SELECT display_name FROM provider_profiles WHERE id=cs.trainer_provider_id) AS trainer, cb.status, cb.waitlist_position, cb.booked_at,
                    cs.title, cs.starts_at, cs.ends_at, b.name AS business_name, br.name AS branch_name
             FROM class_bookings cb
             JOIN class_sessions cs ON cs.id = cb.class_session_id
             JOIN businesses b ON b.id = cs.business_id
             JOIN business_branches br ON br.id = cs.branch_id
             WHERE cb.customer_user_id = $1
             ORDER BY cs.starts_at DESC`,
          [userId],
        ),
        client.query(
          `SELECT ar.id,ar.checked_in_at,ar.checked_out_at,ar.method,b.name AS business_name,br.name AS branch_name,f.name AS facility_name
            FROM attendance_records ar JOIN memberships m ON m.id=ar.membership_id
            JOIN businesses b ON b.id=ar.business_id JOIN business_branches br ON br.id=ar.branch_id
            LEFT JOIN facilities f ON f.id=ar.facility_id WHERE m.customer_user_id=$1 ORDER BY ar.checked_in_at DESC`,
          [userId],
        ),
        client.query(
          `SELECT po.id, po.business_id, b.name AS business_name, po.purpose, po.amount_minor,
                    po.currency, po.status, po.paid_at, po.created_at
             FROM payment_orders po
             JOIN businesses b ON b.id = po.business_id
             WHERE po.customer_user_id = $1
             ORDER BY po.created_at DESC`,
          [userId],
        ),
        client.query(
          `SELECT id, full_name, relationship, date_of_birth::text, gender
             FROM customer_dependents
             WHERE user_id = $1
             ORDER BY created_at ASC`,
          [userId],
        ),
        this.inbox(client, userId),
      ]);

      return {
        profile: profileRes.rows[0],
        appointments: appointmentsRes.rows,
        queues: queuesRes.rows,
        memberships: membershipsRes.rows,
        classBookings: classBookingsRes.rows,
        attendance: attendanceRes.rows,
        payments: paymentsRes.rows,
        dependents: dependentsRes.rows,
        notifications: notificationsRes.rows,
      };
    });
  }

  async removeDependent(userId: string, id: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const row = await client.query(
        'SELECT id FROM customer_dependents WHERE user_id=$1 AND id::text=$2 FOR UPDATE',
        [userId, id],
      );
      if (!row.rowCount)
        throw new NotFoundException('Family member not found.');
      if (
        (
          await client.query(
            'SELECT 1 FROM appointments WHERE dependent_id=$1 LIMIT 1',
            [id],
          )
        ).rowCount
      )
        throw new BadRequestException(
          'This member is linked to an appointment and must stay in your family history.',
        );
      await client.query(
        'DELETE FROM customer_dependents WHERE user_id=$1 AND id=$2',
        [userId, id],
      );
      return { removed: true };
    });
  }
  async addDependent(
    userId: string,
    input: {
      fullName: string;
      relationship?: string;
      dateOfBirth?: string;
      gender?: string;
    },
    id?: string,
  ) {
    const name =
      typeof input.fullName === 'string' ? input.fullName.trim() : '';
    const dob = input.dateOfBirth;
    if (
      !name ||
      name.length > 100 ||
      (input.relationship &&
        !['child', 'parent', 'spouse', 'other', 'sibling'].includes(
          input.relationship,
        )) ||
      (input.gender && !['male', 'female', 'other'].includes(input.gender))
    )
      throw new BadRequestException('Check the name and family details.');
    if (
      dob &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
        !Number.isFinite(Date.parse(dob)) ||
        new Date(dob).toISOString().slice(0, 10) !== dob ||
        dob >
          new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }))
    )
      throw new BadRequestException('Enter a valid date of birth.');
    return this.db.withUserTransaction(userId, async (client) => {
      const params = [
        userId,
        name,
        input.relationship || null,
        dob || null,
        input.gender || null,
      ];
      const result = await client.query(
        (id
          ? 'UPDATE customer_dependents SET full_name=$2,relationship=$3,date_of_birth=$4,gender=$5,updated_at=now() WHERE user_id=$1 AND id::text=$6'
          : 'INSERT INTO customer_dependents(user_id,full_name,relationship,date_of_birth,gender) VALUES($1,$2,$3,$4,$5)') +
          ' RETURNING id,full_name,relationship,date_of_birth::text,gender',
        id ? [...params, id] : params,
      );
      if (!result.rowCount)
        throw new NotFoundException('Family member not found.');
      return result.rows[0];
    });
  }

  async getNotificationPreferences(userId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT channel, event_type, enabled
         FROM notification_preferences
         WHERE user_id = $1
         ORDER BY channel, event_type`,
        [userId],
      );
      return res.rows;
    });
  }

  async setNotificationPreference(
    userId: string,
    input: { channel: string; eventType: string; enabled: boolean },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO notification_preferences (user_id, channel, event_type, enabled)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (user_id, channel, event_type)
         DO UPDATE SET enabled = EXCLUDED.enabled
         RETURNING channel, event_type, enabled`,
        [userId, input.channel, input.eventType, input.enabled],
      );
      return res.rows[0];
    });
  }

  async markNotificationRead(userId: string, notificationId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `UPDATE notifications
         SET status = 'read'
         WHERE id = $1 AND user_id = $2 AND channel='in_app' AND status IN ('sent','delivered','read')
         RETURNING id, status`,
        [notificationId, userId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Notification not found.');
      }
      return res.rows[0];
    });
  }

  async registerPushDevice(
    userId: string,
    input: { platform: 'web' | 'android' | 'ios'; token: string },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO push_devices (user_id, platform, token, last_seen_at)
         VALUES ($1,$2,$3,now())
         ON CONFLICT (token)
         DO UPDATE SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, last_seen_at = now()
         RETURNING id, platform, last_seen_at`,
        [userId, input.platform, input.token.trim()],
      );
      return res.rows[0];
    });
  }

  async unregisterPushDevice(userId: string, token: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      await client.query(
        `DELETE FROM push_devices WHERE user_id = $1 AND token = $2`,
        [userId, token],
      );
      return { removed: true };
    });
  }
}

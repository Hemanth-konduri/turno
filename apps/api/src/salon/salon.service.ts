import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ResourceType } from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class SalonService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  async listServiceCategories(userId: string, businessId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT id, business_id, name, sort_order
         FROM service_categories
         WHERE business_id = $1
         ORDER BY sort_order ASC, name ASC`,
        [businessId],
      );
      return res.rows;
    });
  }

  async createServiceCategory(
    userId: string,
    businessId: string,
    input: { name: string; sortOrder?: number },
  ) {
    if (!input.name?.trim()) {
      throw new BadRequestException('Category name is required.');
    }
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO service_categories (business_id, name, sort_order)
         VALUES ($1,$2,$3)
         RETURNING id, business_id, name, sort_order`,
        [businessId, input.name.trim(), input.sortOrder ?? 0],
      );
      return res.rows[0];
    });
  }

  async listResources(
    userId: string,
    businessId: string,
    branchId?: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT r.id, r.business_id, r.branch_id, br.name AS branch_name,
                r.name, r.resource_type, r.is_active
         FROM resources r
         JOIN business_branches br ON br.id = r.branch_id
         WHERE r.business_id = $1
           AND ($2::uuid IS NULL OR r.branch_id = $2)
         ORDER BY r.name ASC`,
        [businessId, branchId ?? null],
      );
      return res.rows;
    });
  }

  async createResource(
    userId: string,
    businessId: string,
    input: {
      branchId: string;
      name: string;
      resourceType: ResourceType;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO resources (business_id, branch_id, name, resource_type)
         VALUES ($1,$2,$3,$4)
         RETURNING id, business_id, branch_id, name, resource_type, is_active`,
        [businessId, input.branchId, input.name.trim(), input.resourceType],
      );
      return res.rows[0];
    });
  }

  async getProviderSkills(
    userId: string,
    businessId: string,
    providerId: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT ps.provider_id, ps.service_id, s.name AS service_name,
                s.duration_minutes, s.price_minor,
                ps.price_override_minor, ps.duration_override_minutes
         FROM provider_services ps
         JOIN services s ON s.id = ps.service_id
         WHERE ps.business_id = $1 AND ps.provider_id = $2
         ORDER BY s.sort_order ASC, s.name ASC`,
        [businessId, providerId],
      );
      return res.rows;
    });
  }

  async setProviderSkills(
    userId: string,
    businessId: string,
    providerId: string,
    skills: Array<{
      serviceId: string;
      priceOverrideMinor?: number | null;
      durationOverrideMinutes?: number | null;
    }>,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const provCheck = await client.query<{ id: string }>(
        `SELECT id FROM provider_profiles WHERE id = $1 AND business_id = $2`,
        [providerId, businessId],
      );
      if (!provCheck.rows[0]) {
        throw new NotFoundException('Provider not found.');
      }

      await client.query(
        `DELETE FROM provider_services WHERE business_id = $1 AND provider_id = $2`,
        [businessId, providerId],
      );

      for (const skill of skills) {
        await client.query(
          `INSERT INTO provider_services (
             provider_id, service_id, business_id, price_override_minor, duration_override_minutes
           ) VALUES ($1,$2,$3,$4,$5)`,
          [
            providerId,
            skill.serviceId,
            businessId,
            skill.priceOverrideMinor ?? null,
            skill.durationOverrideMinutes ?? null,
          ],
        );
      }

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'provider.skills_update',
        entityType: 'provider_profile',
        entityId: providerId,
        afterData: { serviceCount: skills.length },
      });

      return { providerId, assignedCount: skills.length };
    });
  }

  async listBusinessCustomers(
    userId: string,
    businessId: string,
    q?: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT bc.id, bc.full_name, bc.phone, bc.email, bc.tags, bc.first_seen_at, bc.last_seen_at,
                (SELECT count(*)::int FROM appointments a WHERE a.business_customer_id = bc.id AND a.status = 'completed') AS completed_visits
         FROM business_customers bc
         WHERE bc.business_id = $1
           AND ($2::text IS NULL OR bc.full_name ILIKE '%' || $2 || '%' OR COALESCE(bc.phone,'') ILIKE '%' || $2 || '%')
         ORDER BY bc.last_seen_at DESC NULLS LAST, bc.created_at DESC
         LIMIT 100`,
        [businessId, q?.trim() || null],
      );
      return res.rows;
    });
  }

  async getCustomerHistory(
    userId: string,
    businessId: string,
    customerId: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const custRes = await client.query(
        `SELECT id, full_name, phone, email, notes, tags, first_seen_at, last_seen_at
         FROM business_customers WHERE id = $1 AND business_id = $2`,
        [customerId, businessId],
      );
      if (!custRes.rows[0]) {
        throw new NotFoundException('Customer record not found.');
      }

      const [apptsRes, queuesRes] = await Promise.all([
        client.query(
          `SELECT a.id, a.status, a.starts_at, a.ends_at, a.price_minor, a.currency,
                  pp.display_name AS provider_name, sv.name AS primary_service_name
           FROM appointments a
           JOIN provider_profiles pp ON pp.id = a.provider_id
           JOIN services sv ON sv.id = a.service_id
           WHERE a.business_id = $1 AND a.business_customer_id = $2
           ORDER BY a.starts_at DESC
           LIMIT 50`,
          [businessId, customerId],
        ),
        client.query(
          `SELECT qe.id, qe.token_label, qe.status, qe.joined_at, qe.completed_at
           FROM queue_entries qe
           WHERE qe.business_id = $1 AND qe.business_customer_id = $2
           ORDER BY qe.joined_at DESC
           LIMIT 30`,
          [businessId, customerId],
        ),
      ]);

      return {
        customer: custRes.rows[0],
        appointments: apptsRes.rows,
        queueHistory: queuesRes.rows,
      };
    });
  }

  async getSalonReport(userId: string, businessId: string, days = 30) {
    const windowDays = Math.min(Math.max(days, 1), 365);
    return this.db.withUserTransaction(userId, async (client) => {
      const [salesByService, stylistUtilization, repeatStats] =
        await Promise.all([
          client.query(
            `SELECT sv.id AS service_id, sv.name AS service_name,
                    count(*)::int AS bookings_count,
                    COALESCE(SUM(COALESCE(aps.price_minor, a.price_minor)), 0)::bigint::text AS gross_minor
             FROM appointments a
             LEFT JOIN appointment_services aps ON aps.appointment_id = a.id
             JOIN services sv ON sv.id = COALESCE(aps.service_id, a.service_id)
             WHERE a.business_id = $1
               AND a.status = 'completed'
               AND a.starts_at >= now() - make_interval(days => $2)
             GROUP BY sv.id, sv.name
             ORDER BY gross_minor::bigint DESC`,
            [businessId, windowDays],
          ),
          client.query(
            `SELECT pp.id AS provider_id, pp.display_name,
                    count(a.id)::int AS completed_appointments,
                    COALESCE(SUM(EXTRACT(EPOCH FROM (a.ends_at - a.starts_at)) / 60.0), 0)::int AS booked_minutes
             FROM provider_profiles pp
             LEFT JOIN appointments a
               ON a.provider_id = pp.id
              AND a.status = 'completed'
              AND a.starts_at >= now() - make_interval(days => $2)
             WHERE pp.business_id = $1
             GROUP BY pp.id, pp.display_name
             ORDER BY completed_appointments DESC`,
            [businessId, windowDays],
          ),
          client.query<{
            total_customers: string;
            repeat_customers: string;
          }>(
            `SELECT
               count(*)::text AS total_customers,
               count(*) FILTER (WHERE visit_count >= 2)::text AS repeat_customers
             FROM (
               SELECT business_customer_id, count(*) AS visit_count
               FROM appointments
               WHERE business_id = $1 AND status = 'completed'
                 AND starts_at >= now() - make_interval(days => $2)
               GROUP BY business_customer_id
             ) t`,
            [businessId, windowDays],
          ),
        ]);

      const totalCust = Number(repeatStats.rows[0]?.total_customers ?? 0);
      const repeatCust = Number(repeatStats.rows[0]?.repeat_customers ?? 0);

      return {
        windowDays,
        salesByService: salesByService.rows.map((r) => ({
          serviceId: r.service_id,
          serviceName: r.service_name,
          bookingsCount: r.bookings_count,
          grossMinor: Number(r.gross_minor),
        })),
        stylistUtilization: stylistUtilization.rows,
        repeatCustomers: {
          totalCustomers: totalCust,
          repeatCustomers: repeatCust,
          repeatRatePct:
            totalCust > 0 ? Math.round((repeatCust / totalCust) * 100) : 0,
        },
      };
    });
  }

  async respondToReview(
    userId: string,
    businessId: string,
    reviewId: string,
    response: string,
  ) {
    if (!response?.trim()) {
      throw new BadRequestException('Response text is required.');
    }
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `UPDATE reviews
         SET business_response = $3, responded_at = now()
         WHERE id = $1 AND business_id = $2
         RETURNING id, business_response, responded_at`,
        [reviewId, businessId, response.trim()],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Review not found.');
      }

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'review.respond',
        entityType: 'review',
        entityId: reviewId,
      });

      return res.rows[0];
    });
  }
}

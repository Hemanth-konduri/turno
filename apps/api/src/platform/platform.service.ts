import { sendOnboardingEmail } from './onboarding-email';
import { validDocumentTypes } from '../businesses/application-requirements';
import { generateOpaqueToken, sha256Buffer } from '../auth/crypto.util';
import { loadConfig } from '../config/env';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  calculateCommissionMinor,
  type AdminBusinessApplicationDto,
} from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class PlatformService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  async getOverview(adminUserId: string) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query<{
        total_businesses: string;
        approved_businesses: string;
        pending_businesses: string;
        total_customers: string;
        total_appointments: string;
        active_queues: string;
        paid_revenue_minor: string;
      }>(
        `SELECT
           (SELECT count(*) FROM businesses WHERE deleted_at IS NULL)::text AS total_businesses,
           (SELECT count(*) FROM businesses WHERE status = 'approved' AND deleted_at IS NULL)::text AS approved_businesses,
           (SELECT count(*) FROM businesses WHERE status = 'pending_review' AND deleted_at IS NULL)::text AS pending_businesses,
           (SELECT count(*) FROM users WHERE status = 'active')::text AS total_customers,
           (SELECT count(*) FROM appointments)::text AS total_appointments,
           (SELECT count(*) FROM queue_sessions WHERE status IN ('open','paused'))::text AS active_queues,
           (SELECT COALESCE(sum(amount_minor),0) FROM payment_orders WHERE status = 'paid')::text AS paid_revenue_minor`,
      );
      const row = res.rows[0];
      return {
        totalBusinesses: Number(row.total_businesses),
        approvedBusinesses: Number(row.approved_businesses),
        pendingBusinesses: Number(row.pending_businesses),
        totalCustomers: Number(row.total_customers),
        totalAppointments: Number(row.total_appointments),
        activeQueues: Number(row.active_queues),
        paidRevenueMinor: Number(row.paid_revenue_minor),
      };
    });
  }

  async listApplications(
    adminUserId: string,
    statusFilter?: string,
  ): Promise<AdminBusinessApplicationDto[]> {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query<{
        id: string;
        name: string;
        slug: string;
        category_code: 'hospital' | 'salon' | 'gym';
        status:
          'draft' | 'pending_review' | 'approved' | 'rejected' | 'suspended';
        contact_email: string | null;
        contact_phone: string | null;
        mobile_verified: boolean;
        team_size: string | null;
        details_requested: boolean;
        assisted_onboarding: boolean;
        published: boolean;
        owner_email: string;
        legal_name: string;
        description: string;
        branch: unknown; metrics:AdminBusinessApplicationDto['metrics'];subscription:AdminBusinessApplicationDto['subscription'];
        owner_name: string;
        created_at: string;
        documents: Array<{
          id: string;
          docType: string;
          storagePath: string;
          status: string;
        }>;
      }>(
        `SELECT
           b.id, b.name, b.slug, b.category_code, b.status, b.contact_email, b.contact_phone,b.application_mobile_verified_at IS NOT NULL AS mobile_verified,b.legal_name,b.description,(SELECT row_to_json(br) FROM business_branches br WHERE br.business_id=b.id ORDER BY br.created_at LIMIT 1) AS branch,
           b.settings->>'onboardingStaffSize' AS team_size,
           b.settings ? 'verificationRequest' AS details_requested,
           b.settings ? 'onboardingCity' AS assisted_onboarding,
           (b.status='approved' AND b.settings->>'websitePublished' IS DISTINCT FROM 'false') AS published,
           u.email AS owner_email,u.full_name AS owner_name, b.created_at::text,
           (SELECT json_build_object('plan',bs.plan_code,'status',bs.status,'end',bs.current_period_end)
            FROM business_subscriptions bs WHERE bs.business_id=b.id
            ORDER BY (bs.status IN ('active','trialing','past_due')) DESC,bs.created_at DESC LIMIT 1) AS subscription,
           json_build_object(
             'branches',(SELECT count(*) FROM business_branches br WHERE br.business_id=b.id),
             'customers',(SELECT count(*) FROM business_customers c WHERE c.business_id=b.id),
             'appointments',(SELECT count(*) FROM appointments a WHERE a.business_id=b.id),
             'queues',(SELECT count(*) FROM queue_sessions q WHERE q.business_id=b.id AND q.status IN ('open','paused')),
             'waiting',(SELECT count(*) FROM queue_sessions q JOIN queue_entries e ON e.queue_session_id=q.id
               WHERE q.business_id=b.id AND q.status IN ('open','paused') AND e.status='waiting')
           ) AS metrics,
           COALESCE(
             json_agg(
               json_build_object(
                 'id', vd.id,
                 'docType', vd.doc_type,'notes',vd.notes,
                 'storagePath', vd.storage_path,
                 'status', CASE WHEN vd.expires_on < CURRENT_DATE THEN 'expired' ELSE vd.status END, 'rejectionReason', vd.rejection_reason, 'expiresOn', vd.expires_on::text, 'reviewedAt', vd.reviewed_at, 'createdAt', vd.created_at
               )
              ORDER BY vd.created_at DESC, vd.id DESC) FILTER (WHERE vd.id IS NOT NULL),
             '[]'
           ) AS documents
         FROM businesses b
         JOIN users u ON u.id = b.owner_user_id
         LEFT JOIN verification_documents vd ON vd.business_id = b.id
         WHERE b.deleted_at IS NULL
           AND ($1::text IS NULL OR b.status = $1)
         GROUP BY b.id,u.email, u.full_name
         ORDER BY b.created_at DESC`,
        [statusFilter || null],
      );

      return res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        categoryCode: r.category_code,
        status: r.status,
        contactEmail:r.contact_email,ownerEmail:r.owner_email,metrics:r.metrics,subscription:r.subscription,
        contactPhone: r.contact_phone,
        mobileVerified: r.mobile_verified,
        teamSize: r.team_size,
        detailsRequested: r.details_requested,
        assistedOnboarding: r.assisted_onboarding,
        published: r.published,
        legalName: r.legal_name,
        description: r.description,
        branch: r.branch,
        ownerName: r.owner_name,
        createdAt: r.created_at,
        documents: r.documents,
      }));
    });
  }

  async applicationDocument(adminUserId: string, id: string) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const row = (
        await client.query(
          'SELECT document_pdf,storage_path FROM verification_documents WHERE id=$1',
          [id],
        )
      ).rows[0];
      if (!row) throw new NotFoundException();
      return {
        pdf: row.document_pdf?.toString('base64'),
        storagePath: row.storage_path,
      };
    });
  }

  async reviewDocument(adminUserId: string, businessId: string, documentId: string, status: string, reason?: string, expiresOn?: string) {
    if (!['approved', 'pending', 'rejected'].includes(status)) {
      throw new BadRequestException('Choose a valid document decision.');
    }
    if (status === 'rejected' && (typeof reason !== 'string' || !reason.trim() || reason.length > 1500)) {
      throw new BadRequestException('Enter a document rejection reason.');
    }
    if (expiresOn) {
      const date = new Date(expiresOn + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) ||
          !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== expiresOn) {
        throw new BadRequestException('Enter a valid expiry date.');
      }
    }
    if (status === 'approved' && expiresOn && expiresOn < new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('An expired document cannot be verified.');
    }
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const business = await client.query(
        "SELECT id FROM businesses WHERE id=$1 AND status='pending_review' FOR UPDATE",
        [businessId],
      );
      if (!business.rowCount) throw new BadRequestException('This application is outside the review queue.');
      const document = await client.query(
        'UPDATE verification_documents SET status=$3, reviewed_by=$4, reviewed_at=now(), rejection_reason=$5, expires_on=$6::date WHERE id=$1 AND business_id=$2',
        [documentId, businessId, status, adminUserId, status === 'rejected' ? reason?.trim() : null, expiresOn || null],
      );
      if (!document.rowCount) throw new NotFoundException('Document not found.');
      await this.rbac.writeAuditLog(client, {
        businessId, actorUserId: adminUserId, actorKind: 'super_admin',
        action: 'verification_document.' + status,
        entityType: 'verification_document', entityId: documentId,
        reason: status === 'rejected' ? reason?.trim() : undefined,
        afterData: { status, expiresOn: expiresOn || null },
      });
      return { status };
    });
  }

  async requestBusinessDetails(adminUserId: string, businessId: string, instructions: unknown) {
    if (typeof instructions !== 'string' || instructions.trim().length > 1500) {
      throw new BadRequestException('Enter instructions up to 1,500 characters.');
    }
    const note = instructions.trim() || 'Please upload the documents listed on your verification page.';
    const business = await this.db.withUserTransaction(adminUserId, async (client) => {
      const updated = (await client.query<{ name: string; email: string }>(
        `UPDATE businesses b SET settings=jsonb_set(b.settings,'{verificationRequest}',to_jsonb($2::text))
           FROM users u WHERE b.id=$1 AND b.owner_user_id=u.id AND b.status='draft'
           AND b.deleted_at IS NULL AND b.settings ? 'onboardingCity' AND u.email_verified_at IS NOT NULL
           RETURNING b.name,u.email`, [businessId,note],
      )).rows[0];
      if (!updated) throw new BadRequestException('Document requests are available for new business drafts.');
      await this.rbac.writeAuditLog(client,{businessId,actorUserId:adminUserId,actorKind:'super_admin',action:'business.details_requested',entityType:'business',entityId:businessId,reason:note});
      return updated;
    });
    const link = loadConfig().webUrl + '/business/onboarding/' + encodeURIComponent(businessId);
    const sent = await sendOnboardingEmail({
      to: business.email,
      subject: 'Submit your Turno verification documents',
      text: 'Turno is ready to verify ' + business.name + '. Sign in with your verified business email to upload your documents.\n\n' + note + '\n\n' + link,
    });
    if (sent) return { delivery: 'sent', email: business.email };
    return { delivery:'manual',email:business.email,link };
  }

  async decideApplication(
    adminUserId: string,
    businessId: string,
    decision: 'approved' | 'rejected' | 'suspended',
    reason?: string,
    subdomain?: string,
  ) {
    if (!['approved', 'rejected', 'suspended'].includes(decision)) {
      throw new BadRequestException('Invalid business decision.');
    }

    const result = await this.db.withUserTransaction(
      adminUserId,
      async (client) => {
        const existing = await client.query<{ status: string; email: string }>(
          `SELECT b.status,u.email FROM businesses b JOIN users u ON u.id=b.owner_user_id WHERE b.id=$1 FOR UPDATE OF b`,
          [businessId],
        );
        if (!existing.rows[0]) {
          throw new NotFoundException('Business not found.');
        }

        if (decision === 'approved' && existing.rows[0].status !== 'approved') {
          if (existing.rows[0].status !== 'pending_review') {
            throw new BadRequestException('The application must be pending review.');
          }
          const documents = await client.query<{ status: string }>(
            `SELECT DISTINCT ON (doc_type) CASE WHEN expires_on < CURRENT_DATE THEN 'expired' ELSE status END AS status
             FROM verification_documents WHERE business_id=$1 ORDER BY doc_type, created_at DESC, id DESC`,
            [businessId],
          );
          if (!documents.rowCount || documents.rows.some((doc) => doc.status !== 'approved')) {
            throw new BadRequestException('Verify the latest document for each item before approving.');
          }
        }

        if (decision !== 'approved' && !reason?.trim())
          throw new BadRequestException('Provide a reason for the applicant.');
        const res = await client.query(
          `UPDATE businesses
         SET status = $2,
             status_reason = $3,
             approved_at = CASE WHEN $2 = 'approved' THEN COALESCE(approved_at, now()) ELSE approved_at END,
             approved_by = CASE WHEN $2 = 'approved' THEN $4 ELSE approved_by END
         WHERE id = $1
         RETURNING id, slug, status, status_reason`,
          [businessId, decision, reason ?? null, adminUserId],
        );

        let activationUrl: string | undefined;
        let website: string | undefined;
        if (decision === 'approved') {
          const label = (subdomain || res.rows[0].slug).toLowerCase();
          if (
            !/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(label) ||
            ['admin', 'www', 'api', 'staff', 'mail', 'app'].includes(label)
          )
            throw new BadRequestException('Choose another website address.');
          if (
            process.env.NODE_ENV === 'production' &&
            process.env.PLATFORM_WILDCARD_TLS_READY !== 'true'
          )
            throw new BadRequestException(
              'Configure the wildcard DNS and HTTPS certificate before assigning a website.',
            );
          const host = label + '.' + loadConfig().platformBaseDomain;
          if (
            [process.env.ADMIN_ORIGIN, process.env.WEB_URL].some(
              (url) => url && new URL(url).hostname === host,
            )
          )
            throw new BadRequestException('Reserved domain.');
          const mapped = await client.query(
            "SELECT host FROM business_domains WHERE business_id=$1 AND kind='platform_subdomain'",
            [businessId],
          );
          if (mapped.rows[0] && mapped.rows[0].host !== host)
            throw new BadRequestException(
              'This business already has an official domain.',
            );
          if (!mapped.rowCount)
            await client.query(
              "INSERT INTO business_domains(business_id,host,kind,is_primary,verified_at,ssl_status) VALUES($1,$2,'platform_subdomain',NOT EXISTS (SELECT 1 FROM business_domains WHERE business_id=$1 AND is_primary),now(),'active')",
              [businessId, host],
            );
          website = 'https://' + host;
          const owner = await client.query(
            'SELECT m.status FROM business_members m JOIN businesses b ON b.id=m.business_id AND b.owner_user_id=m.user_id WHERE b.id=$1',
            [businessId],
          );
          if (owner.rows[0]?.status === 'invited') {
            const token = generateOpaqueToken();
            await client.query(
              "INSERT INTO owner_activations VALUES($1,$2,now()+interval '24 hours') ON CONFLICT(business_id) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at",
              [businessId, sha256Buffer(token)],
            );
            activationUrl =
              loadConfig().webUrl +
              '/business/activate?slug=' +
              encodeURIComponent(res.rows[0].slug) +
              '#' +
              token;
          }
        }

        await this.rbac.writeAuditLog(client, {
          businessId,
          actorUserId: adminUserId,
          actorKind: 'super_admin',
          action: `business.${decision}`,
          entityType: 'business',
          entityId: businessId,
          beforeData: { status: existing.rows[0].status },
          afterData: { status: decision },
          reason: reason ?? null,
        });

        if (decision !== existing.rows[0].status) {
          await client.query(
            "INSERT INTO notifications(business_id,user_id,channel,event_type,related_type,related_id,status) SELECT id,owner_user_id,'in_app',$2,'business_application',id,'sent' FROM businesses WHERE id=$1",
            [businessId, 'application.' + (decision === 'rejected' ? 'changes_required' : decision)],
          );
        }
        if (decision !== 'approved') {
          await client.query(
            'DELETE FROM owner_activations WHERE business_id=$1',
            [businessId],
          );
          await client.query(
            'DELETE FROM portal_sessions WHERE business_id=$1',
            [businessId],
          );
          await client.query(
            'DELETE FROM portal_challenges WHERE business_id=$1',
            [businessId],
          );
        }
        return {
          ...res.rows[0],
          email: existing.rows[0].email,
          website,
          activationUrl,
          staffUrl:
            loadConfig().webUrl +
            '/business/login?slug=' +
            encodeURIComponent(res.rows[0].slug),
        };
      },
    );
    if (result.activationUrl && await sendOnboardingEmail({
      to: result.email,
      subject: 'Activate your approved Turno workspace',
      text: [
        'Your Turno application is approved. Use this single-use link within 24 hours to register your passkey.',
        result.activationUrl,
        'Customer website: ' + result.website,
        'Staff sign-in: ' + result.staffUrl,
      ].join('\n\n'),
    })) {
      return { ...result, delivery: 'sent', activationUrl: undefined };
    }
    return { ...result, delivery: result.activationUrl ? 'manual' : undefined };
  }

  async listPlans(adminUserId: string) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query(
        `SELECT code, name, price_minor, currency, billing_interval, limits, features, commission_bps, is_active
         FROM platform_plans ORDER BY price_minor ASC`,
      );
      return res.rows;
    });
  }

  async listAuditLogs(adminUserId: string, limit = 50) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query(
        `SELECT id, business_id, actor_user_id, actor_kind, action, entity_type, entity_id, reason, created_at
         FROM audit_logs
         ORDER BY created_at DESC
         LIMIT $1`,
        [Math.min(limit, 200)],
      );
      return res.rows;
    });
  }

  async updatePlan(
    adminUserId: string,
    planCode: string,
    patch: {
      name?: string;
      priceMinor?: number;
      limits?: Record<string, number>;
      features?: Record<string, unknown>;
      commissionBps?: number;
      isActive?: boolean;
    },
  ) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query(
        `UPDATE platform_plans
         SET name = COALESCE($2, name),
             price_minor = COALESCE($3, price_minor),
             limits = CASE WHEN $4::jsonb IS NOT NULL THEN limits || $4::jsonb ELSE limits END,
             features = CASE WHEN $5::jsonb IS NOT NULL THEN features || $5::jsonb ELSE features END,
             commission_bps = COALESCE($6, commission_bps),
             is_active = COALESCE($7, is_active)
         WHERE code = $1
         RETURNING code, name, price_minor, currency, billing_interval, limits, features, commission_bps, is_active`,
        [
          planCode,
          patch.name ?? null,
          patch.priceMinor ?? null,
          patch.limits ? JSON.stringify(patch.limits) : null,
          patch.features ? JSON.stringify(patch.features) : null,
          patch.commissionBps ?? null,
          patch.isActive ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException(`SaaS plan "${planCode}" not found.`);
      }
      await this.rbac.writeAuditLog(client, {
        businessId: null,
        actorUserId: adminUserId,
        actorKind: 'super_admin',
        action: 'platform_plan.update',
        entityType: 'platform_plan',
        afterData: { planCode, ...patch },
      });
      return res.rows[0];
    });
  }

  async assignBusinessSubscription(
    adminUserId: string,
    businessId: string,
    input: {
      planCode: string;
      status?: 'trialing' | 'active' | 'past_due' | 'cancelled';
      limitsOverride?: Record<string, number>;
      periodDays?: number;
    },
  ) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const planRes = await client.query<{ code: string }>(
        `SELECT code FROM platform_plans WHERE code = $1`,
        [input.planCode],
      );
      if (!planRes.rows[0]) {
        throw new NotFoundException(`Plan "${input.planCode}" not found.`);
      }

      await client.query('SELECT id FROM businesses WHERE id=$1 FOR UPDATE', [businessId]);
      // Close previous live subscription
      await client.query(
        `UPDATE business_subscriptions
         SET status = 'cancelled', updated_at = now()
         WHERE business_id = $1 AND status IN ('trialing','active','past_due')`,
        [businessId],
      );

      const res = await client.query(
        `INSERT INTO business_subscriptions (
           business_id, plan_code, status, current_period_start, current_period_end, limits_override
         ) VALUES ($1,$2,$3,now(),now() + make_interval(days => $4),$5::jsonb)
         RETURNING id, business_id, plan_code, status, current_period_start, current_period_end, limits_override`,
        [
          businessId,
          input.planCode,
          input.status ?? 'active',
          input.periodDays ?? 30,
          JSON.stringify(input.limitsOverride ?? {}),
        ],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: adminUserId,
        actorKind: 'super_admin',
        action: 'business_subscription.assign',
        entityType: 'business_subscription',
        entityId: res.rows[0].id,
        afterData: input,
      });

      return res.rows[0];
    });
  }

  async getReconciliationSummary(adminUserId: string, days = 30) {
    const windowDays = Math.min(Math.max(days, 1), 365);
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query<{
        business_id: string;
        business_name: string;
        plan_code: string | null;
        commission_bps: number | null;
        paid_orders: string;
        gross_minor: string;
        refunded_minor: string;
      }>(
        `SELECT
           b.id AS business_id,
           b.name AS business_name,
           pp.code AS plan_code,
           pp.commission_bps,
           count(po.id) FILTER (WHERE po.status = 'paid')::text AS paid_orders,
           COALESCE(SUM(po.amount_minor) FILTER (WHERE po.status IN ('paid','partially_refunded','refunded')), 0)::text AS gross_minor,
           COALESCE((
             SELECT SUM(rf.amount_minor) FROM refunds rf
             WHERE rf.business_id = b.id AND rf.status = 'processed'
               AND rf.created_at >= now() - make_interval(days => $1)
           ), 0)::text AS refunded_minor
         FROM businesses b
         LEFT JOIN business_subscriptions bs
           ON bs.business_id = b.id AND bs.status IN ('trialing','active','past_due')
         LEFT JOIN platform_plans pp ON pp.code = bs.plan_code
         LEFT JOIN payment_orders po
           ON po.business_id = b.id AND po.created_at >= now() - make_interval(days => $1)
         WHERE b.deleted_at IS NULL
         GROUP BY b.id, b.name, pp.code, pp.commission_bps
         ORDER BY gross_minor::bigint DESC`,
        [windowDays],
      );

      const rows = res.rows.map((r) => {
        const grossMinor = Number(r.gross_minor);
        const refundedMinor = Number(r.refunded_minor);
        const netCollectedMinor = Math.max(0, grossMinor - refundedMinor);
        const bps = r.commission_bps ?? 0;
        const { commissionMinor, netMinor } = calculateCommissionMinor(
          netCollectedMinor,
          bps,
        );
        return {
          businessId: r.business_id,
          businessName: r.business_name,
          planCode: r.plan_code ?? 'free',
          commissionBps: bps,
          paidOrders: Number(r.paid_orders),
          grossMinor,
          refundedMinor,
          platformCommissionMinor: commissionMinor,
          businessNetPayoutMinor: netMinor,
        };
      });

      return {
        windowDays,
        totals: {
          grossMinor: rows.reduce((s, r) => s + r.grossMinor, 0),
          refundedMinor: rows.reduce((s, r) => s + r.refundedMinor, 0),
          platformCommissionMinor: rows.reduce(
            (s, r) => s + r.platformCommissionMinor,
            0,
          ),
        },
        businesses: rows,
      };
    });
  }

  async listReviews(adminUserId: string, statusFilter?: string) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        business_name: string;
        customer_name: string;
        rating: number;
        comment: string | null;
        business_response: string | null;
        status: 'published' | 'hidden';
        created_at: string;
      }>(
        `SELECT r.id, r.business_id, b.name AS business_name, u.full_name AS customer_name,
                r.rating, r.comment, r.business_response, r.status, r.created_at::text
         FROM reviews r
         JOIN businesses b ON b.id = r.business_id
         JOIN users u ON u.id = r.customer_user_id
         WHERE ($1::text IS NULL OR r.status = $1)
         ORDER BY r.created_at DESC
         LIMIT 100`,
        [statusFilter || null],
      );
      return res.rows;
    });
  }

  async moderateReview(
    adminUserId: string,
    reviewId: string,
    status: 'published' | 'hidden',
    reason?: string,
    subdomain?: string,
  ) {
    if (!['published', 'hidden'].includes(status)) {
      throw new BadRequestException('status must be published or hidden.');
    }

    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        provider_id: string | null;
      }>(
        `UPDATE reviews SET status = $2 WHERE id = $1
         RETURNING id, business_id, provider_id`,
        [reviewId, status],
      );
      const rev = res.rows[0];
      if (!rev) {
        throw new NotFoundException('Review not found.');
      }

      await client.query(
        `UPDATE businesses b
         SET rating_avg = COALESCE(sub.avg_r, 0), rating_count = COALESCE(sub.cnt, 0)
         FROM (
           SELECT ROUND(AVG(rating)::numeric, 2) AS avg_r, count(*)::int AS cnt
           FROM reviews WHERE business_id = $1 AND status = 'published'
         ) sub
         WHERE b.id = $1`,
        [rev.business_id],
      );

      if (rev.provider_id) {
        await client.query(
          `UPDATE provider_profiles p
           SET rating_avg = COALESCE(sub.avg_r, 0), rating_count = COALESCE(sub.cnt, 0)
           FROM (
             SELECT ROUND(AVG(rating)::numeric, 2) AS avg_r, count(*)::int AS cnt
             FROM reviews WHERE provider_id = $1 AND status = 'published'
           ) sub
           WHERE p.id = $1`,
          [rev.provider_id],
        );
      }

      await this.rbac.writeAuditLog(client, {
        businessId: rev.business_id,
        actorUserId: adminUserId,
        actorKind: 'super_admin',
        action: `review.${status}`,
        entityType: 'review',
        entityId: reviewId,
        reason: reason ?? null,
      });

      return { id: reviewId, status };
    });
  }

  async getPublicPlans() {
    return this.db.withServiceTransaction(async (client) => {
      const result = await client.query(
        `SELECT code, name, price_minor::float8 AS "priceMinor", currency,
                billing_interval AS "billingInterval", commission_bps AS "commissionBps",
                jsonb_strip_nulls(jsonb_build_object(
                  'branches', limits->'branches',
                  'providers', limits->'providers',
                  'bookings_per_month', limits->'bookings_per_month'
                )) AS limits
           FROM platform_plans
          WHERE is_active
          ORDER BY (code='enterprise'), price_minor, code`,
      );
      return result.rows;
    });
  }

  async getPublicAnnouncements() {
    return this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{ value: unknown }>(
        `SELECT value FROM platform_settings WHERE key = 'announcements'`,
      );
      return Array.isArray(res.rows[0]?.value) ? res.rows[0].value : [];
    });
  }

  async publishAnnouncement(
    adminUserId: string,
    input: {
      title: string;
      body: string;
      audience?: 'all' | 'businesses' | 'customers';
    },
  ) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const existing = await client.query<{ value: unknown }>(
        `SELECT value FROM platform_settings WHERE key = 'announcements' FOR UPDATE`,
      );
      const list = Array.isArray(existing.rows[0]?.value)
        ? (existing.rows[0].value as unknown[])
        : [];
      const item = {
        id: `ann_${Date.now()}`,
        title: input.title.trim(),
        body: input.body.trim(),
        audience: input.audience ?? 'all',
        publishedAt: new Date().toISOString(),
        publishedBy: adminUserId,
      };
      const updated = [item, ...list].slice(0, 25);

      await client.query(
        `INSERT INTO platform_settings (key, value, updated_by, updated_at)
         VALUES ('announcements', $1::jsonb, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = $2, updated_at = now()`,
        [JSON.stringify(updated), adminUserId],
      );

      await this.rbac.writeAuditLog(client, {
        businessId: null,
        actorUserId: adminUserId,
        actorKind: 'super_admin',
        action: 'announcement.publish',
        entityType: 'platform_setting',
        afterData: item,
      });

      return item;
    });
  }

  async listPlatformSettings(adminUserId: string) {
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query(
        `SELECT key, value, updated_at FROM platform_settings ORDER BY key ASC`,
      );
      return res.rows;
    });
  }

  async upsertPlatformSetting(
    adminUserId: string,
    key: string,
    value: unknown,
  ) {
    if (key.trim().startsWith('verification_documents_') &&
        (!/^verification_documents_(hospital|salon|gym)$/.test(key.trim()) || !validDocumentTypes(value))) {
      throw new BadRequestException('Provide 3 to 6 unique document types including registration, owner_identity and owner_authority.');
    }
    return this.db.withUserTransaction(adminUserId, async (client) => {
      const res = await client.query(
        `INSERT INTO platform_settings (key, value, updated_by, updated_at)
         VALUES ($1, $2::jsonb, $3, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = $3, updated_at = now()
         RETURNING key, value, updated_at`,
        [key.trim(), JSON.stringify(value), adminUserId],
      );
      return res.rows[0];
    });
  }
}

import { documentLabels, validDocumentTypes } from './application-requirements';
import { saveRecord } from './management';
import { requestScope } from '../auth/request-scope';
import {
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BusinessCardDto,
  BusinessCategoryCode,
  BusinessPublicProfileDto,
  FormFieldSchema,
} from '@turno/shared';
import { generateOpaqueToken, sha256Buffer } from '../auth/crypto.util';
import { DatabaseService } from '../database/database.service';
import { PlanLimitsService } from '../rbac/plan-limits.service';
import { RbacService } from '../rbac/rbac.service';

export interface MarketplaceSearchFilter {
  q?: string;
  category?: string;
  city?: string;
  specialization?: string;
  maxFeeMinor?: number;
}

export interface ApplyBusinessInput {
  categoryCode: BusinessCategoryCode;
  name: string;
  slug: string;
  tagline?: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  ownerName?: string;
  legalName?: string;
  documents?: Record<string, string>;
  branchName: string;
  addressLine1: string;
  city: string;
  state?: string;
  postalCode?: string;
  timezone?: string;
}

@Injectable()
export class BusinessesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly planLimits: PlanLimitsService,
  ) {}

  async searchMarketplace(
    filter: MarketplaceSearchFilter,
  ): Promise<BusinessCardDto[]> {
    const res = await this.db.withServiceTransaction((client) =>
      client.query<{
        id: string;
        category_code: BusinessCategoryCode;
        slug: string;
        name: string;
        tagline: string | null;
        description: string | null;
        logo_url: string | null;
        cover_url: string | null;
        rating_avg: string;
        rating_count: number;
        cities: string[];
        new_rank: number | null;
        trending_rank: number | null;
        min_fee_minor: string | null;
        service_names: string[];
        specializations: string[];
      }>(
        `WITH weekly_visits AS (
           SELECT business_id, count(*) AS visits FROM appointments
           WHERE starts_at BETWEEN now() - interval '7 days' AND now()
             AND status IN ('checked_in','in_progress','completed')
           GROUP BY business_id
         )
         SELECT
           CASE WHEN COALESCE(b.approved_at,b.created_at) >= now() - interval '90 days'
             THEN row_number() OVER (ORDER BY COALESCE(b.approved_at,b.created_at) DESC, b.id)::int END AS new_rank,
           CASE WHEN w.visits IS NOT NULL
             THEN row_number() OVER (ORDER BY w.visits DESC NULLS LAST, b.rating_avg DESC, b.id)::int END AS trending_rank,
           b.id,
           b.category_code,
           b.slug,
           b.name,
           b.tagline,
           b.description,
           b.logo_url,
           b.cover_url,
           b.rating_avg::text,
           b.rating_count,
           COALESCE(array_agg(DISTINCT br.city) FILTER (WHERE br.city IS NOT NULL), '{}') AS cities,
           LEAST(MIN(pp.consultation_fee_minor), MIN(sv.price_minor), plans.price)::text AS min_fee_minor,
           COALESCE(array_agg(DISTINCT sv.name) FILTER (WHERE sv.name IS NOT NULL), '{}') AS service_names,
           COALESCE(array_agg(DISTINCT pp.specialization) FILTER (WHERE pp.specialization IS NOT NULL), '{}') AS specializations
         FROM businesses b
         LEFT JOIN weekly_visits w ON w.business_id=b.id
         LEFT JOIN LATERAL (
           SELECT min(price_minor) AS price FROM membership_plans
           WHERE business_id=b.id AND is_active AND b.category_code='gym'
         ) plans ON true
         LEFT JOIN business_branches br ON br.business_id = b.id AND br.status = 'active'
         LEFT JOIN provider_profiles pp ON pp.business_id = b.id AND pp.is_public = true AND pp.status = 'active' AND pp.is_bookable
         LEFT JOIN services sv ON sv.business_id = b.id AND sv.is_active = true
         WHERE b.status = 'approved' AND b.settings->>'websitePublished' IS DISTINCT FROM 'false'
           AND b.deleted_at IS NULL
           AND ($1::text IS NULL OR b.category_code = $1)
           AND ($2::text IS NULL OR EXISTS (
                SELECT 1 FROM business_branches br2
                WHERE br2.business_id = b.id AND br2.status = 'active' AND br2.city ILIKE $2
               ))
           AND ($3::text IS NULL OR (
                b.name ILIKE '%' || $3 || '%'
                OR COALESCE(b.tagline,'') ILIKE '%' || $3 || '%'
                OR EXISTS (
                  SELECT 1 FROM provider_profiles pp2
                  WHERE pp2.business_id = b.id AND (pp2.display_name ILIKE '%' || $3 || '%' OR COALESCE(pp2.specialization,'') ILIKE '%' || $3 || '%')
                )
               ))
           AND ($4::text IS NULL OR EXISTS (
                SELECT 1 FROM provider_profiles pp3
                WHERE pp3.business_id = b.id AND pp3.specialization ILIKE '%' || $4 || '%'
               ))
         GROUP BY b.id, w.visits, plans.price
         HAVING ($5::bigint IS NULL OR LEAST(MIN(pp.consultation_fee_minor), MIN(sv.price_minor), plans.price) IS NULL OR LEAST(MIN(pp.consultation_fee_minor), MIN(sv.price_minor), plans.price) <= $5)
         ORDER BY b.rating_avg DESC, b.rating_count DESC, b.name ASC`,
        [
          filter.category || null,
          filter.city || null,
          filter.q?.trim() || null,
          filter.specialization?.trim() || null,
          filter.maxFeeMinor ?? null,
        ],
      ),
    );

    return res.rows.map((r) => ({
      id: r.id,
      categoryCode: r.category_code,
      slug: r.slug,
      name: r.name,
      tagline: r.tagline,
      description: r.description,
      logoUrl: r.logo_url,
      coverUrl: r.cover_url,
      ratingAvg: Number(r.rating_avg),
      ratingCount: r.rating_count,
      newRank: r.new_rank,
      trendingRank: r.trending_rank,
      cities: r.cities,
      minConsultationFeeMinor:
        r.min_fee_minor !== null ? Number(r.min_fee_minor) : null,
      serviceNames: r.service_names,
      specializations: r.specializations,
    }));
  }

  async getPublicProfileBySlug(
    slug: string,
    owner?: { userId: string; businessId: string },
  ): Promise<BusinessPublicProfileDto> {
    return this.db.withServiceTransaction(async (client) => {
      const bizRes = await client.query<{
        id: string;
        category_code: BusinessCategoryCode;
        slug: string;
        name: string;
        tagline: string | null;
        description: string | null;
        logo_url: string | null;
        cover_url: string | null;
        brand: Record<string, unknown>;
        contact_email: string | null;
        contact_phone: string | null;
        settings: Record<string, unknown>;
        rating_avg: string;
        rating_count: number;
      }>(
        `SELECT id, category_code, slug, name, tagline, description, logo_url, cover_url,
                brand, contact_email, contact_phone, settings, rating_avg::text, rating_count
         FROM businesses
         WHERE slug = $1::citext AND status = 'approved' AND deleted_at IS NULL
           AND ((settings->>'websitePublished' IS DISTINCT FROM 'false' AND $2::uuid IS NULL)
             OR (owner_user_id=$2 AND id=$3::uuid))`,
        [slug.trim(), owner?.userId ?? null, owner?.businessId ?? null],
      );
      const biz = bizRes.rows[0];
      if (!biz) {
        throw new NotFoundException(`Business "${slug}" not found.`);
      }

      const [
        branchesRes,
        deptsRes,
        providersRes,
        serviceCatsRes,
        servicesRes,
        resourcesRes,
        providerServicesRes,
        formsRes,
        reviewsRes,
        plansRes,
      ] = await Promise.all([
        client.query<{
          id: string;
          business_id: string;
          name: string;
          slug: string;
          address_line1: string;
          address_line2: string | null;
          city: string;
          state: string | null;
          postal_code: string | null;
          timezone: string;
          phone: string | null;
          operating_hours: Record<string, Array<[string, string]>>;
          status: 'active' | 'inactive';
        }>(
          `SELECT id, business_id, name, slug, address_line1, address_line2, city, state, postal_code, timezone, phone, operating_hours, status
             FROM business_branches
             WHERE business_id = $1 AND status = 'active'
             ORDER BY created_at ASC`,
          [biz.id],
        ),
        client.query<{
          id: string;
          business_id: string;
          branch_id: string;
          name: string;
          description: string | null;
        }>(
          `SELECT id, business_id, branch_id, name, description
             FROM departments
             WHERE business_id = $1 AND is_active = true
             ORDER BY name ASC`,
          [biz.id],
        ),
        client.query<{
          id: string;
          business_id: string;
          display_name: string;
          provider_type:
            'doctor' | 'stylist' | 'beautician' | 'trainer' | 'other';
          specialization: string | null;
          qualifications: string[];
          experience_years: number | null;
          bio: string | null;
          photo_url: string | null;
          consultation_fee_minor: string | null;
          rating_avg: string;
          rating_count: number;
          branch_ids: string[];
          department_names: string[];
        }>(
          `SELECT
               pp.id, pp.business_id, pp.display_name, pp.provider_type, pp.specialization,
               pp.qualifications, pp.experience_years, pp.bio, pp.photo_url,
               pp.consultation_fee_minor::text, pp.rating_avg::text, pp.rating_count,
               COALESCE(array_agg(DISTINCT pb.branch_id) FILTER (WHERE pb.branch_id IS NOT NULL), '{}') AS branch_ids,
               COALESCE(array_agg(DISTINCT d.name) FILTER (WHERE d.name IS NOT NULL), '{}') AS department_names
             FROM provider_profiles pp
             LEFT JOIN provider_branches pb ON pb.provider_id = pp.id AND pb.business_id = pp.business_id
             LEFT JOIN departments d ON d.id = pb.department_id
             WHERE pp.business_id = $1 AND pp.is_public = true AND pp.status = 'active'
             GROUP BY pp.id
             ORDER BY pp.display_name ASC`,
          [biz.id],
        ),
        client.query<{
          id: string;
          business_id: string;
          name: string;
          sort_order: number;
        }>(
          `SELECT id, business_id, name, sort_order
             FROM service_categories
             WHERE business_id = $1
             ORDER BY sort_order ASC, name ASC`,
          [biz.id],
        ),
        client.query<{
          id: string;
          business_id: string;
          category_id: string | null;
          category_name: string | null;
          kind:
            'consultation' | 'salon_service' | 'pt_session' | 'class' | 'other';
          name: string;
          description: string | null;
          duration_minutes: number;
          buffer_before_minutes: number;
          buffer_after_minutes: number;
          price_minor: string;
          currency: string;
          requires_online_payment: boolean;
          branch_ids: string[];
          allow_pay_at_location: boolean;
        }>(
          `SELECT s.id, s.business_id, s.category_id, sc.name AS category_name,
                    s.kind, s.name, s.description, s.duration_minutes,
                    s.buffer_before_minutes, s.buffer_after_minutes, s.price_minor::text,
                    s.currency, s.requires_online_payment, s.allow_pay_at_location,
                    ARRAY(SELECT branch_id FROM service_branches WHERE service_id=s.id) AS branch_ids
             FROM services s
             LEFT JOIN service_categories sc ON sc.id = s.category_id
             WHERE s.business_id = $1 AND s.is_active = true
             ORDER BY s.sort_order ASC, s.name ASC`,
          [biz.id],
        ),
        client.query<{
          id: string;
          business_id: string;
          branch_id: string;
          name: string;
          resource_type: 'room' | 'chair' | 'equipment' | 'other';
          is_active: boolean;
        }>(
          `SELECT id, business_id, branch_id, name, resource_type, is_active
             FROM resources
             WHERE business_id = $1 AND is_active = true
             ORDER BY name ASC`,
          [biz.id],
        ),
        client.query<{
          provider_id: string;
          service_id: string;
          price_override_minor: string | null;
          duration_override_minutes: number | null;
        }>(
          `SELECT provider_id, service_id, price_override_minor::text, duration_override_minutes
             FROM provider_services
             WHERE business_id = $1`,
          [biz.id],
        ),
        client.query<{ schema: { fields?: FormFieldSchema[] } }>(
          `SELECT schema
             FROM form_definitions
             WHERE is_active = true
               AND applies_to = 'appointment'
               AND (business_id = $1 OR (business_id IS NULL AND category_code = $2))
             ORDER BY business_id NULLS LAST, version DESC
             LIMIT 1`,
          [biz.id, biz.category_code],
        ),
        client.query<{
          id: string;
          rating: number;
          comment: string | null;
          customer_name: string;
          business_response: string | null;
          created_at: string;
        }>(
          `SELECT r.id, r.rating, r.comment, u.full_name AS customer_name, r.business_response, r.created_at::text
             FROM reviews r
             JOIN users u ON u.id = r.customer_user_id
             WHERE r.business_id = $1 AND r.status = 'published'
             ORDER BY r.created_at DESC
             LIMIT 10`,
          [biz.id],
        ),
        biz.category_code === 'gym'
          ? client.query<{
              id: string;
              name: string;
              description: string | null;
              duration_unit: 'day' | 'month' | 'year';
              duration_count: number;
              price_minor: string;
              currency: string;
              benefits: string[];
            }>(
              `SELECT id, name, description, duration_unit, duration_count, price_minor::text, currency, benefits
                 FROM membership_plans
                 WHERE business_id = $1 AND is_active = true
                 ORDER BY sort_order ASC`,
              [biz.id],
            )
          : Promise.resolve({ rows: [] }),
      ]);

      return {
        id: biz.id,
        categoryCode: biz.category_code,
        slug: biz.slug,
        name: biz.name,
        tagline: biz.tagline,
        description: biz.description,
        logoUrl: biz.logo_url,
        coverUrl: biz.cover_url,
        brand: biz.brand ?? {},
        contactEmail: biz.contact_email,
        contactPhone: biz.contact_phone,
        settings: biz.settings ?? {},
        ratingAvg: Number(biz.rating_avg),
        ratingCount: biz.rating_count,
        branches: branchesRes.rows.map((b) => ({
          id: b.id,
          businessId: b.business_id,
          name: b.name,
          slug: b.slug,
          addressLine1: b.address_line1,
          addressLine2: b.address_line2,
          city: b.city,
          state: b.state,
          postalCode: b.postal_code,
          timezone: b.timezone,
          phone: b.phone,
          operatingHours: b.operating_hours,
          status: b.status,
        })),
        departments: deptsRes.rows.map((d) => ({
          id: d.id,
          businessId: d.business_id,
          branchId: d.branch_id,
          name: d.name,
          description: d.description,
        })),
        providers: providersRes.rows.map((p) => ({
          id: p.id,
          businessId: p.business_id,
          displayName: p.display_name,
          providerType: p.provider_type,
          specialization: p.specialization,
          qualifications: p.qualifications,
          experienceYears: p.experience_years,
          bio: p.bio,
          photoUrl: p.photo_url,
          consultationFeeMinor:
            p.consultation_fee_minor !== null
              ? Number(p.consultation_fee_minor)
              : null,
          ratingAvg: Number(p.rating_avg),
          ratingCount: p.rating_count,
          branchIds: p.branch_ids,
          departmentNames: p.department_names,
        })),
        serviceCategories: serviceCatsRes.rows.map((sc) => ({
          id: sc.id,
          businessId: sc.business_id,
          name: sc.name,
          sortOrder: sc.sort_order,
        })),
        services: servicesRes.rows.map((s) => ({
          id: s.id,
          businessId: s.business_id,
          categoryId: s.category_id,
          categoryName: s.category_name,
          kind: s.kind,
          name: s.name,
          description: s.description,
          durationMinutes: s.duration_minutes,
          bufferBeforeMinutes: s.buffer_before_minutes,
          bufferAfterMinutes: s.buffer_after_minutes,
          priceMinor: Number(s.price_minor),
          currency: s.currency,
          requiresOnlinePayment: s.requires_online_payment,
          branchIds: s.branch_ids,
          allowPayAtLocation: s.allow_pay_at_location,
        })),
        resources: resourcesRes.rows.map((r) => ({
          id: r.id,
          businessId: r.business_id,
          branchId: r.branch_id,
          name: r.name,
          resourceType: r.resource_type,
          isActive: r.is_active,
        })),
        providerServices: providerServicesRes.rows.map((ps) => ({
          providerId: ps.provider_id,
          serviceId: ps.service_id,
          priceOverrideMinor:
            ps.price_override_minor !== null
              ? Number(ps.price_override_minor)
              : null,
          durationOverrideMinutes: ps.duration_override_minutes,
        })),
        intakeFields: formsRes.rows[0]?.schema?.fields ?? [],
        reviews: reviewsRes.rows.map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          customerName: r.customer_name,
          businessResponse: r.business_response,
          createdAt: r.created_at,
        })),
        membershipPlans: plansRes.rows.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          durationUnit: p.duration_unit,
          durationCount: p.duration_count,
          priceMinor: Number(p.price_minor),
          currency: p.currency,
          benefits: Array.isArray(p.benefits) ? p.benefits : [],
        })),
      };
    });
  }

  async applicationRequirements(category: string) {
    if (!['hospital', 'salon', 'gym'].includes(category)) {
      throw new BadRequestException('Choose a business category.');
    }
    const setting = await this.db.withServiceTransaction((client) =>
      client.query<{ value: unknown }>('SELECT value FROM platform_settings WHERE key=$1', ['verification_documents_' + category]),
    );
    const configured = setting.rows[0]?.value;
    const types = validDocumentTypes(configured) ? configured :
      ['registration', 'owner_identity', 'owner_authority', 'address_proof', category + '_evidence'];
    return types.map((type) => ({ type, label: documentLabels[type] }));
  }

  async createPrivateWorkspace(userId: string, input: Pick<ApplyBusinessInput, 'name' | 'city' | 'categoryCode'> & { staffSize: string; address: string; latitude: number; longitude: number }) {
    if (requestScope.getStore()?.scope !== 'customer') throw new ForbiddenException('Use your verified owner account.');
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const city = typeof input.city === 'string' ? input.city.trim() : '';
    const address = typeof input.address === 'string' ? input.address.trim() : '';
    if (!address || address.length > 300 || !Number.isFinite(input.latitude) || Math.abs(input.latitude) > 85.06 ||
        !Number.isFinite(input.longitude) || Math.abs(input.longitude) > 180 || !['1','2-5','6-15','16-50','51+'].includes(input.staffSize)) {
      throw new BadRequestException('Choose your team size and confirm a pinned business address.');
    }
    if (!name || name.length > 120 || !city || city.length > 120 ||
        !['hospital', 'salon', 'gym'].includes(input.categoryCode)) {
      throw new BadRequestException('Enter your business name, category and city.');
    }
    const slug = (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 42).replace(/-$/,'') || 'business') + '-' + generateOpaqueToken(6).toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.db.withServiceTransaction(async (client) => {
      const owner = (await client.query(
        "SELECT email FROM users WHERE id=$1 AND status='active' AND email_verified_at IS NOT NULL FOR UPDATE",
        [userId],
      )).rows[0];
      if (!owner?.email) throw new ForbiddenException('Verify your email first.');
      const existing = (await client.query(
        "SELECT id FROM businesses WHERE owner_user_id=$1 AND status='draft' AND deleted_at IS NULL AND name=$2 AND category_code=$3 AND settings->>'onboardingCity'=$4 AND settings->>'onboardingStaffSize'=$5 AND EXISTS (SELECT 1 FROM business_branches br WHERE br.business_id=businesses.id AND br.slug='main' AND br.address_line1=$6 AND br.latitude=$7::numeric(9,6) AND br.longitude=$8::numeric(9,6)) LIMIT 1",
        [userId,name,input.categoryCode,city,input.staffSize,address,input.latitude,input.longitude],
      )).rows[0];
      if (existing) return { businessId: existing.id };
      const { id } = (await client.query(
        "INSERT INTO businesses(category_code,slug,name,contact_email,status,owner_user_id,settings) VALUES($1,$2,$3,$4,'draft',$5,$6::jsonb) RETURNING id",
        [input.categoryCode,slug,name,owner.email,userId,JSON.stringify({ websitePublished:false,onboardingCity:city,onboardingStaffSize:input.staffSize,cancellationWindowMinutes:120 })],
      )).rows[0];
      await client.query(
        "INSERT INTO business_branches(business_id,name,slug,address_line1,city,latitude,longitude) VALUES($1,'Main branch','main',$2,$3,$4,$5)",
        [id,address,city,input.latitude,input.longitude],
      );
      await client.query('SELECT app.clone_system_roles_for_business($1)', [id]);
      await client.query(
        `WITH member AS (INSERT INTO business_members(business_id,user_id,status,job_title)
          VALUES($1,$2,'invited','Owner') RETURNING id)
          INSERT INTO member_roles(business_id,member_id,role_id)
          SELECT $1,member.id,r.id FROM member CROSS JOIN roles r WHERE r.business_id=$1 AND r.code='owner'`,
        [id,userId],
      );
      await client.query("INSERT INTO business_subscriptions(business_id,plan_code,status,current_period_start) VALUES($1,'free','active',now())",[id]);
      return { businessId:id };
    });
  }

  async privateWorkspace(userId: string, id: string, setup?: Record<string, unknown>) {
    if (requestScope.getStore()?.scope !== 'customer') throw new ForbiddenException('Use your verified owner account.');
    return this.db.withServiceTransaction(async (client) => {
      const business = (await client.query(
        "SELECT name,slug,category_code,status,settings->>'onboardingCity' AS city FROM businesses WHERE id=$1 AND owner_user_id=$2 AND status IN ('draft','pending_review','rejected') AND settings ? 'onboardingCity' AND deleted_at IS NULL FOR UPDATE",
        [id,userId],
      )).rows[0];
      if (!business) throw new NotFoundException('Private workspace unavailable.');
      if (setup) {
        if (!['branch','provider','service'].includes(String(setup.record))) throw new BadRequestException('Choose a setup item.');
        const recordId = await saveRecord(client,id,setup,this.planLimits);
        await this.rbac.writeAuditLog(client,{businessId:id,actorUserId:userId,action:'workspace.save',entityType:String(setup.record),entityId:recordId});
      }
      const branches = (await client.query("SELECT id,name,city,address_line1,timezone,operating_hours FROM business_branches WHERE business_id=$1 AND status='active' ORDER BY created_at",[id])).rows;
      const services = (await client.query('SELECT id,name,price_minor,duration_minutes FROM services WHERE business_id=$1 AND is_active ORDER BY name',[id])).rows;
      const team = (await client.query("SELECT id,display_name FROM provider_profiles WHERE business_id=$1 AND status='active' ORDER BY display_name",[id])).rows;
      return { ...business, branches, services, team };
    });
  }

  async submitWorkspaceVerification(userId: string, id: string, input: { legalName: string; documents: Record<string,string> }) {
    if (typeof input.legalName !== 'string' || !input.legalName.trim() || input.legalName.length > 150) {
      throw new BadRequestException('Enter your registered business name.');
    }
    const workspace = await this.privateWorkspace(userId,id);
    if (!workspace.branches.length) throw new BadRequestException('Add your business location first.');
    const requirements = await this.applicationRequirements(workspace.category_code);
    const documents = requirements.map(({ type,label }) => {
      const encoded = input.documents?.[type];
      const pdf = Buffer.from(typeof encoded === 'string' ? encoded : '', 'base64');
      if (pdf.length > 1048576 || pdf.subarray(0,5).toString() !== '%PDF-') {
        throw new BadRequestException('Attach a valid PDF up to 1 MB for ' + label + '.');
      }
      return { type,pdf };
    });
    return this.db.withServiceTransaction(async (client) => {
      const updated = await client.query(
        "UPDATE businesses SET legal_name=$3,status='pending_review' WHERE id=$1 AND owner_user_id=$2 AND status='draft' AND deleted_at IS NULL RETURNING id",
        [id,userId,input.legalName.trim()],
      );
      if (!updated.rowCount) throw new ConflictException('This workspace has already been submitted.');
      for (const { type,pdf } of documents) {
        await client.query("INSERT INTO verification_documents(business_id,doc_type,storage_path,document_pdf) VALUES($1,$2,'private-pdf',$3)",[id,type,pdf]);
      }
      await client.query("INSERT INTO notifications(business_id,user_id,channel,event_type,related_type,related_id,status) VALUES($1,$2,'in_app','application.submitted','business_application',$1,'sent')",[id,userId]);
      await this.rbac.writeAuditLog(client,{businessId:id,actorUserId:userId,action:'business.apply',entityType:'business',entityId:id});
      return { submitted:true };
    });
  }

  async applyForBusiness(userId: string, input: ApplyBusinessInput) {
    const slug =
      typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : '';
    if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(slug)) {
      throw new BadRequestException(
        'Slug must be 2–63 lowercase alphanumeric characters or hyphens.',
      );
    }

    const required = [
      input.ownerName,
      input.name,
      input.legalName,
      input.description,
      input.contactPhone,
      input.branchName,
      input.addressLine1,
      input.city,
      input.state,
      input.postalCode,
    ];
    if (
      required.some(
        (value) =>
          typeof value !== 'string' || !value.trim() || value.length > 1500,
      ) ||
      !['hospital', 'salon', 'gym'].includes(input.categoryCode)
    )
      throw new BadRequestException(
        'Complete all business and branch details.',
      );
    const documentTypes = (await this.applicationRequirements(input.categoryCode)).map(({ type }) => type);
    const documents = documentTypes.map((type) => {
      const encoded = input.documents?.[type];
      const pdf = Buffer.from(typeof encoded === 'string' ? encoded : '', 'base64');
      if (pdf.length > 1048576 || pdf.subarray(0, 5).toString() !== '%PDF-') {
        throw new BadRequestException('Attach a valid PDF up to 1 MB for ' + type.replaceAll('_', ' ') + '.');
      }
      return { type, pdf };
    });
    return this.db.withServiceTransaction(async (client) => {
      const owner = await client.query(
        "SELECT email FROM users WHERE id=$1 AND status='active' AND email_verified_at IS NOT NULL",
        [userId],
      );
      if (!owner.rows[0]?.email)
        throw new BadRequestException('Verify your email to apply.');
      input.contactEmail = owner.rows[0].email;
      await client.query('UPDATE users SET full_name=$2 WHERE id=$1', [
        userId,
        input.ownerName!.trim(),
      ]);
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM businesses WHERE slug = $1::citext`,
        [slug],
      );
      if (existing.rows.length > 0) {
        throw new ConflictException(
          `Business slug "${slug}" is already taken.`,
        );
      }

      const bizRes = await client.query<{ id: string; status: string }>(
        `INSERT INTO businesses (
           category_code, slug, name, tagline, description, contact_email, contact_phone,
           status, owner_user_id, settings
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'pending_review',$8,$9::jsonb)
         RETURNING id, status`,
        [
          input.categoryCode,
          slug,
          input.name.trim(),
          input.tagline?.trim() ?? null,
          input.description?.trim() ?? null,
          input.contactEmail?.trim() ?? null,
          input.contactPhone?.trim() ?? null,
          userId,
          JSON.stringify({
            websitePublished: false,
            waitlistPolicy: 'offer_and_accept',
            waitlistOfferExpiryMinutes: 10,
            holdDurationMinutes: 10,
            cancellationWindowMinutes: 120,
          }),
        ],
      );
      const businessId = bizRes.rows[0].id;
      await client.query('UPDATE businesses SET legal_name=$2 WHERE id=$1', [
        businessId,
        input.legalName,
      ]);
      for (const { type, pdf } of documents) {
        await client.query(
          "INSERT INTO verification_documents(business_id,doc_type,storage_path,document_pdf) VALUES($1,$2,'private-pdf',$3)",
          [businessId, type, pdf],
        );
      }

      await client.query(`SELECT app.clone_system_roles_for_business($1)`, [
        businessId,
      ]);

      const branchRes = await client.query<{ id: string }>(
        `INSERT INTO business_branches (
           business_id, name, slug, address_line1, city, state, postal_code, timezone
         ) VALUES ($1,$2,'main',$3,$4,$5,$6,$7)
         RETURNING id`,
        [
          businessId,
          input.branchName.trim(),
          input.addressLine1.trim(),
          input.city.trim(),
          input.state?.trim() ?? null,
          input.postalCode?.trim() ?? null,
          input.timezone?.trim() || 'Asia/Kolkata',
        ],
      );

      const memberRes = await client.query<{ id: string }>(
        `INSERT INTO business_members (business_id, user_id, status, job_title, joined_at)
         VALUES ($1, $2, 'invited', 'Owner', NULL)
         RETURNING id`,
        [businessId, userId],
      );

      const ownerRoleRes = await client.query<{ id: string }>(
        `SELECT id FROM roles WHERE business_id = $1 AND code = 'owner' LIMIT 1`,
        [businessId],
      );
      if (ownerRoleRes.rows[0]) {
        await client.query(
          `INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
           VALUES ($1, $2, $3, NULL)`,
          [businessId, memberRes.rows[0].id, ownerRoleRes.rows[0].id],
        );
      }

      await client.query(
        `INSERT INTO business_subscriptions (business_id, plan_code, status, current_period_start)
         VALUES ($1, 'free', 'active', now())`,
        [businessId],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'business.apply',
        entityType: 'business',
        entityId: businessId,
        afterData: { slug, name: input.name, categoryCode: input.categoryCode },
      });

      await client.query(
        "INSERT INTO notifications(business_id,user_id,channel,event_type,related_type,related_id,status) VALUES($1,$2,'in_app','application.submitted','business_application',$1,'sent')",
        [businessId, userId],
      );
      return {
        businessId,
        branchId: branchRes.rows[0].id,
        slug,
        status: bizRes.rows[0].status,
      };
    });
  }

  async revise(userId: string, body: { id: string; note: string; documents: Record<string, string> }) {
    if (typeof body.note !== 'string' || !body.note.trim() || body.note.length > 1500 ||
        !body.documents || typeof body.documents !== 'object' || Array.isArray(body.documents)) {
      throw new BadRequestException('Enter a response and attach the requested PDFs.');
    }
    const documents = Object.entries(body.documents);
    if (documents.length > 6) throw new BadRequestException('Attach up to six replacement PDFs.');
    const replacements = documents.map(([type, encoded]) => {
      const pdf = Buffer.from(typeof encoded === 'string' ? encoded : '', 'base64');
      if (pdf.length > 1048576 || pdf.subarray(0, 5).toString() !== '%PDF-') {
        throw new BadRequestException('Each replacement must be a PDF up to 1 MB.');
      }
      return { type, pdf };
    });
    return this.db.withServiceTransaction(async (client) => {
      const application = await client.query(
        "SELECT id FROM businesses WHERE id=$1 AND owner_user_id=$2 AND status='rejected' AND deleted_at IS NULL FOR UPDATE",
        [body.id, userId],
      );
      if (!application.rowCount) throw new BadRequestException('This application cannot be revised.');
      const previous = await client.query<{ doc_type: string; status: string }>(
        'SELECT DISTINCT ON (doc_type) doc_type,status FROM verification_documents WHERE business_id=$1 ORDER BY doc_type,created_at DESC,id DESC',
        [body.id],
      );
      const types = new Set(replacements.map(({ type }) => type));
      if (previous.rows.some((doc) => doc.status === 'rejected' && !types.has(doc.doc_type)) ||
          replacements.some(({ type }) => !previous.rows.some((doc) => doc.doc_type === type))) {
        throw new BadRequestException('Replace every document the reviewer rejected.');
      }
      for (const { type, pdf } of replacements) {
        await client.query(
          "INSERT INTO verification_documents(business_id,doc_type,storage_path,document_pdf,notes) VALUES($1,$2,'private-pdf',$3,$4)",
          [body.id, type, pdf, body.note.trim()],
        );
      }
      await client.query("UPDATE businesses SET status='pending_review',status_reason=NULL WHERE id=$1", [body.id]);
      await this.rbac.writeAuditLog(client, {
        businessId: body.id, actorUserId: userId, action: 'business.resubmit',
        entityType: 'business', entityId: body.id, reason: body.note.trim(),
      });
      await client.query(
        "INSERT INTO notifications(business_id,user_id,channel,event_type,related_type,related_id,status) VALUES($1,$2,'in_app','application.resubmitted','business_application',$1,'sent')",
        [body.id, userId],
      );
      return { submitted: true };
    });
  }

  async ownerActivation(userId: string, businessId: string) {
    return this.db.withServiceTransaction(async (client) => {
      const application = await client.query<{ slug: string }>(
        `SELECT b.slug FROM businesses b JOIN business_members m ON m.business_id=b.id AND m.user_id=b.owner_user_id
         JOIN users u ON u.id=b.owner_user_id WHERE b.id=$1 AND b.owner_user_id=$2 AND b.status='approved'
         AND b.deleted_at IS NULL AND m.status='invited' AND u.status='active' AND u.email_verified_at IS NOT NULL FOR UPDATE OF b`,
        [businessId, userId],
      );
      if (!application.rowCount) throw new ForbiddenException('Workspace activation is unavailable.');
      const token = generateOpaqueToken();
      await client.query(
        "INSERT INTO owner_activations VALUES($1,$2,now()+interval '24 hours') ON CONFLICT(business_id) DO UPDATE SET digest=excluded.digest, expires_at=excluded.expires_at",
        [businessId, sha256Buffer(token)],
      );
      return { path: '/business/activate?slug=' + encodeURIComponent(application.rows[0].slug) + '#' + token };
    });
  }

  async applicationsFor(userId: string) {
    return (
      await this.db.query(
        `SELECT b.id,b.name,b.status,b.status_reason,b.slug,d.host,b.created_at,b.settings ? 'onboardingCity' AS private_setup,(SELECT status FROM business_members WHERE business_id=b.id AND user_id=b.owner_user_id) AS owner_status,
        COALESCE((SELECT json_agg(update_row ORDER BY update_row.created_at DESC) FROM (
          SELECT id,event_type,created_at FROM notifications WHERE user_id=$1 AND business_id=b.id
            AND related_type='business_application' AND channel='in_app' ORDER BY created_at DESC LIMIT 15
        ) update_row), '[]'::json) AS updates,
        ARRAY(SELECT DISTINCT doc_type FROM verification_documents WHERE business_id=b.id AND document_pdf IS NOT NULL ORDER BY doc_type) AS document_types
        , COALESCE((SELECT json_agg(latest) FROM (
          SELECT DISTINCT ON (doc_type) doc_type, rejection_reason, status
          FROM verification_documents WHERE business_id=b.id
          ORDER BY doc_type, created_at DESC, id DESC
        ) latest WHERE latest.status='rejected'), '[]'::json) AS rejected_documents
        FROM businesses b
      LEFT JOIN business_domains d ON d.business_id=b.id AND d.is_primary WHERE b.owner_user_id=$1 AND b.deleted_at IS NULL ORDER BY b.created_at DESC`,
        [userId],
      )
    ).rows;
  }

  async manage(userId: string, businessId: string, body: Record<string, unknown>) {
    const context = requestScope.getStore();
    if (context?.scope !== 'business' || context.businessId !== businessId) throw new ForbiddenException();
    if (!body || typeof body !== 'object') throw new BadRequestException();
    return this.db.withUserTransaction(userId, async client => {
      const owner = await client.query("SELECT id FROM businesses WHERE id=$1 AND owner_user_id=$2 AND status='approved' FOR UPDATE",[businessId,userId]);
      if (!owner.rowCount) throw new ForbiddenException('Owner access required.');
      const id = await saveRecord(client,businessId,body,this.planLimits);
      await this.rbac.writeAuditLog(client,{businessId,actorUserId:userId,entityId:id,
        action: 'workspace.save',entityType:String(body.record)});
      return {id};
    });
  }

  async getDashboardContext(userId: string, businessId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const access = (await client.query<{ all_branches: boolean; branches: string[] }>(
        `SELECT COALESCE(bool_or(r.id IS NOT NULL AND r.branch_id IS NULL),false) OR b.owner_user_id=$2 AS all_branches,
                COALESCE(array_agg(DISTINCT r.branch_id) FILTER (WHERE r.branch_id IS NOT NULL),'{}') AS branches
           FROM businesses b JOIN business_members m ON m.business_id=b.id AND m.user_id=$2 AND m.status='active'
           LEFT JOIN member_roles r ON r.member_id=m.id AND r.business_id=b.id
           WHERE b.id=$1 AND b.status='approved' AND b.deleted_at IS NULL GROUP BY b.id`,
        [businessId,userId],
      )).rows[0];
      if (!access) throw new NotFoundException('Business not found.');
      const branchScope = access.all_branches ? null : access.branches;
      const [
        bizRes,
        branchesRes,
        deptsRes,
        providersRes,
        servicesRes,
        statsRes,
      ] = await Promise.all([
        client.query<{
          id: string;
          name: string;
          slug: string;
          category_code: string;
          status: string;
          settings: Record<string, unknown>;
          brand: Record<string, unknown>;
          is_owner: boolean;
        }>(
          `SELECT id, name, slug, category_code, status, settings, brand, owner_user_id=$2 AS is_owner
             FROM businesses WHERE id = $1`,
          [businessId,userId],
        ),
        client.query(
          `SELECT id, name, slug, city, address_line1, timezone, phone, operating_hours, status
             FROM business_branches WHERE business_id = $1 AND ($2::uuid[] IS NULL OR id=ANY($2)) ORDER BY created_at ASC`,
          [businessId,branchScope],
        ),
        client.query(
          `SELECT id, branch_id, name, description FROM departments WHERE business_id = $1 AND ($2::uuid[] IS NULL OR branch_id=ANY($2)) ORDER BY name ASC`,
          [businessId,branchScope],
        ),
        client.query(
          `SELECT pp.id, pp.display_name, pp.provider_type, pp.specialization, pp.consultation_fee_minor,
                    pp.status, pp.is_bookable, pp.member_id,
                    ARRAY(SELECT service_id FROM provider_services WHERE provider_id=pp.id) AS service_ids,
                    COALESCE(array_agg(DISTINCT pb.branch_id) FILTER (WHERE pb.branch_id IS NOT NULL), '{}') AS branch_ids
             FROM provider_profiles pp
             LEFT JOIN provider_branches pb ON pb.provider_id = pp.id AND pb.business_id = pp.business_id
               AND ($2::uuid[] IS NULL OR pb.branch_id=ANY($2))
             WHERE pp.business_id = $1 AND ($2::uuid[] IS NULL OR pb.branch_id IS NOT NULL)
             GROUP BY pp.id ORDER BY pp.display_name ASC`,
          [businessId,branchScope],
        ),
        client.query(
          `SELECT id, kind, name, duration_minutes, price_minor, currency, allow_pay_at_location, requires_online_payment, is_active,
                    ARRAY(SELECT branch_id FROM service_branches WHERE service_id=services.id
                      AND ($2::uuid[] IS NULL OR branch_id=ANY($2))) AS branch_ids
             FROM services WHERE business_id = $1 AND ($2::uuid[] IS NULL OR NOT EXISTS (
               SELECT 1 FROM service_branches sb WHERE sb.service_id=services.id
             ) OR EXISTS (SELECT 1 FROM service_branches sb WHERE sb.service_id=services.id AND sb.branch_id=ANY($2)))
             ORDER BY sort_order ASC, name ASC`,
          [businessId,branchScope],
        ),
        client.query<{
          today_appointments: string;
          waiting_in_queue: string;
          completed_today: string;
        }>(
          `SELECT
               (SELECT count(*) FROM appointments a
                WHERE a.business_id = $1 AND ($2::uuid[] IS NULL OR a.branch_id=ANY($2)) AND (a.starts_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
                  AND a.status IN ('scheduled','checked_in','in_progress'))::text AS today_appointments,
               (SELECT count(*) FROM queue_entries qe
                JOIN queue_sessions qs ON qs.id = qe.queue_session_id
                WHERE qe.business_id = $1 AND ($2::uuid[] IS NULL OR qs.branch_id=ANY($2)) AND qs.session_date = (now() AT TIME ZONE 'Asia/Kolkata')::date
                  AND qe.status IN ('waiting','called'))::text AS waiting_in_queue,
               (SELECT count(*) FROM appointments a
                WHERE a.business_id = $1 AND ($2::uuid[] IS NULL OR a.branch_id=ANY($2)) AND (a.starts_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
                  AND a.status = 'completed')::text AS completed_today`,
          [businessId,branchScope],
        ),
      ]);

      if (!bizRes.rows[0]) {
        throw new NotFoundException('Business not found.');
      }

      return {
        business: bizRes.rows[0],
        management: bizRes.rows[0].is_owner ? {
          members: (await client.query(`SELECT m.id,m.status,m.job_title,u.full_name,u.email,m.user_id=$2 AS protected,
            ARRAY(SELECT r.code FROM member_roles mr JOIN roles r ON r.id=mr.role_id WHERE mr.member_id=m.id) AS roles,
            ARRAY(SELECT mr.branch_id FROM member_roles mr WHERE mr.member_id=m.id) AS branch_ids
            FROM business_members m JOIN users u ON u.id=m.user_id WHERE m.business_id=$1 ORDER BY u.full_name`,[businessId,userId])).rows,
          invitations: (await client.query(`SELECT i.id,i.email,i.phone,r.code,i.expires_at FROM staff_invitations i
            JOIN roles r ON r.id=i.role_id WHERE i.business_id=$1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>now()`,[businessId])).rows,
        } : null,
        branches: branchesRes.rows,
        departments: deptsRes.rows,
        providers: providersRes.rows,
        services: servicesRes.rows,
        metrics: {
          todayAppointments: Number(statsRes.rows[0]?.today_appointments ?? 0),
          waitingInQueue: Number(statsRes.rows[0]?.waiting_in_queue ?? 0),
          completedToday: Number(statsRes.rows[0]?.completed_today ?? 0),
        },
      };
    });
  }

  async setWebsitePublication(userId: string, businessId: string, published: boolean) {
    if (typeof published !== 'boolean') throw new BadRequestException('Choose whether to publish the website.');
    return this.db.withUserTransaction(userId, async (client) => {
      const result = await client.query(
        `UPDATE businesses SET settings=jsonb_set(settings, '{websitePublished}', to_jsonb($3::boolean))
         WHERE id=$1 AND owner_user_id=$2 AND status='approved' AND deleted_at IS NULL
           AND (NOT $3 OR NOT (settings ? 'onboardingCity') OR (
             EXISTS (SELECT 1 FROM business_branches br WHERE br.business_id=businesses.id AND br.status='active'
               AND EXISTS (SELECT 1 FROM jsonb_each(br.operating_hours) AS day WHERE day.value <> '[]'::jsonb))
             AND EXISTS (SELECT 1 FROM services s WHERE s.business_id=businesses.id AND s.is_active)
             AND EXISTS (SELECT 1 FROM provider_profiles p JOIN provider_branches pb ON pb.provider_id=p.id
               JOIN business_branches br ON br.id=pb.branch_id AND br.status='active'
               WHERE p.business_id=businesses.id AND p.status='active' AND p.is_bookable))) RETURNING id`,
        [businessId, userId, published],
      );
      if (!result.rowCount) {
        const owner = published ? await client.query("SELECT 1 FROM businesses WHERE id=$1 AND owner_user_id=$2 AND status='approved' AND deleted_at IS NULL",[businessId,userId]) : null;
        if (owner?.rowCount) throw new ConflictException('Add opening hours, an active service and a bookable team member before publishing.');
        throw new ForbiddenException('Only the approved business owner can change visibility.');
      }
      await this.rbac.writeAuditLog(client, {
        businessId, actorUserId: userId, entityType: 'business', entityId: businessId,
        action: published ? 'website.published' : 'website.unpublished',
      });
      return { published };
    });
  }

  async updateSettings(
    userId: string,
    businessId: string,
    settingsPatch: Record<string, unknown>,
  ) {
    if (Object.hasOwn(settingsPatch, 'websitePublished')) throw new BadRequestException('Use website publication controls.');
    if (Object.keys(settingsPatch).some(k=>k.startsWith('salonPackages_')))
      throw new BadRequestException('Use salon package management.');
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{ settings: Record<string, unknown> }>(
        `UPDATE businesses
         SET settings = settings || $2::jsonb
         WHERE id = $1
         RETURNING settings`,
        [businessId, JSON.stringify(settingsPatch)],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Business not found.');
      }
      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'business.settings_update',
        entityType: 'business',
        entityId: businessId,
        afterData: settingsPatch,
      });
      return res.rows[0].settings;
    });
  }

  async createBranch(
    userId: string,
    businessId: string,
    input: {
      name: string;
      slug: string;
      addressLine1: string;
      city: string;
      timezone?: string;
      phone?: string;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      await this.planLimits.assertWithinLimit(client, businessId, 'branches');
      const res = await client.query(
        `INSERT INTO business_branches (business_id, name, slug, address_line1, city, timezone, phone)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [
          businessId,
          input.name.trim(),
          input.slug.trim().toLowerCase(),
          input.addressLine1.trim(),
          input.city.trim(),
          input.timezone || 'Asia/Kolkata',
          input.phone ?? null,
        ],
      );
      return res.rows[0];
    });
  }

  async createDepartment(
    userId: string,
    businessId: string,
    input: { branchId: string; name: string; description?: string },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO departments (business_id, branch_id, name, description)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [
          businessId,
          input.branchId,
          input.name.trim(),
          input.description ?? null,
        ],
      );
      return res.rows[0];
    });
  }

  async createProvider(
    userId: string,
    businessId: string,
    input: {
      displayName: string;
      providerType?: 'doctor' | 'stylist' | 'beautician' | 'trainer' | 'other';
      specialization?: string;
      qualifications?: string[];
      experienceYears?: number;
      consultationFeeMinor?: number;
      branchId: string;
      departmentId?: string;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      await this.planLimits.assertWithinLimit(client, businessId, 'providers');
      const res = await client.query<{ id: string }>(
        `INSERT INTO provider_profiles (
           business_id, display_name, provider_type, specialization,
           qualifications, experience_years, consultation_fee_minor
         ) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          businessId,
          input.displayName.trim(),
          input.providerType ?? 'doctor',
          input.specialization ?? null,
          input.qualifications ?? [],
          input.experienceYears ?? null,
          input.consultationFeeMinor ?? null,
        ],
      );
      const providerId = res.rows[0].id;
      await client.query(
        `INSERT INTO provider_branches (provider_id, branch_id, business_id, department_id)
         VALUES ($1,$2,$3,$4)`,
        [providerId, input.branchId, businessId, input.departmentId ?? null],
      );
      return { id: providerId };
    });
  }

  async createService(
    userId: string,
    businessId: string,
    input: {
      kind?:
        'consultation' | 'salon_service' | 'pt_session' | 'class' | 'other';
      name: string;
      description?: string;
      durationMinutes: number;
      priceMinor: number;
      allowPayAtLocation?: boolean;
      branchId?: string;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO services (
           business_id, kind, name, description, duration_minutes, price_minor, allow_pay_at_location
         ) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          businessId,
          input.kind ?? 'consultation',
          input.name.trim(),
          input.description ?? null,
          input.durationMinutes,
          input.priceMinor,
          input.allowPayAtLocation ?? true,
        ],
      );
      const serviceId = res.rows[0].id;
      if (input.branchId) {
        await client.query(
          `INSERT INTO service_branches (service_id, branch_id, business_id) VALUES ($1,$2,$3)`,
          [serviceId, input.branchId, businessId],
        );
      }
      return { id: serviceId };
    });
  }

  async listStaff(userId: string, businessId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT bm.id, bm.status, bm.job_title, u.full_name, u.email, u.phone,
                COALESCE(array_agg(DISTINCT r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
         FROM business_members bm
         JOIN users u ON u.id = bm.user_id
         LEFT JOIN member_roles mr ON mr.member_id = bm.id AND mr.business_id = bm.business_id
         LEFT JOIN roles r ON r.id = mr.role_id
         WHERE bm.business_id = $1
         GROUP BY bm.id, u.full_name, u.email, u.phone
         ORDER BY bm.created_at ASC`,
        [businessId],
      );
      return res.rows;
    });
  }

  async inviteStaff(
    userId: string,
    businessId: string,
    input: {
      email?: string;
      phone?: string;
      roleCode: string;
      branchId?: string;
    },
  ) {
    if (!['provider','receptionist','manager'].includes(input.roleCode) ||
        (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email))) {
      throw new BadRequestException('Check the email and staff role.');
    }
    if (!input.email && !input.phone) {
      throw new BadRequestException(
        'Email or phone is required for staff invite.',
      );
    }

    const rawToken = generateOpaqueToken(24);
    const tokenHash = sha256Buffer(rawToken);

    return this.db.withUserTransaction(userId, async (client) => {
      if (input.branchId && !(await client.query('SELECT 1 FROM business_branches WHERE business_id=$1 AND id=$2',[businessId,input.branchId])).rowCount)
        throw new BadRequestException('Unknown branch.');
      if ((await client.query(`SELECT 1 FROM business_members m JOIN users u ON u.id=m.user_id
          WHERE m.business_id=$1 AND (u.email=$2 OR u.phone=$3)`,[businessId,input.email,input.phone])).rowCount)
        throw new ConflictException('This person already has a staff account. Edit it instead.');
      await client.query(`UPDATE staff_invitations SET revoked_at=now() WHERE business_id=$1 AND (email=$2 OR phone=$3) AND accepted_at IS NULL`,[businessId,input.email,input.phone]);
      const roleRes = await client.query<{ id: string }>(
        `SELECT id FROM roles WHERE business_id = $1 AND code = $2 LIMIT 1`,
        [businessId, input.roleCode],
      );
      if (!roleRes.rows[0]) {
        throw new NotFoundException(`Role "${input.roleCode}" not found.`);
      }

      const res = await client.query<{ id: string; expires_at: string }>(
        `INSERT INTO staff_invitations (
           business_id, email, phone, role_id, branch_id, token_hash, invited_by, expires_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7, now() + interval '7 days')
         RETURNING id, expires_at::text`,
        [
          businessId,
          input.email?.trim() ?? null,
          input.phone?.trim() ?? null,
          roleRes.rows[0].id,
          input.branchId ?? null,
          tokenHash,
          userId,
        ],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'staff.invite',
        entityType: 'staff_invitation',
        entityId: res.rows[0].id,
        afterData: {
          roleCode: input.roleCode,
          branchId: input.branchId ?? null,
        },
      });

      return {
        invitationId: res.rows[0].id,
        expiresAt: res.rows[0].expires_at,
        inviteToken: rawToken,
      };
    });
  }

  async updateProfile(
    userId: string,
    businessId: string,
    input: {
      name?: string;
      tagline?: string;
      description?: string;
      logoUrl?: string;
      coverUrl?: string;
      brand?: Record<string, unknown>;
      contactEmail?: string;
      contactPhone?: string;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `UPDATE businesses
         SET name = COALESCE($2, name),
             tagline = COALESCE($3, tagline),
             description = COALESCE($4, description),
             logo_url = COALESCE($5, logo_url),
             cover_url = COALESCE($6, cover_url),
             brand = CASE WHEN $7::jsonb IS NOT NULL THEN brand || $7::jsonb ELSE brand END,
             contact_email = COALESCE($8::citext, contact_email),
             contact_phone = COALESCE($9, contact_phone)
         WHERE id = $1
         RETURNING id, name, slug, tagline, description, logo_url, cover_url, brand, contact_email, contact_phone`,
        [
          businessId,
          input.name?.trim() || null,
          input.tagline?.trim() ?? null,
          input.description?.trim() ?? null,
          input.logoUrl ?? null,
          input.coverUrl ?? null,
          input.brand ? JSON.stringify(input.brand) : null,
          input.contactEmail ?? null,
          input.contactPhone ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Business not found.');
      }
      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'business.profile_update',
        entityType: 'business',
        entityId: businessId,
        afterData: input,
      });
      return res.rows[0];
    });
  }

  async listIntakeForms(userId: string, businessId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT id, business_id, category_code, applies_to, service_id, version, schema, is_active, created_at
         FROM form_definitions
         WHERE business_id = $1 OR business_id IS NULL
         ORDER BY business_id NULLS LAST, version DESC`,
        [businessId],
      );
      return res.rows;
    });
  }

  async saveIntakeForm(
    userId: string,
    businessId: string,
    input: {
      appliesTo: 'appointment' | 'queue' | 'membership';
      serviceId?: string;
      fields: Array<{
        key: string;
        label: string;
        type: 'text' | 'textarea' | 'select' | 'checkbox' | 'number';
        required?: boolean;
        options?: string[];
      }>;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const verRes = await client.query<{ next_ver: number }>(
        `SELECT COALESCE(MAX(version), 0) + 1 AS next_ver
         FROM form_definitions
         WHERE business_id = $1 AND applies_to = $2
           AND ($3::uuid IS NULL OR service_id = $3)`,
        [businessId, input.appliesTo, input.serviceId ?? null],
      );
      const nextVer = verRes.rows[0]?.next_ver ?? 1;

      await client.query(
        `UPDATE form_definitions
         SET is_active = false
         WHERE business_id = $1 AND applies_to = $2
           AND ($3::uuid IS NULL AND service_id IS NULL OR service_id = $3)`,
        [businessId, input.appliesTo, input.serviceId ?? null],
      );

      const res = await client.query(
        `INSERT INTO form_definitions (business_id, applies_to, service_id, version, schema, is_active)
         VALUES ($1,$2,$3,$4,$5::jsonb,true)
         RETURNING id, applies_to, service_id, version, schema`,
        [
          businessId,
          input.appliesTo,
          input.serviceId ?? null,
          nextVer,
          JSON.stringify({ fields: input.fields }),
        ],
      );
      return res.rows[0];
    });
  }

  async getOperationalReport(userId: string, businessId: string, days = 30) {
    const windowDays = Math.min(Math.max(days, 1), 365);
    const canSeeFinance = await this.rbac.hasPermissions(
      userId,
      businessId,
      null,
      ['finance.read'],
    );

    return this.db.withUserTransaction(userId, async (client) => {
      const [apptStats, queueStats, revenueStats] = await Promise.all([
        client.query<{
          total: string;
          completed: string;
          cancelled: string;
          no_show: string;
          waitlist_promoted: string;
        }>(
          `SELECT
             count(*)::text AS total,
             count(*) FILTER (WHERE status = 'completed')::text AS completed,
             count(*) FILTER (WHERE status = 'cancelled')::text AS cancelled,
             count(*) FILTER (WHERE status = 'no_show')::text AS no_show,
             count(*) FILTER (WHERE source = 'waitlist')::text AS waitlist_promoted
           FROM appointments
           WHERE business_id = $1 AND created_at >= now() - make_interval(days => $2)`,
          [businessId, windowDays],
        ),
        client.query<{
          total_entries: string;
          completed_entries: string;
          avg_wait_minutes: string | null;
        }>(
          `SELECT
             count(*)::text AS total_entries,
             count(*) FILTER (WHERE status = 'completed')::text AS completed_entries,
             ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(service_started_at, completed_at) - joined_at)) / 60.0)
               FILTER (WHERE service_started_at IS NOT NULL OR completed_at IS NOT NULL), 1)::text AS avg_wait_minutes
           FROM queue_entries
           WHERE business_id = $1 AND joined_at >= now() - make_interval(days => $2)`,
          [businessId, windowDays],
        ),
        canSeeFinance
          ? client.query<{
              paid_revenue_minor: string;
              refunded_minor: string;
            }>(
              `SELECT
                 COALESCE(SUM(amount_minor) FILTER (WHERE status = 'paid'), 0)::text AS paid_revenue_minor,
                 COALESCE((SELECT SUM(amount_minor) FROM refunds WHERE business_id = $1 AND status = 'processed'), 0)::text AS refunded_minor
               FROM payment_orders
               WHERE business_id = $1 AND created_at >= now() - make_interval(days => $2)`,
              [businessId, windowDays],
            )
          : Promise.resolve({ rows: [] }),
      ]);

      const a = apptStats.rows[0];
      const q = queueStats.rows[0];
      const totalAppts = Number(a?.total ?? 0);
      const completedAppts = Number(a?.completed ?? 0);

      return {
        windowDays,
        appointments: {
          total: totalAppts,
          completed: completedAppts,
          cancelled: Number(a?.cancelled ?? 0),
          noShow: Number(a?.no_show ?? 0),
          waitlistPromoted: Number(a?.waitlist_promoted ?? 0),
          completionRatePct:
            totalAppts > 0
              ? Math.round((completedAppts / totalAppts) * 100)
              : 0,
        },
        queues: {
          totalEntries: Number(q?.total_entries ?? 0),
          completedEntries: Number(q?.completed_entries ?? 0),
          avgWaitMinutes:
            q?.avg_wait_minutes !== null && q?.avg_wait_minutes !== undefined
              ? Number(q.avg_wait_minutes)
              : null,
        },
        finance: canSeeFinance
          ? {
              paidRevenueMinor: Number(
                revenueStats.rows[0]?.paid_revenue_minor ?? 0,
              ),
              refundedMinor: Number(revenueStats.rows[0]?.refunded_minor ?? 0),
            }
          : null,
      };
    });
  }

  async listAuditLogs(userId: string, businessId: string, limit = 50) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT id, actor_user_id, actor_kind, action, entity_type, entity_id,
                before_data, after_data, reason, created_at
         FROM audit_logs
         WHERE business_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [businessId, Math.min(limit, 200)],
      );
      return res.rows;
    });
  }

  async listVerificationDocuments(userId: string, businessId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT id, doc_type, storage_path, status, notes, reviewed_at, created_at
         FROM verification_documents
         WHERE business_id = $1
         ORDER BY created_at DESC`,
        [businessId],
      );
      return res.rows;
    });
  }

  async submitVerificationDocument(
    userId: string,
    businessId: string,
    input: { docType: string; storagePath: string; notes?: string },
  ) {
    if (!input.docType?.trim() || !input.storagePath?.trim()) {
      throw new BadRequestException('docType and storagePath are required.');
    }

    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO verification_documents (business_id, doc_type, storage_path, status, notes)
         VALUES ($1,$2,$3,'pending',$4)
         RETURNING id, doc_type, storage_path, status, created_at`,
        [
          businessId,
          input.docType.trim(),
          input.storagePath.trim(),
          input.notes?.trim() ?? null,
        ],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'verification_document.submit',
        entityType: 'verification_document',
        entityId: res.rows[0].id,
        afterData: { docType: input.docType, storagePath: input.storagePath },
      });

      return res.rows[0];
    });
  }
}

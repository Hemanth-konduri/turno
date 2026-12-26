import { resolveTxt } from 'node:dns/promises';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type BusinessDomainDto,
  type DomainKind,
} from '@turno/shared';
import { secretMatches } from '../auth/portal-session';
import { generateOpaqueToken } from '../auth/crypto.util';
import { DatabaseService } from '../database/database.service';
import { PlanLimitsService } from '../rbac/plan-limits.service';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class DomainsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly planLimits: PlanLimitsService,
  ) {}

  async allowCertificate(host: string) {
    if (process.env.CUSTOM_DOMAIN_TLS_ENABLED !== 'true' || typeof host !== 'string') {
      throw new NotFoundException();
    }
    return this.db.withServiceTransaction(async (client) => {
      const allowed = await client.query(
        `SELECT 1 FROM business_domains bd JOIN businesses b ON b.id=bd.business_id
           WHERE bd.host=$1::citext AND bd.kind='custom' AND bd.verified_at IS NOT NULL
           AND b.status='approved' AND b.deleted_at IS NULL`,
        [host],
      );
      if (!allowed.rowCount) throw new NotFoundException();
      return { allowed: true };
    });
  }

  async resolveHost(hostHeader: string, edgeProof?: string) {
    const cleanHost = (hostHeader || '').split(':')[0].trim().toLowerCase();
    if (!cleanHost) {
      throw new BadRequestException('host query parameter is required.');
    }

    return this.db.withServiceTransaction(async (client) => {
      const edgeSecret = process.env.CUSTOM_DOMAIN_EDGE_SECRET;
      if (process.env.CUSTOM_DOMAIN_TLS_ENABLED === 'true' && edgeSecret && edgeProof &&
          secretMatches(edgeProof, edgeSecret)) {
        await client.query(
          `UPDATE business_domains bd SET ssl_status='active'
             FROM businesses b WHERE b.id=bd.business_id AND bd.host=$1::citext
             AND bd.kind='custom' AND bd.verified_at IS NOT NULL AND bd.ssl_status <> 'active'
             AND b.status='approved' AND b.deleted_at IS NULL`,
          [cleanHost],
        );
      }
      const domainRes = await client.query<{
        business_id: string;
        slug: string;
        name: string;
        category_code: string;
        host: string;
        kind: DomainKind;
      }>(
        `SELECT b.id AS business_id, b.slug, b.name, b.category_code, bd.host, bd.kind
         FROM business_domains bd
         JOIN businesses b ON b.id = bd.business_id
         WHERE bd.host = $1::citext
           AND bd.verified_at IS NOT NULL AND bd.ssl_status='active'
           AND b.status = 'approved' AND b.settings->>'websitePublished' IS DISTINCT FROM 'false'
           AND b.deleted_at IS NULL
           AND (bd.kind <> 'custom' OR EXISTS (
             SELECT 1 FROM business_subscriptions bs JOIN platform_plans pp ON pp.code=bs.plan_code
             WHERE bs.business_id=b.id AND bs.status IN ('active','trialing')
               AND (bs.current_period_end > now() OR (bs.current_period_end IS NULL AND pp.price_minor=0))
               AND pp.features->>'custom_domain'='true'
           ))
         LIMIT 1`,
        [cleanHost],
      );
      if (domainRes.rows[0]) {
        const r = domainRes.rows[0];
        return {
          businessId: r.business_id,
          slug: r.slug,
          name: r.name,
          categoryCode: r.category_code,
          host: r.host,
          kind: r.kind,
        };
      }

      throw new NotFoundException(
        `No approved business mapped to host "${cleanHost}".`,
      );
    });
  }

  async listDomains(
    userId: string,
    businessId: string,
  ): Promise<BusinessDomainDto[]> {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        host: string;
        kind: DomainKind;
        is_primary: boolean;
        verification_token: string | null;
        verified_at: string | null;
        ssl_status: 'pending' | 'active' | 'failed';
        created_at: string;
      }>(
        `SELECT id, business_id, host, kind, is_primary, verification_token,
                verified_at::text, ssl_status, created_at::text
         FROM business_domains
         WHERE business_id = $1
         ORDER BY is_primary DESC, created_at ASC`,
        [businessId],
      );
      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        host: r.host,
        kind: r.kind,
        isPrimary: r.is_primary,
        verificationToken: r.verification_token,
        verifiedAt: r.verified_at,
        sslStatus: r.ssl_status,
        createdAt: r.created_at,
      }));
    });
  }

  async addDomain(
    userId: string,
    businessId: string,
    input: { host: string; kind: DomainKind },
  ): Promise<BusinessDomainDto> {
    const cleanHost = typeof input.host === 'string' ? input.host.trim().toLowerCase() : '';
    if (!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(cleanHost)) {
      throw new BadRequestException('Please provide a valid domain hostname.');
    }

    if (
      input.kind !== 'custom' ||
      cleanHost === (process.env.PLATFORM_BASE_DOMAIN || 'turno.local') ||
      cleanHost.endsWith(
        '.' + (process.env.PLATFORM_BASE_DOMAIN || 'turno.local'),
      )
    )
      throw new BadRequestException(
        'Platform domains are assigned during admin review.',
      );
    const verificationToken = `turno-verify=${generateOpaqueToken(16)}`;

    return this.db.withUserTransaction(userId, async (client) => {
      if (input.kind === 'custom') {
        await this.planLimits.assertFeatureEnabled(
          client,
          businessId,
          'custom_domain',
        );
      }

      const res = await client.query<{
        id: string;
        business_id: string;
        host: string;
        kind: DomainKind;
        is_primary: boolean;
        verification_token: string | null;
        verified_at: string | null;
        ssl_status: 'pending' | 'active' | 'failed';
        created_at: string;
      }>(
        `INSERT INTO business_domains (
           business_id, host, kind, verification_token, verified_at, ssl_status
         ) VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id, business_id, host, kind, is_primary, verification_token,
                   verified_at::text, ssl_status, created_at::text`,
        [
          businessId,
          cleanHost,
          input.kind,
          input.kind === 'custom' ? verificationToken : null,
          input.kind === 'platform_subdomain' ? new Date().toISOString() : null,
          input.kind === 'platform_subdomain' ? 'active' : 'pending',
        ],
      );
      const r = res.rows[0];

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'domain.add',
        entityType: 'business_domain',
        entityId: r.id,
        afterData: { host: cleanHost, kind: input.kind },
      });

      return {
        id: r.id,
        businessId: r.business_id,
        host: r.host,
        kind: r.kind,
        isPrimary: r.is_primary,
        verificationToken: r.verification_token,
        verifiedAt: r.verified_at,
        sslStatus: r.ssl_status,
        createdAt: r.created_at,
      };
    });
  }

  async verifyCustomDomain(
    userId: string,
    businessId: string,
    domainId: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const domRes = await client.query<{
        id: string;
        host: string;
        kind: DomainKind;
        verification_token: string | null;
        ssl_status: string;
        verified_at: string | null;
      }>(
        `SELECT id, host, kind, verification_token, ssl_status, verified_at::text
         FROM business_domains WHERE id = $1 AND business_id = $2 FOR UPDATE`,
        [domainId, businessId],
      );
      const dom = domRes.rows[0];
      if (!dom) {
        throw new NotFoundException('Domain record not found.');
      }
      if (dom.verified_at) {
        return { verified: true, host: dom.host, sslStatus: dom.ssl_status };
      }

      const isLocalDevDomain =
        process.env.NODE_ENV !== 'production' && dom.host.endsWith('.local');

      if (!isLocalDevDomain) {
        let txtMatch = false;
        try {
          const records = await resolveTxt('_turno.' + dom.host);
          const flat = records.map((record) => record.join(''));
          txtMatch = Boolean(
            dom.verification_token && flat.includes(dom.verification_token),
          );
        } catch {
          txtMatch = false;
        }
        if (!txtMatch) {
          throw new ConflictException(
            `DNS TXT verification record "${dom.verification_token}" not found on _turno.${dom.host}.`,
          );
        }
      }

      await client.query(
        `UPDATE business_domains
         SET verified_at = now(), ssl_status = 'pending'
         WHERE id = $1`,
        [dom.id],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'domain.verify',
        entityType: 'business_domain',
        entityId: dom.id,
        afterData: { host: dom.host, sslStatus: 'pending' },
      });

      return { verified: true, host: dom.host, sslStatus: 'pending' };
    });
  }

  async setPrimaryDomain(userId: string, businessId: string, domainId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      await client.query('SELECT id FROM businesses WHERE id=$1 FOR UPDATE', [businessId]);
      const domRes = await client.query<{
        id: string;
        verified_at: string | null;
        ssl_status: string;
      }>(
        `SELECT id, verified_at::text,ssl_status FROM business_domains WHERE id = $1 AND business_id = $2`,
        [domainId, businessId],
      );
      const dom = domRes.rows[0];
      if (!dom) {
        throw new NotFoundException('Domain record not found.');
      }
      if (!dom.verified_at || dom.ssl_status !== 'active') {
        throw new ConflictException(
          'Domain must be verified before setting as primary.',
        );
      }

      await client.query(
        `UPDATE business_domains SET is_primary = false WHERE business_id = $1 AND is_primary = true`,
        [businessId],
      );
      await client.query(
        `UPDATE business_domains SET is_primary = true WHERE id = $1`,
        [domainId],
      );
      return { id: domainId, isPrimary: true };
    });
  }
}

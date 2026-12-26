import { requestScope } from '../auth/request-scope';
import { ForbiddenException, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { PermissionCode } from '@turno/shared';
import { DatabaseService } from '../database/database.service';

export interface AuditLogInput {
  businessId: string | null;
  actorUserId: string | null;
  actorKind?: 'user' | 'system' | 'super_admin';
  action: string;
  entityType?: string;
  entityId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class RbacService {
  constructor(private readonly db: DatabaseService) {}

  async isPlatformAdmin(userId: string): Promise<boolean> {
    if (requestScope.getStore()?.scope !== 'admin') return false;
    const res = await this.db.withServiceTransaction((client) =>
      client.query<{ exists: boolean }>(
        `SELECT EXISTS(SELECT 1 FROM platform_admins WHERE user_id = $1 AND role='super_admin') AS exists`,
        [userId],
      ),
    );
    return Boolean(res.rows[0]?.exists);
  }

  async hasPermissions(
    userId: string,
    businessId: string,
    branchId: string | null,
    requiredPermissions: PermissionCode[],
    transaction?: PoolClient,
  ): Promise<boolean> {
    if (
      requestScope.getStore()?.scope !== 'business' ||
      requestScope.getStore()?.businessId !== businessId
    )
      return false;
    if (requiredPermissions.length === 0) {
      return this.isBusinessMember(userId, businessId);
    }

    const check = async (client: PoolClient) => {
      const permRes = await client.query<{ permission_code: string }>(
        `SELECT DISTINCT rp.permission_code
         FROM business_members bm JOIN businesses b ON b.id=bm.business_id AND b.status='approved' AND b.deleted_at IS NULL
         JOIN member_roles mr ON mr.member_id = bm.id AND mr.business_id = bm.business_id
         JOIN role_permissions rp ON rp.role_id = mr.role_id
         WHERE bm.business_id = $1
           AND bm.user_id = $2
           AND bm.status = 'active'
           AND (mr.branch_id IS NULL OR mr.branch_id = $3::uuid)`,
        [businessId, userId, branchId],
      );
      const granted = new Set(permRes.rows.map((r) => r.permission_code));
      return requiredPermissions.every((perm) => granted.has(perm));
    };
    return transaction ? check(transaction) : this.db.withServiceTransaction(check);
  }

  async assertPermissions(
    userId: string,
    businessId: string,
    branchId: string | null,
    requiredPermissions: PermissionCode[],
  ): Promise<void> {
    const ok = await this.hasPermissions(
      userId,
      businessId,
      branchId,
      requiredPermissions,
    );
    if (!ok) {
      throw new ForbiddenException(
        'You do not have permission to perform this action in this business or branch.',
      );
    }
  }

  async isBusinessMember(userId: string, businessId: string): Promise<boolean> {
    if (
      requestScope.getStore()?.scope !== 'business' ||
      requestScope.getStore()?.businessId !== businessId
    )
      return false;
    const res = await this.db.withServiceTransaction((client) =>
      client.query<{ exists: boolean }>(
        `SELECT EXISTS(
           SELECT 1 FROM business_members m JOIN businesses b ON b.id=m.business_id
           WHERE b.id=$1 AND m.user_id=$2 AND m.status='active' AND b.status='approved' AND b.deleted_at IS NULL
         ) AS exists`,
        [businessId, userId],
      ),
    );
    return Boolean(res.rows[0]?.exists);
  }

  async writeAuditLog(client: PoolClient, input: AuditLogInput): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (
         business_id, actor_user_id, actor_kind, action,
         entity_type, entity_id, before_data, after_data, reason, ip_address, user_agent
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10::inet,$11)`,
      [
        input.businessId,
        input.actorUserId,
        input.actorKind ?? 'user',
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        input.beforeData ? JSON.stringify(input.beforeData) : null,
        input.afterData ? JSON.stringify(input.afterData) : null,
        input.reason ?? null,
        input.ipAddress ?? null,
        input.userAgent ?? null,
      ],
    );
  }
}

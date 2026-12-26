import { timingSafeEqual } from 'node:crypto';
import {
  HttpException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service';
import { generateOpaqueToken, sha256Buffer } from './crypto.util';

import type { PortalScope } from './request-scope';
export function secretMatches(value?: string, expected?: string) {
  return (
    !!expected &&
    expected.length >= 32 &&
    !!value &&
    timingSafeEqual(sha256Buffer(value), sha256Buffer(expected))
  );
}
export function trustedPortal(headers: Record<string, unknown>) {
  if (
    !secretMatches(
      String(headers['x-turno-gateway'] || ''),
      process.env.PORTAL_GATEWAY_SECRET,
    )
  )
    throw new NotFoundException();
  const origin = String(headers['x-turno-origin']);
  if (
    ![
      process.env.WEB_URL || 'http://localhost:3000',
      process.env.ADMIN_ORIGIN,
    ].includes(origin)
  )
    throw new NotFoundException();
  return origin;
}
@Injectable()
export class PortalSessions {
  constructor(private db: DatabaseService) {}
  async issue(
    client: PoolClient,
    userId: string,
    scope: PortalScope,
    origin: string,
    businessId: string | null = null,
    verifiedContact = false,
  ) {
    const token = generateOpaqueToken();
    await client.query(
      `INSERT INTO portal_sessions(digest,user_id,scope,origin,business_id,expires_at,verified_contact)
      VALUES($1,$2,$3,$4,$5,now()+$6::interval,$7)`,
      [
        sha256Buffer(token),
        userId,
        scope,
        origin,
        businessId,
        scope === 'admin'
          ? '30 minutes'
          : scope === 'business'
            ? '8 hours'
            : '7 days',
        verifiedContact,
      ],
    );
    return token;
  }
  async resolve(token: string, origin?: string) {
    const res = await this.db.query(
      `SELECT s.user_id, s.scope, s.business_id, s.origin, u.email, u.full_name,
      u.email_verified_at,s.verified_contact, s.created_at FROM portal_sessions s JOIN users u ON u.id=s.user_id
      WHERE digest=$1 AND expires_at>now() AND u.status='active' AND ($2::text IS NULL OR s.origin=$2)
      AND (scope <> 'admin' OR EXISTS(SELECT 1 FROM platform_admins WHERE user_id=u.id AND role='super_admin'))
      AND (scope <> 'business' OR EXISTS(SELECT 1 FROM businesses b JOIN business_members m ON m.business_id=b.id
        WHERE b.id=s.business_id AND b.status='approved' AND b.deleted_at IS NULL AND m.user_id=u.id AND m.status='active' AND EXISTS(SELECT 1 FROM business_members owner WHERE owner.business_id=b.id AND owner.user_id=b.owner_user_id AND owner.status='active')))`,
      [sha256Buffer(token), origin ?? null],
    );
    if (!res.rows[0]) throw new UnauthorizedException('Please sign in again.');
    return res.rows[0];
  }
  async limit(key: string, max: number, minutes: number) {
    const res = await this.db.query(
      `INSERT INTO portal_rate_limits VALUES($1,1,now()+$2::interval)
      ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN portal_rate_limits.expires_at<=now() THEN 1 ELSE portal_rate_limits.attempts+1 END,
      expires_at=CASE WHEN portal_rate_limits.expires_at<=now() THEN excluded.expires_at ELSE portal_rate_limits.expires_at END
      RETURNING attempts`,
      [sha256Buffer(key), minutes + ' minutes'],
    );
    if (res.rows[0].attempts > max)
      throw new HttpException('Too many attempts. Try again later.', 429);
  }
}

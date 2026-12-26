import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { UserSummary } from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import {
  generateNumericOtp,
  sha256Buffer,
  verifyPassword,
} from './crypto.util';
import {
  SupabaseAuthService,
  type SupabaseUserRecord,
} from './supabase-auth.service';

export interface LoginInput {
  identifier: string; // email or phone
  password: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly supabaseAuth: SupabaseAuthService,
  ) {}

  async login(input: LoginInput): Promise<{ user: UserSummary }> {
    const identifier = input.identifier.trim();
    if (!identifier || !input.password) {
      throw new BadRequestException('Identifier and password are required.');
    }

    const userRow = await this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        status: string;
        password_hash: string | null;
      }>(
        `SELECT u.id, u.status, c.password_hash
         FROM users u
         LEFT JOIN user_credentials c ON c.user_id = u.id
         WHERE (u.email = $1::citext AND u.email_verified_at IS NOT NULL) OR (u.phone = $1 AND u.phone_verified_at IS NOT NULL)`,
        [identifier],
      );
      return res.rows[0] ?? null;
    });

    if (
      !userRow ||
      userRow.status !== 'active' ||
      !userRow.password_hash ||
      !verifyPassword(input.password, userRow.password_hash)
    ) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    return this.identity(userRow.id);
  }

  async requestOtp(
    phone: string,
    purpose: 'login' | 'queue_recovery',
  ): Promise<{ sent: boolean; devOtp?: string }> {
    const normalized = phone.trim();
    if (!normalized) {
      throw new BadRequestException('Phone number is required.');
    }
    if (process.env.NODE_ENV === 'production')
      throw new BadRequestException('A delivery provider is required.');
    const code = generateNumericOtp(6);
    const codeHash = sha256Buffer(code);

    await this.db.withServiceTransaction(async (client) => {
      await client.query(
        `INSERT INTO otp_challenges (phone, purpose, code_hash, expires_at)
         VALUES ($1, $2, $3, now() + interval '10 minutes')`,
        [normalized, purpose, codeHash],
      );
    });

    return {
      sent: true,
      devOtp: process.env.NODE_ENV === 'production' ? undefined : code,
    };
  }

  async verifyOtp(
    phone: string,
    code: string,
    purpose: 'login' | 'queue_recovery',
  ): Promise<boolean> {
    const normalized = phone.trim();
    const codeHash = sha256Buffer(code.trim());

    return this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        code_hash: Buffer;
        attempts: number;
      }>(
        `SELECT id, code_hash, attempts
         FROM otp_challenges
         WHERE phone = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC
         LIMIT 1 FOR UPDATE`,
        [normalized, purpose],
      );
      const challenge = res.rows[0];
      if (!challenge || challenge.attempts >= 5) {
        return false;
      }

      if (!challenge.code_hash.equals(codeHash)) {
        await client.query(
          `UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1`,
          [challenge.id],
        );
        return false;
      }

      await client.query(
        `UPDATE otp_challenges SET consumed_at = now() WHERE id = $1`,
        [challenge.id],
      );
      return true;
    });
  }

  async sendOtp(input: {
    email?: string;
    phone?: string;
    fullName?: string;
    createUser?: boolean;
  }) {
    if (!input.email?.trim() && !input.phone?.trim()) {
      throw new BadRequestException('Email or phone number is required.');
    }
    if (this.supabaseAuth.isConfigured()) {
      return this.supabaseAuth.sendOtp(input);
    }
    if (!input.phone?.trim()) {
      throw new BadRequestException(
        'Email OTP requires Supabase Auth configuration in .env.',
      );
    }
    const localRes = await this.requestOtp(input.phone, 'login');
    return {
      sent: true,
      channel: 'sms' as const,
      provider: 'local' as const,
      devOtp: localRes.devOtp,
    };
  }

  async verifyOtpAndLogin(input: {
    email?: string;
    phone?: string;
    code: string;
    fullName?: string;
  }): Promise<{ user: UserSummary }> {
    if (this.supabaseAuth.isConfigured()) {
      const supaSession = await this.supabaseAuth.verifyOtp({
        email: input.email,
        phone: input.phone,
        code: input.code,
      });

      if (
        input.email &&
        (!supaSession.user.email_confirmed_at ||
          input.email.trim().toLowerCase() !==
            supaSession.user.email?.trim().toLowerCase())
      )
        throw new UnauthorizedException('Email verification failed.');
      if (
        input.phone &&
        (!supaSession.user.phone_confirmed_at ||
          input.phone.replace(/^\+/, '') !==
            supaSession.user.phone?.replace(/^\+/, ''))
      )
        throw new UnauthorizedException('Phone verification failed.');
      const syncedUserId = await this.syncSupabaseUser(
        supaSession.user,
        input.fullName,
      );

      return this.identity(syncedUserId);
    }

    if (!input.phone?.trim()) {
      throw new BadRequestException(
        'Email OTP verification requires Supabase Auth configuration.',
      );
    }
    return this.loginWithOtp(input.phone, input.code, input.fullName);
  }

  async syncSupabaseUser(
    supaUser: SupabaseUserRecord,
    fullNameOverride?: string,
  ): Promise<string> {
    const email = supaUser.email_confirmed_at
      ? supaUser.email?.trim().toLowerCase() || null
      : null;
    const phone = supaUser.phone_confirmed_at
      ? supaUser.phone?.trim() || null
      : null;
    if (!email && !phone)
      throw new UnauthorizedException('Verified contact required.');
    const metaName =
      typeof supaUser.user_metadata?.full_name === 'string'
        ? supaUser.user_metadata.full_name.trim()
        : '';
    const displayName =
      fullNameOverride?.trim() ||
      metaName ||
      (email ? email.split('@')[0] : null) ||
      'Turno User';

    return this.db.withServiceTransaction(async (client) => {
      const existing = await client.query<{
        id: string;
        status: string;
        email: string | null;
        phone: string | null;
      }>(
        `SELECT id, status,email,phone
         FROM users
         WHERE id = $1
            OR ($2::citext IS NOT NULL AND email = $2)
            OR ($3::text IS NOT NULL AND phone = $3)
         ORDER BY (id = $1) DESC
         FOR UPDATE`,
        [supaUser.id, email, phone],
      );

      if (existing.rows[0]) {
        const row = existing.rows[0];
        if (
          existing.rows.length !== 1 ||
          (email && row.email && email !== row.email.toLowerCase()) ||
          (phone && row.phone && phone !== row.phone)
        )
          throw new UnauthorizedException('Account contacts require review.');
        await client.query(
          `DELETE FROM user_credentials WHERE user_id=$1 AND EXISTS(SELECT 1 FROM users WHERE id=$1 AND email_verified_at IS NULL AND phone_verified_at IS NULL)`,
          [row.id],
        );
        if (row.status !== 'active') {
          throw new UnauthorizedException('Account is suspended or deleted.');
        }
        await client.query(
          `UPDATE users
           SET email = COALESCE(email, $2::citext),
               phone = COALESCE(phone, $3),
               full_name = COALESCE(NULLIF($4, ''), full_name),
               email_verified_at = CASE WHEN $5::boolean THEN COALESCE(email_verified_at, now()) ELSE email_verified_at END,
               phone_verified_at = CASE WHEN $6::boolean THEN COALESCE(phone_verified_at, now()) ELSE phone_verified_at END
           WHERE id = $1`,
          [
            row.id,
            email,
            phone,
            fullNameOverride?.trim() || '',
            Boolean(email || supaUser.email_confirmed_at),
            Boolean(phone || supaUser.phone_confirmed_at),
          ],
        );
        return row.id;
      }

      await client.query(
        `INSERT INTO users (
           id, email, phone, full_name, status, email_verified_at, phone_verified_at
         ) VALUES (
           $1, $2, $3, $4, 'active',
           CASE WHEN $5::boolean THEN now() ELSE NULL END,
           CASE WHEN $6::boolean THEN now() ELSE NULL END
         )`,
        [
          supaUser.id,
          email,
          phone,
          displayName,
          Boolean(email || supaUser.email_confirmed_at),
          Boolean(phone || supaUser.phone_confirmed_at),
        ],
      );
      return supaUser.id;
    });
  }

  async loginWithOtp(
    phone: string,
    code: string,
    fullName?: string,
  ): Promise<{ user: UserSummary }> {
    const ok = await this.verifyOtp(phone, code, 'login');
    if (!ok) {
      throw new UnauthorizedException('Invalid or expired OTP.');
    }

    const normalized = phone.trim();
    const userId = await this.db.withServiceTransaction(async (client) => {
      const existing = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM users WHERE phone = $1 LIMIT 1`,
        [normalized],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].status !== 'active') {
          throw new UnauthorizedException('Account is suspended or deleted.');
        }
        await client.query(
          `UPDATE users SET phone_verified_at = COALESCE(phone_verified_at, now()) WHERE id = $1`,
          [existing.rows[0].id],
        );
        return existing.rows[0].id;
      }

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users (phone, full_name, status, phone_verified_at)
         VALUES ($1, $2, 'active', now())
         RETURNING id`,
        [normalized, fullName?.trim() || 'Turno Customer'],
      );
      return inserted.rows[0].id;
    });

    return this.identity(userId);
  }

  async updateProfile(
    userId: string,
    input: { fullName?: string; preferredLanguage?: string },
  ): Promise<UserSummary> {
    return this.db.withUserTransaction(userId, async (client) => {
      await client.query(
        `UPDATE users
         SET full_name = COALESCE($2, full_name),
             preferred_language = COALESCE($3, preferred_language)
         WHERE id = $1`,
        [
          userId,
          input.fullName?.trim() || null,
          input.preferredLanguage?.trim() || null,
        ],
      );
      return this.loadUserSummary(client, userId);
    });
  }

  async acceptInvitation(
    userId: string,
    rawToken: string,
  ): Promise<{ businessId: string; memberId: string }> {
    const tokenHash = sha256Buffer(rawToken.trim());
    return this.db.withServiceTransaction(async (client) => {
      const invRes = await client.query<{
        id: string;
        business_id: string;
        role_id: string;
        branch_id: string | null;
      }>(
        `SELECT id, business_id, role_id, branch_id
         FROM staff_invitations
         WHERE token_hash = $1
           AND accepted_at IS NULL
           AND revoked_at IS NULL
           AND expires_at > now()
           AND EXISTS (SELECT 1 FROM users u JOIN businesses b ON b.id=staff_invitations.business_id
             WHERE u.id=$2 AND b.status='approved' AND ((u.email=staff_invitations.email AND u.email_verified_at IS NOT NULL)
             OR (u.phone=staff_invitations.phone AND u.phone_verified_at IS NOT NULL)))
           FOR UPDATE`,
        [tokenHash, userId],
      );
      const inv = invRes.rows[0];
      if (!inv) {
        throw new NotFoundException('Invitation not found or expired.');
      }

      const memberRes = await client.query<{ id: string }>(
        `INSERT INTO business_members (business_id, user_id, status, joined_at)
         VALUES ($1, $2, 'active', now())
         ON CONFLICT (business_id, user_id)
         DO UPDATE SET status = 'active', joined_at = COALESCE(business_members.joined_at, now())
         RETURNING id`,
        [inv.business_id, userId],
      );
      const memberId = memberRes.rows[0].id;

      await client.query(
        `INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [inv.business_id, memberId, inv.role_id, inv.branch_id],
      );

      await client.query(
        `UPDATE staff_invitations SET accepted_at = now() WHERE id = $1`,
        [inv.id],
      );

      return { businessId: inv.business_id, memberId };
    });
  }

  private async identity(userId: string) {
    return {
      user: await this.db.withServiceTransaction((client) =>
        this.loadUserSummary(client, userId),
      ),
    };
  }

  private async loadUserSummary(
    client: PoolClient,
    userId: string,
  ): Promise<UserSummary> {
    const res = await client.query<{
      id: string;
      email: string | null;
      phone: string | null;
      full_name: string;
      avatar_url: string | null;
      platform_role: 'super_admin' | 'support' | 'finance' | null;
    }>(
      `SELECT u.id, u.email, u.phone, u.full_name, u.avatar_url, pa.role AS platform_role
       FROM users u
       LEFT JOIN platform_admins pa ON pa.user_id = u.id
       WHERE u.id = $1 AND u.status = 'active'`,
      [userId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new UnauthorizedException('User account is inactive or missing.');
    }
    return {
      id: row.id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      avatarUrl: row.avatar_url,
      platformRole: row.platform_role,
    };
  }
}

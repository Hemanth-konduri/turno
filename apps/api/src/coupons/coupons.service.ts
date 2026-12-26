import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import {
  calculateCouponDiscount,
  type CouponDiscountType,
  type CouponDto,
  type CouponValidationResult,
} from '@turno/shared';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class CouponsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  async listCoupons(userId: string, businessId: string): Promise<CouponDto[]> {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string | null;
        code: string;
        discount_type: CouponDiscountType;
        discount_value: string;
        max_discount_minor: string | null;
        min_order_minor: string;
        applies_to: string[];
        max_redemptions: number | null;
        per_user_limit: number;
        redeemed_count: number;
        valid_from: string;
        valid_until: string | null;
        is_active: boolean;
      }>(
        `SELECT id, business_id, code, discount_type, discount_value::text,
                max_discount_minor::text, min_order_minor::text, applies_to,
                max_redemptions, per_user_limit, redeemed_count,
                valid_from::text, valid_until::text, is_active
         FROM coupons
         WHERE business_id = $1
         ORDER BY created_at DESC`,
        [businessId],
      );

      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        code: r.code,
        discountType: r.discount_type,
        discountValue: Number(r.discount_value),
        maxDiscountMinor:
          r.max_discount_minor !== null ? Number(r.max_discount_minor) : null,
        minOrderMinor: Number(r.min_order_minor),
        appliesTo: r.applies_to,
        maxRedemptions: r.max_redemptions,
        perUserLimit: r.per_user_limit,
        redeemedCount: r.redeemed_count,
        validFrom: r.valid_from,
        validUntil: r.valid_until,
        isActive: r.is_active,
      }));
    });
  }

  async createCoupon(
    userId: string,
    businessId: string,
    input: {
      code: string;
      discountType: CouponDiscountType;
      discountValue: number;
      maxDiscountMinor?: number;
      minOrderMinor?: number;
      appliesTo?: string[];
      maxRedemptions?: number;
      perUserLimit?: number;
      validUntil?: string;
    },
  ) {
    if (!input.code?.trim()) {
      throw new BadRequestException('Coupon code is required.');
    }
    if (
      input.discountType === 'percent' &&
      (input.discountValue <= 0 || input.discountValue > 100)
    ) {
      throw new BadRequestException('Percentage discount must be between 1 and 100.');
    }

    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{ id: string; code: string }>(
        `INSERT INTO coupons (
           business_id, code, discount_type, discount_value, max_discount_minor,
           min_order_minor, applies_to, max_redemptions, per_user_limit, valid_until
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::timestamptz)
         RETURNING id, code`,
        [
          businessId,
          input.code.trim().toUpperCase(),
          input.discountType,
          input.discountValue,
          input.maxDiscountMinor ?? null,
          input.minOrderMinor ?? 0,
          input.appliesTo ?? ['appointment', 'membership', 'class'],
          input.maxRedemptions ?? null,
          input.perUserLimit ?? 1,
          input.validUntil ?? null,
        ],
      );

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'coupon.create',
        entityType: 'coupon',
        entityId: res.rows[0].id,
        afterData: { code: res.rows[0].code },
      });

      return res.rows[0];
    });
  }

  async validatePublicCoupon(
    slug: string,
    input: { code: string; subtotalMinor: number; appliesTo?: string },
    userId?: string | null,
  ): Promise<CouponValidationResult> {
    return this.db.withServiceTransaction(async (client) => {
      const bizRes = await client.query<{ id: string }>(
        `SELECT id FROM businesses WHERE slug = $1::citext AND status = 'approved' AND deleted_at IS NULL AND settings->>'websitePublished' IS DISTINCT FROM 'false'`,
        [slug.trim()],
      );
      if (!bizRes.rows[0]) {
        throw new NotFoundException('Business not found.');
      }
      return this.validateCouponWithClient(client, {
        businessId: bizRes.rows[0].id,
        code: input.code,
        subtotalMinor: input.subtotalMinor,
        appliesTo: input.appliesTo ?? 'appointment',
        userId: userId ?? null,
      });
    });
  }

  async validateCouponWithClient(
    client: PoolClient,
    params: {
      businessId: string;
      code: string;
      subtotalMinor: number;
      appliesTo: string;
      userId: string | null;
    },
  ): Promise<CouponValidationResult> {
    const res = await client.query<{
      id: string;
      code: string;
      discount_type: CouponDiscountType;
      discount_value: string;
      max_discount_minor: string | null;
      min_order_minor: string;
      applies_to: string[];
      max_redemptions: number | null;
      per_user_limit: number;
      redeemed_count: number;
      valid_from: string;
      valid_until: string | null;
      is_active: boolean;
    }>(
      `SELECT id, code, discount_type, discount_value::text, max_discount_minor::text,
              min_order_minor::text, applies_to, max_redemptions, per_user_limit,
              redeemed_count, valid_from::text, valid_until::text, is_active
       FROM coupons
       WHERE (business_id = $1 OR business_id IS NULL)
         AND code = $2::citext
       ORDER BY business_id NULLS LAST
       LIMIT 1
       FOR UPDATE`,
      [params.businessId, params.code.trim()],
    );
    const coupon = res.rows[0];
    if (!coupon || !coupon.is_active) {
      throw new NotFoundException('Coupon code is invalid or inactive.');
    }

    const nowMs = Date.now();
    if (new Date(coupon.valid_from).getTime() > nowMs) {
      throw new BadRequestException('Coupon is not yet active.');
    }
    if (coupon.valid_until && new Date(coupon.valid_until).getTime() < nowMs) {
      throw new BadRequestException('Coupon has expired.');
    }
    if (!coupon.applies_to.includes(params.appliesTo)) {
      throw new BadRequestException(
        `Coupon cannot be used for ${params.appliesTo}.`,
      );
    }
    if (
      coupon.max_redemptions !== null &&
      coupon.redeemed_count >= coupon.max_redemptions
    ) {
      throw new ConflictException('Coupon redemption limit reached.');
    }

    if (params.userId) {
      const userRedRes = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt
         FROM coupon_redemptions
         WHERE coupon_id = $1 AND user_id = $2`,
        [coupon.id, params.userId],
      );
      if (Number(userRedRes.rows[0]?.cnt ?? 0) >= coupon.per_user_limit) {
        throw new ConflictException(
          'You have already reached the usage limit for this coupon.',
        );
      }
    }

    const minOrder = Number(coupon.min_order_minor);
    if (params.subtotalMinor < minOrder) {
      throw new BadRequestException(
        `Minimum order of ${minOrder} minor units required for this coupon.`,
      );
    }

    const calc = calculateCouponDiscount({
      subtotalMinor: params.subtotalMinor,
      discountType: coupon.discount_type,
      discountValue: Number(coupon.discount_value),
      maxDiscountMinor:
        coupon.max_discount_minor !== null
          ? Number(coupon.max_discount_minor)
          : null,
      minOrderMinor: minOrder,
    });

    return {
      valid: true,
      couponId: coupon.id,
      code: coupon.code,
      subtotalMinor: params.subtotalMinor,
      discountMinor: calc.discountMinor,
      finalAmountMinor: calc.finalAmountMinor,
    };
  }
}

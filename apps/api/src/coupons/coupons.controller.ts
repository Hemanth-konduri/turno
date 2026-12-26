import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PERMISSIONS, type CouponDiscountType } from '@turno/shared';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { CouponsService } from './coupons.service';

@Controller()
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Post('marketplace/businesses/:slug/coupons/validate')
  validatePublicCoupon(
    @CurrentUser() user: AuthenticatedPrincipal | null,
    @Param('slug') slug: string,
    @Body() body: { code: string; subtotalMinor: number; appliesTo?: string },
  ) {
    return this.coupons.validatePublicCoupon(slug, body, user?.userId ?? null);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.COUPON_MANAGE)
  @Get('businesses/:businessId/coupons')
  listCoupons(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.coupons.listCoupons(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.COUPON_MANAGE)
  @Post('businesses/:businessId/coupons')
  createCoupon(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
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
    return this.coupons.createCoupon(user.userId, businessId, body);
  }
}

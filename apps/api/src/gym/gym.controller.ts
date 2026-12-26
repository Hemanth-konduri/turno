import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  PERMISSIONS,
  type MembershipAccessScope,
  type MembershipBranchScope,
  type MembershipDurationUnit,
  type MembershipStartRule,
} from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { GymService } from './gym.service';

@Controller()
export class GymController {
  constructor(private readonly gym: GymService) {}

  // ------------------------------------------------------------------
  // Public Gym Classes Discovery
  // ------------------------------------------------------------------
  @Get('marketplace/businesses/:slug/classes')
  listPublicClasses(
    @Param('slug') slug: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.gym.listPublicClasses(slug, branchId);
  }

  // ------------------------------------------------------------------
  // Customer Membership Purchase, QR Pass, Freeze & Class Bookings
  // ------------------------------------------------------------------
  @UseGuards(JwtAuthGuard)
  @Post('memberships/purchase')
  purchaseMembership(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      businessId: string;
      homeBranchId?: string;
      planId: string;
      chosenStartDate?: string;
      renewedFromId?: string;
    },
  ) {
    return this.gym.purchaseMembership(user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('memberships/:membershipId/qr-pass')
  getMembershipQrPass(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('membershipId') membershipId: string,
  ) {
    return this.gym.getMembershipQrPass(user.userId, membershipId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('memberships/:membershipId/freeze')
  requestFreeze(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('membershipId') membershipId: string,
    @Body() body: { startsOn: string; endsOn: string; reason?: string },
  ) {
    return this.gym.requestFreeze(user.userId, membershipId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('classes/:classSessionId/book')
  bookClass(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('classSessionId') classSessionId: string,
    @Body() body: { membershipId?: string },
  ) {
    return this.gym.bookClassSession(
      user.userId,
      classSessionId,
      body?.membershipId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('classes/:classSessionId/cancel')
  cancelClassBooking(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('classSessionId') classSessionId: string,
  ) {
    return this.gym.cancelClassBooking(user.userId, classSessionId);
  }

  // ------------------------------------------------------------------
  // Gym Staff Operations (RBAC Protected)
  // ------------------------------------------------------------------
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Get('businesses/:businessId/facilities')
  listFacilities(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.gym.listFacilities(user.userId, businessId, branchId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Post('businesses/:businessId/facilities')
  createFacility(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: { branchId: string; name: string; kind?: string; capacity?: number },
  ) {
    return this.gym.createFacility(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Get('businesses/:businessId/membership-plans')
  listPlans(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.gym.listMembershipPlans(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Post('businesses/:businessId/membership-plans')
  createPlan(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      name: string;
      description?: string;
      durationUnit: MembershipDurationUnit;
      durationCount: number;
      priceMinor: number;
      currency?: string;
      accessScope?: MembershipAccessScope;
      branchScope?: MembershipBranchScope;
      startRule?: MembershipStartRule;
      maxFreezeDays?: number;
      maxFreezeCount?: number;
      graceDays?: number;
      benefits?: string[];
      facilityIds?: string[];
    },
  ) {
    return this.gym.createMembershipPlan(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_CHECKIN)
  @Post('businesses/:businessId/memberships/checkin/scan')
  scanQrCheckin(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body() body: { branchId: string; facilityId?: string; qrPayload: string },
  ) {
    return this.gym.scanMembershipQr(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_CHECKIN)
  @Post('businesses/:businessId/attendance/:attendanceId/checkout')
  checkout(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('attendanceId') attendanceId: string,
  ) {
    return this.gym.checkoutAttendance(user.userId, businessId, attendanceId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_MANAGE)
  @Post('businesses/:businessId/memberships/:membershipId/rotate-qr')
  rotateCredential(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('membershipId') membershipId: string,
  ) {
    return this.gym.rotateCredential(user.userId, businessId, membershipId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_MANAGE)
  @Post('businesses/:businessId/memberships/:membershipId/trainer')
  assignTrainer(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('membershipId') membershipId: string,
    @Body() body: { providerId: string },
  ) {
    return this.gym.assignTrainer(
      user.userId,
      businessId,
      membershipId,
      body.providerId,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.CLASS_MANAGE)
  @Post('businesses/:businessId/classes')
  createClass(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      branchId: string;
      facilityId?: string;
      serviceId?: string;
      trainerProviderId?: string;
      title: string;
      startsAt: string;
      endsAt: string;
      capacity: number;
      waitlistCapacity?: number;
    },
  ) {
    return this.gym.createClassSession(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.CLASS_MANAGE)
  @Post('businesses/:businessId/classes/:classSessionId/bookings/:bookingId/attendance')
  markClassAttendance(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('classSessionId') classSessionId: string,
    @Param('bookingId') bookingId: string,
    @Body() body: { status: 'attended' | 'no_show' },
  ) {
    return this.gym.markClassAttendance(
      user.userId,
      businessId,
      classSessionId,
      bookingId,
      body.status,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  @Get('businesses/:businessId/reports/gym')
  getGymReport(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('days') days?: string,
  ) {
    return this.gym.getGymReport(
      user.userId,
      businessId,
      days ? Number(days) : 30,
    );
  }
}

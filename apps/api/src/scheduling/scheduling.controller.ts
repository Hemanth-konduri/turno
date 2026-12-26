import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { SchedulingService } from './scheduling.service';

@Controller()
export class SchedulingController {
  constructor(private readonly scheduling: SchedulingService) {}

  @Get('marketplace/providers/:providerId/slots')
  getPublicSlots(
    @Param('providerId') providerId: string,
    @Query('branchId') branchId: string,
    @Query('serviceId') serviceId: string | undefined,
    @Query('serviceIds') serviceIds: string | undefined,
    @Query('resourceId') resourceId: string | undefined,
    @Query('date') date: string,
    @Query('includeWalkinReserved') includeWalkinReserved?: string,
  ) {
    return this.scheduling.getProviderSlots({
      providerId,
      branchId,
      serviceId,
      serviceIds: serviceIds
        ? serviceIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      resourceId,
      date,
      includeWalkinReserved: includeWalkinReserved === 'true',
    });
  }

  @UseGuards(JwtAuthGuard)
  @Get('businesses/:businessId/providers/:providerId/schedule')
  getSchedule(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('providerId') providerId: string,
  ) {
    return this.scheduling.getProviderSchedule(
      user.userId,
      businessId,
      providerId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('businesses/:businessId/providers/:providerId/availability-rules')
  createRule(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('providerId') providerId: string,
    @Body()
    body: {
      branchId: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      slotMinutes: number;
      walkinReservedSlots?: number;
    },
  ) {
    return this.scheduling.upsertAvailabilityRule(
      user.userId,
      businessId,
      providerId,
      body,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('businesses/:businessId/providers/:providerId/availability-exceptions')
  createException(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('providerId') providerId: string,
    @Body()
    body: {
      branchId?: string;
      kind: 'leave' | 'holiday' | 'break' | 'blocked' | 'extra_hours';
      startsAt: string;
      endsAt: string;
      reason?: string;
    },
  ) {
    return this.scheduling.createAvailabilityException(
      user.userId,
      businessId,
      providerId,
      body,
    );
  }
}

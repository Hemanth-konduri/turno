import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  PERMISSIONS,
  type QueueEntryStatus,
  type QueuePriority,
  type QueueSessionStatus,
} from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { QueuesService } from './queues.service';

@Controller()
export class QueuesController {
  constructor(private readonly queues: QueuesService) {}

  // ------------------------------------------------------------------
  // Public Guest QR Queue Tracking & Recovery
  // ------------------------------------------------------------------
  @Get('public/queue/:token')
  getPublicTracker(@Param('token') token: string) {
    return this.queues.getPublicQueueTracker(token);
  }

  @Post('public/queue/:token/leave')
  leavePublicQueue(@Param('token') token: string) {
    return this.queues.leavePublicQueue(token);
  }

  @Post('public/queue/:token/offers/:offerId/respond')
  respondToOffer(
    @Param('token') token: string,
    @Param('offerId') offerId: string,
    @Body() body: { accept: boolean },
  ) {
    return this.queues.respondToOfferByToken(token, offerId, Boolean(body.accept));
  }

  @Post('public/queue/recover/request-otp')
  requestRecoveryOtp(@Body() body: { phone: string }) {
    return this.queues.requestQueueRecoveryOtp(body.phone);
  }

  @Post('public/queue/recover/verify')
  verifyRecoveryOtp(@Body() body: { phone: string; code: string }) {
    return this.queues.verifyQueueRecoveryOtp(body.phone, body.code);
  }

  @Get('public/businesses/:slug/waiting-room/:branchSlug')
  getWaitingRoomBoard(
    @Param('slug') slug: string,
    @Param('branchSlug') branchSlug: string,
  ) {
    return this.queues.getWaitingRoomBoard(slug, branchSlug);
  }

  // ------------------------------------------------------------------
  // Staff Queue Operations (RBAC Protected)
  // ------------------------------------------------------------------
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_READ)
  @Get('businesses/:businessId/queues/sessions')
  listSessions(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('date') date?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.queues.listSessions(user.userId, businessId, date, branchId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Post('businesses/:businessId/queues/sessions')
  createSession(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      branchId: string;
      departmentId?: string;
      providerId?: string;
      sessionDate?: string;
      tokenPrefix?: string;
      avgServiceMinutes?: number;
      walkinCapacity?: number;
    },
  ) {
    return this.queues.createSession(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Patch('businesses/:businessId/queues/sessions/:sessionId')
  updateSession(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('sessionId') sessionId: string,
    @Body()
    body: {
      status?: QueueSessionStatus;
      delayMinutes?: number;
      avgServiceMinutes?: number;
    },
  ) {
    return this.queues.updateSession(user.userId, businessId, sessionId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_READ)
  @Get('businesses/:businessId/queues/sessions/:sessionId/entries')
  listEntries(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('sessionId') sessionId: string,
  ) {
    return this.queues.listEntries(user.userId, businessId, sessionId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Post('businesses/:businessId/queues/sessions/:sessionId/walk-ins')
  registerWalkIn(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('sessionId') sessionId: string,
    @Body()
    body: {
      fullName: string;
      phone: string;
      priority?: QueuePriority;
      notes?: string;
      idempotencyKey?: string;
    },
  ) {
    return this.queues.registerWalkIn(user.userId, businessId, sessionId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Post('businesses/:businessId/queues/sessions/:sessionId/checkin-appointment')
  checkInAppointment(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('sessionId') sessionId: string,
    @Body() body: { appointmentId: string },
  ) {
    return this.queues.checkInAppointment(
      user.userId,
      businessId,
      sessionId,
      body.appointmentId,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Post('businesses/:businessId/queues/sessions/:sessionId/call-next')
  callNext(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('sessionId') sessionId: string,
  ) {
    return this.queues.callNext(user.userId, businessId, sessionId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Post('businesses/:businessId/queues/entries/:entryId/tracking-link')
  issueTrackingLink(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') businessId: string,
    @Param('entryId') entryId: string) {
    return this.queues.issueTrackingLink(user.userId,businessId,entryId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_MANAGE)
  @Post('businesses/:businessId/queues/entries/:entryId/transition')
  transitionEntry(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('entryId') entryId: string,
    @Body() body: { status: QueueEntryStatus; reason?: string },
  ) {
    return this.queues.transitionEntry(
      user.userId,
      businessId,
      entryId,
      body.status,
      body.reason,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.QUEUE_OVERRIDE)
  @Post('businesses/:businessId/queues/entries/:entryId/priority')
  overridePriority(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('entryId') entryId: string,
    @Body() body: { priority: QueuePriority; reason: string },
  ) {
    return this.queues.overridePriority(
      user.userId,
      businessId,
      entryId,
      body.priority,
      body.reason,
    );
  }
}

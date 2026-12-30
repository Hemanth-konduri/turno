import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePlatformAdmin } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { StorageService } from '../storage/storage.service';
import { PlatformService } from './platform.service';

@Controller('marketplace')
export class PublicAnnouncementsController {
  constructor(private readonly platform: PlatformService) {}

  @Get('plans')
  publicPlans() {
    return this.platform.getPublicPlans();
  }

  @Get('announcements')
  listAnnouncements() {
    return this.platform.getPublicAnnouncements();
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePlatformAdmin()
@Controller('admin')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly storage: StorageService,
  ) {}

  @Get('overview')
  getOverview(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.platform.getOverview(user.userId);
  }

  @Get('documents/:id')
  async document(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('id') id: string,
  ) {
    const doc = await this.platform.applicationDocument(user.userId, id);
    return doc.pdf
      ? { pdf: doc.pdf }
      : this.storage.createSignedDownloadUrl(user.userId, {
          storagePath: doc.storagePath,
        });
  }

  @Get('applications')
  listApplications(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('status') status?: string,
  ) {
    return this.platform.listApplications(user.userId, status);
  }

  @Post('applications/:businessId/documents/:documentId/review')
  reviewDocument(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('documentId') documentId: string,
    @Body() body: { status: string; reason?: string; expiresOn?: string },
  ) {
    return this.platform.reviewDocument(user.userId, businessId, documentId, body.status, body.reason, body.expiresOn);
  }

  @Post('applications/:businessId/request-details')
  requestBusinessDetails(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') id: string, @Body() body: { instructions: string }) {
    return this.platform.requestBusinessDetails(user.userId,id,body?.instructions);
  }

  @Post('applications/:businessId/decision')
  decideApplication(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      decision: 'approved' | 'rejected' | 'suspended';
      subdomain?: string;
      reason?: string;
    },
  ) {
    return this.platform.decideApplication(
      user.userId,
      businessId,
      body.decision,
      body.reason,
      body.subdomain,
    );
  }

  @Get('plans')
  listPlans(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.platform.listPlans(user.userId);
  }

  @Patch('plans/:code')
  updatePlan(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('code') code: string,
    @Body()
    body: {
      name?: string;
      priceMinor?: number;
      limits?: Record<string, number>;
      features?: Record<string, unknown>;
      commissionBps?: number;
      isActive?: boolean;
    },
  ) {
    return this.platform.updatePlan(user.userId, code, body);
  }

  @Put('businesses/:businessId/subscription')
  assignSubscription(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      planCode: string;
      status?: 'trialing' | 'active' | 'past_due' | 'cancelled';
      limitsOverride?: Record<string, number>;
      periodDays?: number;
    },
  ) {
    return this.platform.assignBusinessSubscription(
      user.userId,
      businessId,
      body,
    );
  }

  @Get('finance/reconciliation')
  getReconciliation(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('days') days?: string,
  ) {
    return this.platform.getReconciliationSummary(
      user.userId,
      days ? Number(days) : 30,
    );
  }

  @Get('reviews')
  listReviews(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('status') status?: string,
  ) {
    return this.platform.listReviews(user.userId, status);
  }

  @Patch('reviews/:reviewId/moderation')
  moderateReview(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('reviewId') reviewId: string,
    @Body() body: { status: 'published' | 'hidden'; reason?: string },
  ) {
    return this.platform.moderateReview(
      user.userId,
      reviewId,
      body.status,
      body.reason,
    );
  }

  @Post('announcements')
  publishAnnouncement(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      title: string;
      body: string;
      audience?: 'all' | 'businesses' | 'customers';
    },
  ) {
    return this.platform.publishAnnouncement(user.userId, body);
  }

  @Get('settings')
  listSettings(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.platform.listPlatformSettings(user.userId);
  }

  @Put('settings/:key')
  upsertSetting(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('key') key: string,
    @Body() body: { value: unknown },
  ) {
    return this.platform.upsertPlatformSetting(user.userId, key, body.value);
  }

  @Get('audit-logs')
  listAuditLogs(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('limit') limit?: string,
  ) {
    return this.platform.listAuditLogs(user.userId, limit ? Number(limit) : 50);
  }
}

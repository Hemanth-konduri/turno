import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PERMISSIONS, type ResourceType } from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { SalonService } from './salon.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('businesses/:businessId')
export class SalonController {
  constructor(private readonly salon: SalonService) {}

  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Get('service-categories')
  listServiceCategories(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.salon.listServiceCategories(user.userId, businessId);
  }

  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Post('service-categories')
  createServiceCategory(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body() body: { name: string; sortOrder?: number },
  ) {
    return this.salon.createServiceCategory(user.userId, businessId, body);
  }

  @RequirePermissions(PERMISSIONS.BRANCH_MANAGE)
  @Get('resources')
  listResources(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.salon.listResources(user.userId, businessId, branchId);
  }

  @RequirePermissions(PERMISSIONS.BRANCH_MANAGE)
  @Post('resources')
  createResource(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: { branchId: string; name: string; resourceType: ResourceType },
  ) {
    return this.salon.createResource(user.userId, businessId, body);
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Get('providers/:providerId/services')
  getProviderSkills(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('providerId') providerId: string,
  ) {
    return this.salon.getProviderSkills(user.userId, businessId, providerId);
  }

  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Put('providers/:providerId/services')
  setProviderSkills(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('providerId') providerId: string,
    @Body()
    body: {
      skills: Array<{
        serviceId: string;
        priceOverrideMinor?: number | null;
        durationOverrideMinutes?: number | null;
      }>;
    },
  ) {
    return this.salon.setProviderSkills(
      user.userId,
      businessId,
      providerId,
      body.skills ?? [],
    );
  }

  @RequirePermissions(PERMISSIONS.CUSTOMER_READ)
  @Get('customers')
  listCustomers(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('q') q?: string,
  ) {
    return this.salon.listBusinessCustomers(user.userId, businessId, q);
  }

  @RequirePermissions(PERMISSIONS.CUSTOMER_READ)
  @Get('customers/:customerId/history')
  getCustomerHistory(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.salon.getCustomerHistory(user.userId, businessId, customerId);
  }

  @RequirePermissions(PERMISSIONS.REPORT_READ)
  @Get('reports/salon')
  getSalonReport(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('days') days?: string,
  ) {
    return this.salon.getSalonReport(
      user.userId,
      businessId,
      days ? Number(days) : 30,
    );
  }

  @RequirePermissions(PERMISSIONS.REVIEW_RESPOND)
  @Post('reviews/:reviewId/respond')
  respondToReview(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('reviewId') reviewId: string,
    @Body() body: { response: string },
  ) {
    return this.salon.respondToReview(
      user.userId,
      businessId,
      reviewId,
      body.response,
    );
  }
}

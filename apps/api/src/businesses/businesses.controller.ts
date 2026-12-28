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
import { PERMISSIONS, type BusinessCategoryCode } from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { BusinessesService } from './businesses.service';

@Controller()
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  // Public Marketplace Discovery
  @Get('marketplace/businesses')
  searchMarketplace(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('city') city?: string,
    @Query('specialization') specialization?: string,
    @Query('maxFeeMinor') maxFeeMinor?: string,
  ) {
    return this.businesses.searchMarketplace({
      q,
      category,
      city,
      specialization,
      maxFeeMinor: maxFeeMinor ? Number(maxFeeMinor) : undefined,
    });
  }

  // Public Business Profile Page (mydomain.com/:slug)
  @Get('marketplace/businesses/:slug')
  getPublicProfile(@Param('slug') slug: string) {
    return this.businesses.getPublicProfileBySlug(slug);
  }

  @UseGuards(JwtAuthGuard)
  @Get('business-applications/requirements')
  applicationRequirements(@Query('category') category: string) {
    return this.businesses.applicationRequirements(category);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Get('businesses/:businessId/website/:slug')
  websitePreview(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') id: string, @Param('slug') slug: string) {
    return this.businesses.getPublicProfileBySlug(slug, { userId: user.userId, businessId: id });
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Patch('businesses/:businessId/publication')
  setPublication(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') id: string, @Body() body: { published: boolean }) {
    return this.businesses.setWebsitePublication(user.userId, id, body.published);
  }

  @UseGuards(JwtAuthGuard)
  @Post('business-applications/workspace')
  createPrivateWorkspace(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { name: string; city: string; categoryCode: BusinessCategoryCode; staffSize: string; address: string; latitude: number; longitude: number }) {
    return this.businesses.createPrivateWorkspace(user.userId,body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('business-applications/workspace/:id')
  privateWorkspace(@CurrentUser() user: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.businesses.privateWorkspace(user.userId,id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('business-applications/workspace/:id/setup')
  privateSetup(@CurrentUser() user: AuthenticatedPrincipal, @Param('id') id: string, @Body() body: Record<string,unknown>) {
    return this.businesses.privateWorkspace(user.userId,id,body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('business-applications/workspace/:id/verify')
  workspaceVerification(@CurrentUser() user: AuthenticatedPrincipal, @Param('id') id: string, @Body() body: { legalName: string; documents: Record<string,string> }) {
    return this.businesses.submitWorkspaceVerification(user.userId,id,body);
  }

  // Apply to onboard a new business
  @UseGuards(JwtAuthGuard)
  @Post('businesses/apply')
  apply(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      categoryCode: BusinessCategoryCode;
      name: string;
      slug: string;
      tagline?: string;
      description?: string;
      contactEmail?: string;
      contactPhone?: string;
      branchName: string;
      addressLine1: string;
      city: string;
      state?: string;
      postalCode?: string;
      timezone?: string;
    },
  ) {
    return this.businesses.applyForBusiness(user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('business-applications/revise')
  revise(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { id: string; note: string; documents: Record<string, string> },
  ) {
    return this.businesses.revise(user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('business-applications/activate')
  ownerActivation(@CurrentUser() user: AuthenticatedPrincipal, @Body() body: { id: string }) {
    return this.businesses.ownerActivation(user.userId, body.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('business-applications/mine')
  mine(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.businesses.applicationsFor(user.userId);
  }

  // Role-aware business dashboard context
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions()
  @Get('businesses/:businessId/dashboard')
  getDashboard(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.businesses.getDashboardContext(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Post('businesses/:businessId/manage')
  manage(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') businessId: string,
    @Body() body: Record<string, unknown>) {
    return this.businesses.manage(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Patch('businesses/:businessId/settings')
  updateSettings(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.businesses.updateSettings(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BRANCH_MANAGE)
  @Post('businesses/:businessId/branches')
  createBranch(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      name: string;
      slug: string;
      addressLine1: string;
      city: string;
      timezone?: string;
      phone?: string;
    },
  ) {
    return this.businesses.createBranch(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BRANCH_MANAGE)
  @Post('businesses/:businessId/departments')
  createDepartment(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body() body: { branchId: string; name: string; description?: string },
  ) {
    return this.businesses.createDepartment(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Post('businesses/:businessId/providers')
  createProvider(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      displayName: string;
      providerType?: 'doctor' | 'stylist' | 'beautician' | 'trainer' | 'other';
      specialization?: string;
      qualifications?: string[];
      experienceYears?: number;
      consultationFeeMinor?: number;
      branchId: string;
      departmentId?: string;
    },
  ) {
    return this.businesses.createProvider(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SERVICE_MANAGE)
  @Post('businesses/:businessId/services')
  createService(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      kind?:
        'consultation' | 'salon_service' | 'pt_session' | 'class' | 'other';
      name: string;
      description?: string;
      durationMinutes: number;
      priceMinor: number;
      allowPayAtLocation?: boolean;
      branchId?: string;
    },
  ) {
    return this.businesses.createService(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Get('businesses/:businessId/staff')
  listStaff(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.businesses.listStaff(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @Post('businesses/:businessId/staff/invite')
  inviteStaff(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      email?: string;
      phone?: string;
      roleCode: string;
      branchId?: string;
    },
  ) {
    return this.businesses.inviteStaff(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Patch('businesses/:businessId/profile')
  updateProfile(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      name?: string;
      tagline?: string;
      description?: string;
      logoUrl?: string;
      coverUrl?: string;
      brand?: Record<string, unknown>;
      contactEmail?: string;
      contactPhone?: string;
    },
  ) {
    return this.businesses.updateProfile(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Get('businesses/:businessId/forms')
  listIntakeForms(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.businesses.listIntakeForms(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @Put('businesses/:businessId/forms')
  saveIntakeForm(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      appliesTo: 'appointment' | 'queue' | 'membership';
      serviceId?: string;
      fields: Array<{
        key: string;
        label: string;
        type: 'text' | 'textarea' | 'select' | 'checkbox' | 'number';
        required?: boolean;
        options?: string[];
      }>;
    },
  ) {
    return this.businesses.saveIntakeForm(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  @Get('businesses/:businessId/reports/summary')
  getOperationalReport(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('days') days?: string,
  ) {
    return this.businesses.getOperationalReport(
      user.userId,
      businessId,
      days ? Number(days) : 30,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  @Get('businesses/:businessId/audit-logs')
  listAuditLogs(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('limit') limit?: string,
  ) {
    return this.businesses.listAuditLogs(
      user.userId,
      businessId,
      limit ? Number(limit) : 50,
    );
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Get('businesses/:businessId/verification-documents')
  listVerificationDocuments(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.businesses.listVerificationDocuments(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Post('businesses/:businessId/verification-documents')
  submitVerificationDocument(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body() body: { docType: string; storagePath: string; notes?: string },
  ) {
    return this.businesses.submitVerificationDocument(
      user.userId,
      businessId,
      body,
    );
  }
}

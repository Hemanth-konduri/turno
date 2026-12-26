import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PERMISSIONS, type DomainKind } from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { DomainsService } from './domains.service';

@Controller()
export class DomainsController {
  constructor(private readonly domains: DomainsService) {}

  @Get('marketplace/resolve-host')
  resolveHost(@Query('host') host: string, @Headers('x-turno-domain-edge') proof?: string) {
    return this.domains.resolveHost(host, proof);
  }

  @Get('domains/tls-allow')
  allowCertificate(@Query('domain') host: string) {
    return this.domains.allowCertificate(host);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Get('businesses/:businessId/domains')
  listDomains(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.domains.listDomains(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Post('businesses/:businessId/domains')
  addDomain(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body() body: { host: string; kind: DomainKind },
  ) {
    return this.domains.addDomain(user.userId, businessId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Post('businesses/:businessId/domains/:domainId/verify')
  verifyDomain(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('domainId') domainId: string,
  ) {
    return this.domains.verifyCustomDomain(user.userId, businessId, domainId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.BUSINESS_MANAGE)
  @Post('businesses/:businessId/domains/:domainId/primary')
  setPrimary(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('domainId') domainId: string,
  ) {
    return this.domains.setPrimaryDomain(user.userId, businessId, domainId);
  }
}

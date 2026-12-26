import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionCode } from '@turno/shared';
import type { AuthenticatedPrincipal } from '../auth/auth.types';
import {
  PLATFORM_ADMIN_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from './rbac.decorators';
import { RbacService } from './rbac.service';

interface RequestLike {
  authUser?: AuthenticatedPrincipal;
  params?: Record<string, string>;
  query?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestLike>();
    const requireAdmin = this.reflector.getAllAndOverride<boolean>(
      PLATFORM_ADMIN_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredPermissions =
      this.reflector.getAllAndOverride<PermissionCode[]>(
        REQUIRED_PERMISSIONS_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? [];

    if (
      !requireAdmin &&
      !this.reflector.getAllAndOverride(REQUIRED_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }

    const user = req.authUser;
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }

    if (requireAdmin) {
      const isAdmin = await this.rbac.isPlatformAdmin(user.userId);
      if (!isAdmin) {
        throw new ForbiddenException('Super Admin access required.');
      }
      return true;
    }

    const businessId =
      req.params?.businessId ||
      (typeof req.body?.businessId === 'string'
        ? req.body.businessId
        : undefined) ||
      req.query?.businessId;

    if (!businessId) {
      throw new BadRequestException(
        'businessId is required for authorization.',
      );
    }

    const branchId =
      req.params?.branchId ||
      (typeof req.body?.branchId === 'string'
        ? req.body.branchId
        : undefined) ||
      req.query?.branchId ||
      null;

    await this.rbac.assertPermissions(
      user.userId,
      businessId,
      branchId,
      requiredPermissions,
    );
    return true;
  }
}

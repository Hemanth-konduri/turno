import { SetMetadata } from '@nestjs/common';
import type { PermissionCode } from '@turno/shared';

export const REQUIRED_PERMISSIONS_KEY = 'required_permissions';
export const PLATFORM_ADMIN_KEY = 'require_platform_admin';

export const RequirePermissions = (...permissions: PermissionCode[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequirePlatformAdmin = () =>
  SetMetadata(PLATFORM_ADMIN_KEY, true);

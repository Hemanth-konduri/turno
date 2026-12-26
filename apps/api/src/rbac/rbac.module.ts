import { Global, Module } from '@nestjs/common';
import { PlanLimitsService } from './plan-limits.service';
import { PermissionsGuard } from './rbac.guard';
import { RbacService } from './rbac.service';

@Global()
@Module({
  providers: [RbacService, PermissionsGuard, PlanLimitsService],
  exports: [RbacService, PermissionsGuard, PlanLimitsService],
})
export class RbacModule {}

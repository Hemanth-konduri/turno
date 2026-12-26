import test from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { RbacService } from '../dist/rbac/rbac.service.js';
import { PermissionsGuard } from '../dist/rbac/rbac.guard.js';
import { requestScope } from '../dist/auth/request-scope.js';
import { secretMatches, trustedPortal } from '../dist/auth/portal-session.js';

test('private origin requires a configured gateway secret and approved origin', () => {
  assert.equal(secretMatches('', ''), false);
  assert.equal(secretMatches('a', 'a'), false);
  assert.throws(() =>
    trustedPortal({ 'x-turno-origin': 'https://untrusted.invalid' }),
  );
});
test('customer session cannot inherit staff or platform permissions from user identity', async () => {
  const rbac = new RbacService({
    withServiceTransaction() {
      throw new Error('should deny before lookup');
    },
  });
  await requestScope.run({ scope: 'customer' }, async () => {
    assert.equal(await rbac.isPlatformAdmin('owner'), false);
    assert.equal(await rbac.isBusinessMember('owner', 'clinic'), false);
    assert.equal(
      await rbac.hasPermissions('owner', 'clinic', null, ['business.manage']),
      false,
    );
  });
  await requestScope.run(
    { scope: 'business', businessId: 'clinic' },
    async () => {
      assert.equal(
        await rbac.hasPermissions('owner', 'other-clinic', null, [
          'business.manage',
        ]),
        false,
      );
    },
  );
});
test('empty permission decorator still enforces active business membership', async () => {
  const guard = new PermissionsGuard(
    { getAllAndOverride: (k) => (k === 'required_permissions' ? [] : false) },
    {
      assertPermissions: async () => {
        throw new ForbiddenException();
      },
    },
  );
  await assert.rejects(
    () =>
      guard.canActivate({
        getHandler: () => null,
        getClass: () => null,
        switchToHttp: () => ({
          getRequest: () => ({
            authUser: { userId: 'applicant' },
            params: { businessId: 'clinic' },
          }),
        }),
      }),
    ForbiddenException,
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { mapPgError } from '../dist/database/database.service.js';
import { PermissionsGuard } from '../dist/rbac/rbac.guard.js';

test('mapPgError translates GiST exclusion constraints to 409 ConflictException', () => {
  const err1 = mapPgError({ code: '23P01', constraint: 'no_provider_overlap' });
  assert.ok(err1 instanceof ConflictException);
  assert.match(err1.message, /no longer available/i);

  const err2 = mapPgError({ code: '23P01', constraint: 'one_live_offer_per_slot' });
  assert.ok(err2 instanceof ConflictException);
  assert.match(err2.message, /waitlist offer/i);
});

test('PermissionsGuard enforces businessId and branch-scoped RBAC', async () => {
  const makeContext = (req, metadata) => ({
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    _meta: metadata,
  });

  const makeGuard = (metaMap, rbacStub) =>
    new PermissionsGuard(
      {
        getAllAndOverride: (key) => metaMap[key],
      },
      rbacStub,
    );

  // Denies when RBAC asserts failure
  const guardDenied = makeGuard(
    { required_permissions: ['queue.override'] },
    {
      assertPermissions: async () => {
        throw new ForbiddenException('Denied');
      },
    },
  );

  await assert.rejects(
    () =>
      guardDenied.canActivate(
        makeContext({
          authUser: { userId: 'u1', email: 'r@a.com', platformRole: null },
          params: { businessId: 'b1' },
        }),
      ),
    ForbiddenException,
  );

  // Allows when RBAC succeeds and forwards branchId
  let capturedBranchId = null;
  const guardAllowed = makeGuard(
    { required_permissions: ['queue.manage'] },
    {
      assertPermissions: async (_u, _b, branchId) => {
        capturedBranchId = branchId;
      },
    },
  );

  const allowed = await guardAllowed.canActivate(
    makeContext({
      authUser: { userId: 'u1', email: 'r@a.com', platformRole: null },
      params: { businessId: 'b1' },
      body: { branchId: 'br1' },
    }),
  );
  assert.equal(allowed, true);
  assert.equal(capturedBranchId, 'br1');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { PlanLimitsService } from '../dist/rbac/plan-limits.service.js';

function makeClientStub(planRow, countValue) {
  return {
    query: async (sql) => {
      if (sql.includes('FROM business_subscriptions')) {
        return { rows: planRow ? [planRow] : [] };
      }
      if (sql.includes('FROM platform_plans')) {
        return {
          rows: [
            {
              code: 'free',
              name: 'Free',
              limits: { branches: 1, providers: 2, bookings_per_month: 100 },
              features: { custom_domain: false },
              commission_bps: 0,
            },
          ],
        };
      }
      return { rows: [{ cnt: String(countValue) }] };
    },
  };
}

test('PlanLimitsService blocks branch creation when plan limit is reached', async () => {
  const svc = new PlanLimitsService();
  const clientAtLimit = makeClientStub(
    {
      plan_code: 'free',
      plan_name: 'Free',
      limits: { branches: 1, providers: 2 },
      limits_override: {},
      features: { custom_domain: false },
      commission_bps: 0,
    },
    1,
  );

  await assert.rejects(
    () => svc.assertWithinLimit(clientAtLimit, 'b1', 'branches'),
    ForbiddenException,
  );
});

test('PlanLimitsService respects limits_override and feature flags', async () => {
  const svc = new PlanLimitsService();
  const clientOverridden = makeClientStub(
    {
      plan_code: 'starter',
      plan_name: 'Starter',
      limits: { branches: 1 },
      limits_override: { branches: 3 },
      features: { custom_domain: false },
      commission_bps: 200,
    },
    2,
  );

  await svc.assertWithinLimit(clientOverridden, 'b1', 'branches');
  await assert.rejects(
    () => svc.assertFeatureEnabled(clientOverridden, 'b1', 'custom_domain'),
    ForbiddenException,
  );
});

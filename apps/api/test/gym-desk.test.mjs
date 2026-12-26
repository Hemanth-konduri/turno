import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GymDeskController,
  gymRange,
  planTerms,
} from '../dist/gym/gym-desk.controller.js';
import { requestScope } from '../dist/auth/request-scope.js';

const plan = {
  price: '1999.95',
  unit: 'month',
  count: '6',
  scope: 'single_branch',
  days: '15',
  times: '2',
  grace: '3',
};
test('gym prices are stored in minor units and freeze limits must agree', () => {
  assert.deepEqual(planTerms(plan), {
    price: 199995,
    count: 6,
    days: 15,
    times: 2,
    grace: 3,
  });
  for (const change of [
    { price: '1.333' },
    { price: '-1' },
    { days: '0' },
    { times: '16' },
    { count: '0' },
    { grace: '-1' },
    { unit: 'hour' },
    { scope: 'everyone' },
  ])
    assert.throws(() => planTerms({ ...plan, ...change }));
});
test('gym reports accept a leap year and reject invalid or excessive ranges', () => {
  assert.deepEqual(gymRange('2028-01-01', '2028-12-31'), [
    '2028-01-01',
    '2028-12-31',
  ]);
  for (const pair of [
    ['2028-01-01', '2029-01-01'],
    ['2027-02-29', '2027-03-02'],
    ['2028-04-30', '2028-04-01'],
  ])
    assert.throws(() => gymRange(...pair));
});
const branch = '00000000-0000-4000-8000-000000000011';
test('gym actions reject another tenant before querying the database', async () => {
  const controller = new GymDeskController();
  await requestScope.run({ scope: 'business', businessId: 'elsewhere' }, () =>
    assert.rejects(
      controller.handle({ userId: 'u' }, 'gym', { action: 'members', branch }),
      /unavailable for your role/,
    ),
  );
});
test('check-in permission alone cannot authorize sales, plans, classes or member details', async () => {
  const ctx = {
    permissions: ['membership.checkin'],
    own: [],
    global_plan: false,
  };
  const db = {
    withUserTransaction: (_, fn) =>
      fn({ query: async () => ({ rows: [ctx] }) }),
  };
  const controller = new GymDeskController(db);
  await requestScope.run({ scope: 'business', businessId: 'gym' }, async () => {
    for (const action of [
      'members',
      'pass',
      'freeze',
      'enroll',
      'renew',
      'plan',
      'class',
      'report',
    ])
      await assert.rejects(
        controller.handle({ userId: 'u' }, 'gym', { action, branch }),
        /unavailable for your role/,
      );
  });
});

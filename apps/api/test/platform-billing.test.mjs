import test from 'node:test';
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
const { PaymentsService } = await tsImport('../src/payments/payments.service.ts', import.meta.url);
const { BusinessesService } = await tsImport('../src/businesses/businesses.service.ts', import.meta.url);
const { PlanLimitsService } = await tsImport('../src/rbac/plan-limits.service.ts', import.meta.url);

test('subscription renewal verifies the captured amount and grants a term only once', async (t) => {
  const config = { RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: 'fixture-secret', RAZORPAY_WEBHOOK_SECRET: 'fixture-webhook-secret' };
  const previous = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  Object.assign(process.env, config);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const order = { id: 'order', business_id: 'biz', purpose: 'platform_subscription', reference_type: 'platform_subscription:month:starter', amount_minor: '99900', currency: 'INR', status: 'created' };
  const writes = [];
  const client = { async query(sql, args) {
    if (sql.includes('WHERE provider_order_id') || sql.includes("provider = 'razorpay' AND provider_order_id")) return { rows: [order] };
    if (sql.includes('next_counter')) return { rows: [{ next_counter: '1' }] };
    writes.push({ sql, args });
    if (sql.includes("SET status = 'paid'")) order.status = 'paid';
    return { rows: [], rowCount: 1 };
  }};
  const service = new PaymentsService();
  const capture = { providerOrderId: 'provider-order', providerPaymentId: 'provider-payment', amountMinor: 99900, currency: 'INR', feeMinor: 0, method: 'card', raw: {} };
  await assert.rejects(service.reconcileCapturedPayment(client, { ...capture, amountMinor: 1 }), /does not match/);
  assert.equal(writes.length, 0);
  await service.reconcileCapturedPayment(client, capture);
  await service.reconcileCapturedPayment(client, capture);
  const renewal = writes.filter(({ sql }) => sql.includes('UPDATE business_subscriptions'));
  assert.equal(renewal.length, 1);
  assert.match(renewal[0].sql, /GREATEST/);
  assert.deepEqual(renewal[0].args, ['biz', 'starter', '1 month']);
  assert.equal(writes.filter(({ sql }) => sql.includes('INSERT INTO invoices')).length, 1);
});

test('expired or past due terms cannot grant paid features', async () => {
  const service = new PlanLimitsService();
  const client = { async query(sql) {
    if (sql.includes('FROM business_subscriptions')) {
      assert.match(sql, /status IN \('trialing','active'\)/);
      assert.match(sql, /current_period_end > now\(\)/);
      return { rows: [] };
    }
    return { rows: [{ code: 'free', name: 'Free', features: { custom_domain: false }, limits: { branches: 1 } }] };
  }};
  assert.equal((await service.getEffectivePlan(client, 'biz')).planCode, 'free');
  await assert.rejects(service.assertFeatureEnabled(client, 'biz', 'custom_domain'), /not included/);
});

test('owner-only publication change and private preview are separate from public lookup', async () => {
  const audit = [];
  let published = true;
  const client = { async query(sql, args) {
    if (sql.startsWith('UPDATE businesses')) {
      assert.match(sql, /owner_user_id=\$2/);
      if (args[1] !== 'owner') return { rowCount: 0 };
      published = args[2];
      return { rowCount: 1 };
    }
    assert.match(sql, /websitePublished/);
    assert.match(sql, /owner_user_id=\$2 AND id=\$3/);
    return { rows: [] };
  }};
  const service = new BusinessesService({
    withUserTransaction: (_user, work) => work(client),
    withServiceTransaction: (work) => work(client),
  }, { writeAuditLog: async (_client, event) => audit.push(event.action) });
  await assert.rejects(service.setWebsitePublication('someone-else','biz',false), /Only the approved business owner/);
  assert.equal(published, true);
  await service.setWebsitePublication('owner','biz',false);
  assert.equal(published, false);
  assert.deepEqual(audit, ['website.unpublished']);
  await assert.rejects(service.getPublicProfileBySlug('business'), /not found/);
});


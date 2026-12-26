import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCommissionMinor,
  calculateCouponDiscount,
  calculateMembershipEndDate,
  checkPlanLimit,
  extractSubdomainSlug,
  formatMoneyMinor,
  hasPlanFeature,
  PRIORITY_RANK_MAP,
} from '../dist/index.js';

test('formatMoneyMinor formats INR paise cleanly', () => {
  assert.match(formatMoneyMinor(80000, 'INR'), /800/);
  assert.match(formatMoneyMinor(199950, 'INR'), /1,999\.5/);
});

test('PRIORITY_RANK_MAP orders emergency < priority < normal', () => {
  assert.ok(PRIORITY_RANK_MAP.emergency < PRIORITY_RANK_MAP.priority);
  assert.ok(PRIORITY_RANK_MAP.priority < PRIORITY_RANK_MAP.normal);
});

test('calculateCouponDiscount enforces percentage cap, minOrder, and fixed discounts', () => {
  // 20% off 300000 = 60000, capped at maxDiscountMinor 50000
  const capped = calculateCouponDiscount({
    subtotalMinor: 300000,
    discountType: 'percent',
    discountValue: 20,
    maxDiscountMinor: 50000,
    minOrderMinor: 100000,
  });
  assert.equal(capped.discountMinor, 50000);
  assert.equal(capped.finalAmountMinor, 250000);

  // Below minimum order -> 0 discount
  const belowMin = calculateCouponDiscount({
    subtotalMinor: 50000,
    discountType: 'percent',
    discountValue: 20,
    minOrderMinor: 100000,
  });
  assert.equal(belowMin.discountMinor, 0);
  assert.equal(belowMin.finalAmountMinor, 50000);

  // Fixed discount capped at subtotal
  const fixed = calculateCouponDiscount({
    subtotalMinor: 30000,
    discountType: 'fixed',
    discountValue: 45000,
  });
  assert.equal(fixed.discountMinor, 30000);
  assert.equal(fixed.finalAmountMinor, 0);
});

test('calculateMembershipEndDate computes inclusive day, month, and year end dates', () => {
  assert.equal(calculateMembershipEndDate('2026-01-01', 'day', 30), '2026-01-30');
  assert.equal(calculateMembershipEndDate('2026-01-01', 'month', 1), '2026-01-31');
  assert.equal(calculateMembershipEndDate('2026-01-01', 'year', 1), '2026-12-31');
});

test('Phase 5 plan limits, commission bps, and subdomain extraction helpers', () => {
  assert.deepEqual(checkPlanLimit(1, 2), { allowed: true, limit: 2 });
  assert.deepEqual(checkPlanLimit(2, 2), { allowed: false, limit: 2 });
  assert.deepEqual(checkPlanLimit(100, undefined), { allowed: true, limit: null });

  assert.equal(hasPlanFeature({ custom_domain: true }, 'custom_domain'), true);
  assert.equal(hasPlanFeature({ custom_domain: false }, 'custom_domain'), false);

  // 250 bps = 2.5% commission on 100000 paise = 2500 paise
  assert.deepEqual(calculateCommissionMinor(100000, 250), {
    commissionMinor: 2500,
    netMinor: 97500,
  });

  assert.equal(extractSubdomainSlug('apollo.turno.local:3000', 'turno.local'), 'apollo');
  assert.equal(extractSubdomainSlug('www.turno.local', 'turno.local'), null);
  assert.equal(extractSubdomainSlug('booking.apollocare.com', 'turno.local'), null);
});

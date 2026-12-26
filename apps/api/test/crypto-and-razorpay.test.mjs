import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {
  hashPassword,
  verifyPassword,
  generateOpaqueToken,
  sha256Buffer,
} from '../dist/auth/crypto.util.js';
import {
  verifyAccessToken,
  verifyAccessTokenSync,
} from '../dist/auth/auth.guard.js';
import { shouldUseDatabaseSsl } from '../dist/config/env.js';
import {
  computeRazorpayWebhookSignature,
  verifyRazorpayWebhookSignature,
  verifyRazorpayPaymentSignature,
} from '../dist/payments/razorpay-signature.js';

test('scrypt password hashing verifies seeded hash and newly generated hashes', () => {
  const seededHash =
    'scrypt:turno-dev-salt-01:73d628ecc5413b71bc7644f3789d3efc2a49aa9fed0abafd1dbc403de729a96990241bdbbeddf8439716444bb5a364480fa0ae56685cac21ba0a947a0da0f803';
  assert.equal(verifyPassword('Password123!', seededHash), true);
  assert.equal(verifyPassword('WrongPassword', seededHash), false);

  const fresh = hashPassword('MySecretPass99!');
  assert.equal(verifyPassword('MySecretPass99!', fresh), true);
  assert.equal(verifyPassword('OtherPass', fresh), false);
});

test('QR opaque token hashes deterministically with sha256', () => {
  const tok = generateOpaqueToken(32);
  assert.ok(tok.length >= 40);
  const h1 = sha256Buffer(tok);
  const h2 = sha256Buffer(tok);
  assert.equal(h1.equals(h2), true);
  assert.equal(h1.length, 32);
});

test('Razorpay webhook and payment signature verification rejects tampering', () => {
  const secret = 'whsec_test_secret_123';
  const payload = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_123', order_id: 'order_123', amount: 80000 } } },
  });
  const sig = computeRazorpayWebhookSignature(payload, secret);

  assert.equal(verifyRazorpayWebhookSignature(payload, sig, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(payload + ' ', sig, secret), false);
  assert.equal(verifyRazorpayWebhookSignature(payload, sig, 'wrong_secret'), false);
  assert.equal(verifyRazorpayWebhookSignature(payload, undefined, secret), false);

  const paySig = computeRazorpayWebhookSignature('order_123|pay_123', 'key_sec');
  assert.equal(
    verifyRazorpayPaymentSignature('order_123', 'pay_123', paySig, 'key_sec'),
    true,
  );
  assert.equal(
    verifyRazorpayPaymentSignature('order_123', 'pay_999', paySig, 'key_sec'),
    false,
  );
});

test('Supabase SSL detection and dual JWT secret verification work cleanly', async () => {
  delete process.env.DATABASE_SSL;
  assert.equal(
    shouldUseDatabaseSsl(
      'postgresql://postgres.abc:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres',
    ),
    true,
  );
  assert.equal(
    shouldUseDatabaseSsl('postgresql://postgres:postgres@localhost:5432/turno'),
    false,
  );

  process.env.JWT_SECRET = 'local-jwt-secret-123456';
  process.env.SUPABASE_JWT_SECRET = 'supabase-jwt-secret-654321';

  const supaToken = jwt.sign(
    { sub: 'u-supa-1', email: 'user@supa.test' },
    process.env.SUPABASE_JWT_SECRET,
  );
  const decodedSync = verifyAccessTokenSync(supaToken);
  assert.equal(decodedSync.userId, 'u-supa-1');
  assert.equal(decodedSync.email, 'user@supa.test');

  const decodedAsync = await verifyAccessToken(supaToken);
  assert.equal(decodedAsync.userId, 'u-supa-1');
});

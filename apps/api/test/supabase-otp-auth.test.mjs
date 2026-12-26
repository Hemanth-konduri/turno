import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { verifyAccessToken } from '../dist/auth/auth.guard.js';
import { SupabaseAuthService } from '../dist/auth/supabase-auth.service.js';

test('verifyAccessToken verifies ES256 asymmetric Supabase JWT via JWKS key', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });

  const token = jwt.sign(
    { sub: 'supa-user-123', email: 'patient@example.com' },
    privateKey,
    { algorithm: 'ES256', keyid: 'kid-1', expiresIn: '1h' },
  );

  const principal = await verifyAccessToken(token, async () => [publicKey]);
  assert.equal(principal.userId, 'supa-user-123');
  assert.equal(principal.email, 'patient@example.com');

  const { publicKey: wrongPub } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  await assert.rejects(() =>
    verifyAccessToken(token, async () => [wrongPub]),
  );
});

test('SupabaseAuthService sends OTP without confirmation links and verifies email/SMS OTP', async () => {
  process.env.SUPABASE_URL = 'https://demo.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon-key-123';

  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    if (String(url).endsWith('/auth/v1/otp')) {
      return new Response('{}', { status: 200 });
    }
    if (String(url).endsWith('/auth/v1/verify')) {
      return new Response(
        JSON.stringify({
          access_token: 'access-abc',
          refresh_token: 'refresh-xyz',
          expires_in: 3600,
          user: { id: 'u-1', email: 'test@example.com' },
        }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const svc = new SupabaseAuthService();
    const sendRes = await svc.sendOtp({
      email: 'Test@Example.com',
      fullName: 'Test Patient',
    });
    assert.deepEqual(sendRes, {
      sent: true,
      channel: 'email',
      provider: 'supabase',
    });
    assert.equal(calls[0].body.email, 'test@example.com');
    assert.equal(calls[0].body.redirect_to, undefined);

    const verifyRes = await svc.verifyOtp({
      email: 'test@example.com',
      code: '123456',
    });
    assert.equal(verifyRes.accessToken, 'access-abc');
    assert.equal(verifyRes.user.id, 'u-1');
    assert.equal(calls[1].body.type, 'email');
    assert.equal(calls[1].body.token, '123456');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

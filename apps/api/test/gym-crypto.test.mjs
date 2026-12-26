import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptMembershipSecret,
  encryptMembershipSecret,
  generateMembershipSecretHex,
  parseQrPass,
  signMembershipQrPass,
  verifyQrPassSignature,
} from '../dist/gym/gym.crypto.js';

test('AES-256-GCM membership credential encryption round-trips cleanly', () => {
  const master = 'dev-super-secret-change-in-production-32chars';
  const rawSecret = generateMembershipSecretHex();
  const encrypted = encryptMembershipSecret(rawSecret, master);
  assert.ok(Buffer.isBuffer(encrypted));
  assert.notEqual(encrypted.toString('utf8'), rawSecret);

  const decrypted = decryptMembershipSecret(encrypted, master);
  assert.equal(decrypted, rawSecret);
});

test('Short-lived signed gym QR pass verifies valid tokens and rejects tampered or expired ones', () => {
  const secret = generateMembershipSecretHex();
  const membershipId = 'm1000000-0000-0000-0000-000000000001';
  const nowSec = 1_800_000_000;

  const qrPayload = signMembershipQrPass(membershipId, 1, secret, nowSec, 'nonce1234');
  const parsed = parseQrPass(qrPayload);
  assert.ok(parsed);
  assert.equal(parsed.membershipId, membershipId);
  assert.equal(parsed.version, 1);

  // Valid at +30s
  assert.deepEqual(verifyQrPassSignature(parsed, secret, nowSec + 30, 120), {
    valid: true,
  });

  // Expired at +125s
  assert.deepEqual(verifyQrPassSignature(parsed, secret, nowSec + 125, 120), {
    valid: false,
    reason: 'expired',
  });

  // Wrong secret
  const otherSecret = generateMembershipSecretHex();
  assert.deepEqual(
    verifyQrPassSignature(parsed, otherSecret, nowSec + 10, 120),
    { valid: false, reason: 'invalid_signature' },
  );

  // Tampered payload
  const tampered = parseQrPass(qrPayload.replace(membershipId, 'm999'));
  assert.ok(tampered);
  assert.deepEqual(verifyQrPassSignature(tampered, secret, nowSec + 10, 120), {
    valid: false,
    reason: 'invalid_signature',
  });
});

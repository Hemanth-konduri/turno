import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

function deriveAesKey(masterSecret: string): Buffer {
  return createHash('sha256').update(masterSecret, 'utf8').digest();
}

export function generateMembershipSecretHex(): string {
  return randomBytes(32).toString('hex');
}

export function encryptMembershipSecret(
  rawSecretHex: string,
  masterSecret: string,
): Buffer {
  const key = deriveAesKey(masterSecret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(rawSecretHex, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptMembershipSecret(
  payload: Buffer,
  masterSecret: string,
): string {
  const key = deriveAesKey(masterSecret);
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
    'utf8',
  );
}

export interface ParsedQrPass {
  membershipId: string;
  version: number;
  iatSec: number;
  nonce: string;
  signatureHex: string;
}

export function signMembershipQrPass(
  membershipId: string,
  version: number,
  rawSecretHex: string,
  nowSec = Math.floor(Date.now() / 1000),
  nonce = randomBytes(8).toString('hex'),
): string {
  const canonical = `${membershipId}:${version}:${nowSec}:${nonce}`;
  const sigHex = createHmac('sha256', rawSecretHex)
    .update(canonical, 'utf8')
    .digest('hex');
  return `m1.${membershipId}.${version}.${nowSec}.${nonce}.${sigHex}`;
}

export function parseQrPass(qrPayload: string): ParsedQrPass | null {
  const parts = qrPayload.trim().split('.');
  if (parts.length !== 6 || parts[0] !== 'm1') {
    return null;
  }
  const version = Number(parts[2]);
  const iatSec = Number(parts[3]);
  if (
    !parts[1] ||
    !Number.isInteger(version) ||
    version < 1 ||
    !Number.isInteger(iatSec) ||
    !parts[4] ||
    !parts[5]
  ) {
    return null;
  }
  return {
    membershipId: parts[1],
    version,
    iatSec,
    nonce: parts[4],
    signatureHex: parts[5],
  };
}

export function verifyQrPassSignature(
  parsed: ParsedQrPass,
  rawSecretHex: string,
  nowSec = Math.floor(Date.now() / 1000),
  maxAgeSec = 120,
): { valid: boolean; reason?: 'expired' | 'invalid_signature' } {
  const canonical = `${parsed.membershipId}:${parsed.version}:${parsed.iatSec}:${parsed.nonce}`;
  const expectedHex = createHmac('sha256', rawSecretHex)
    .update(canonical, 'utf8')
    .digest('hex');

  const sigBuf = Buffer.from(parsed.signatureHex, 'utf8');
  const expBuf = Buffer.from(expectedHex, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  const age = nowSec - parsed.iatSec;
  if (age > maxAgeSec || age < -15) {
    return { valid: false, reason: 'expired' };
  }

  return { valid: true };
}

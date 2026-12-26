import test from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  buildSafeStoragePath,
  StorageService,
} from '../dist/storage/storage.service.js';

test('buildSafeStoragePath sanitizes filenames and rejects unsupported extensions', () => {
  const path = buildSafeStoragePath({
    scope: 'verification_doc',
    userId: 'u1',
    businessId: 'b1',
    fileName: '../../clinic license (2026).PDF',
  });
  assert.match(path, /^businesses\/b1\/verification\/\d+-[a-z0-9]+-.*clinic_license__2026_\.PDF$/);

  assert.throws(
    () =>
      buildSafeStoragePath({
        scope: 'user_avatar',
        userId: 'u1',
        fileName: 'malware.exe',
      }),
    BadRequestException,
  );
});

test('StorageService enforces tenant access on signed download URLs', async () => {
  process.env.SUPABASE_URL = 'https://demo.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'turno-files';

  const svc = new StorageService({
    isPlatformAdmin: async () => false,
    isBusinessMember: async (_uid, bizId) => bizId === 'b-allowed',
    assertPermissions: async () => undefined,
  });

  await assert.rejects(
    () =>
      svc.createSignedDownloadUrl('u1', {
        storagePath: 'businesses/b-other/verification/doc.pdf',
      }),
    ForbiddenException,
  );

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ signedURL: '/object/sign/turno-files/users/u1/avatar/a.png?token=xyz' }),
      { status: 200 },
    );

  try {
    const res = await svc.createSignedDownloadUrl('u1', {
      storagePath: 'users/u1/avatar/a.png',
      expiresInSeconds: 300,
    });
    assert.equal(res.bucket, 'turno-files');
    assert.match(res.signedUrl, /^https:\/\/demo\.supabase\.co\/storage\/v1\/object\/sign/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

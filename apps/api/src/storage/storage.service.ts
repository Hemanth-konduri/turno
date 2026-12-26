import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PERMISSIONS } from '@turno/shared';
import { loadConfig } from '../config/env';
import { RbacService } from '../rbac/rbac.service';

export type StorageUploadScope =
  | 'business_brand'
  | 'provider_photo'
  | 'verification_doc'
  | 'user_avatar';

const ALLOWED_EXT = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'svg',
  'pdf',
]);

export function buildSafeStoragePath(params: {
  scope: StorageUploadScope;
  userId: string;
  businessId?: string;
  fileName: string;
}): string {
  const cleanName = params.fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.');
  const ext = cleanName.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXT.has(ext)) {
    throw new BadRequestException(
      'Unsupported file type. Allowed: png, jpg, jpeg, webp, svg, pdf.',
    );
  }

  const unique = `${Date.now()}-${randomUUID().slice(0, 8)}-${cleanName}`;

  if (params.scope === 'user_avatar') {
    return `users/${params.userId}/avatar/${unique}`;
  }
  if (!params.businessId) {
    throw new BadRequestException(
      `businessId is required for scope "${params.scope}".`,
    );
  }
  if (params.scope === 'business_brand') {
    return `businesses/${params.businessId}/brand/${unique}`;
  }
  if (params.scope === 'provider_photo') {
    return `businesses/${params.businessId}/providers/${unique}`;
  }
  return `businesses/${params.businessId}/verification/${unique}`;
}

@Injectable()
export class StorageService {
  constructor(private readonly rbac: RbacService) {}

  async createSignedUploadUrl(
    userId: string,
    input: {
      scope: StorageUploadScope;
      businessId?: string;
      fileName: string;
    },
  ) {
    if (input.scope !== 'user_avatar') {
      if (!input.businessId) {
        throw new BadRequestException('businessId is required.');
      }
      const perm =
        input.scope === 'provider_photo'
          ? PERMISSIONS.STAFF_MANAGE
          : PERMISSIONS.BUSINESS_MANAGE;
      await this.rbac.assertPermissions(userId, input.businessId, null, [perm]);
    }

    const cfg = loadConfig();
    if (!cfg.supabaseUrl || !cfg.supabaseServiceRoleKey) {
      throw new BadRequestException(
        'Supabase Storage is not configured in .env.',
      );
    }

    const objectPath = buildSafeStoragePath({
      scope: input.scope,
      userId,
      businessId: input.businessId,
      fileName: input.fileName,
    });

    const base = cfg.supabaseUrl.replace(/\/$/, '');
    const endpoint = `${base}/storage/v1/object/upload/sign/${cfg.supabaseStorageBucket}/${objectPath}`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseServiceRoleKey,
        Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new BadRequestException(
        `Unable to create signed upload URL (${resp.status}): ${errText}`,
      );
    }

    const data = (await resp.json()) as {
      url?: string;
      token?: string;
    };

    const relativeUrl = data.url ?? '';
    const signedUrl = relativeUrl.startsWith('http')
      ? relativeUrl
      : `${base}/storage/v1${relativeUrl.startsWith('/') ? '' : '/'}${relativeUrl}`;

    return {
      bucket: cfg.supabaseStorageBucket,
      storagePath: objectPath,
      signedUrl,
      token: data.token ?? null,
    };
  }

  async createSignedDownloadUrl(
    userId: string,
    input: { storagePath: string; expiresInSeconds?: number },
  ) {
    const cleanPath = input.storagePath.replace(/^\/+/, '');
    if (!cleanPath || cleanPath.includes('..')) {
      throw new BadRequestException('Invalid storagePath.');
    }

    // Enforce ownership / tenant access
    const isAdmin = await this.rbac.isPlatformAdmin(userId);
    if (!isAdmin) {
      if (cleanPath.startsWith(`users/${userId}/`)) {
        // allowed
      } else if (cleanPath.startsWith('businesses/')) {
        const parts = cleanPath.split('/');
        const businessId = parts[1];
        if (!businessId) {
          throw new ForbiddenException('Access denied.');
        }
        const isMember = await this.rbac.isBusinessMember(userId, businessId);
        if (!isMember) {
          throw new ForbiddenException(
            'You do not have access to this business file.',
          );
        }
      } else {
        throw new ForbiddenException('Access denied to this file.');
      }
    }

    const cfg = loadConfig();
    if (!cfg.supabaseUrl || !cfg.supabaseServiceRoleKey) {
      throw new BadRequestException(
        'Supabase Storage is not configured in .env.',
      );
    }

    const expiresIn = Math.min(Math.max(input.expiresInSeconds ?? 300, 30), 3600);
    const base = cfg.supabaseUrl.replace(/\/$/, '');
    const endpoint = `${base}/storage/v1/object/sign/${cfg.supabaseStorageBucket}/${cleanPath}`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseServiceRoleKey,
        Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new BadRequestException(
        `Unable to create signed download URL (${resp.status}): ${errText}`,
      );
    }

    const data = (await resp.json()) as { signedURL?: string; signedUrl?: string };
    const rel = data.signedURL ?? data.signedUrl ?? '';
    const signedUrl = rel.startsWith('http')
      ? rel
      : `${base}/storage/v1${rel.startsWith('/') ? '' : '/'}${rel}`;

    return {
      bucket: cfg.supabaseStorageBucket,
      storagePath: cleanPath,
      signedUrl,
      expiresInSeconds: expiresIn,
    };
  }
}

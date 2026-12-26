import { PortalSessions, trustedPortal } from './portal-session';
import { requestScope } from './request-scope';
import { createPublicKey, type JsonWebKey, type KeyObject } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { loadConfig } from '../config/env';
import type { AuthenticatedPrincipal } from './auth.types';

interface JwtPayload {
  sub: string;
  email?: string | null;
  phone?: string | null;
  platformRole?: 'super_admin' | 'support' | 'finance' | null;
}

interface CachedJwk {
  kid?: string;
  keyObject: KeyObject;
}

let jwksCache: { url: string; fetchedAtMs: number; keys: CachedJwk[] } | null =
  null;

export function clearJwksCache(): void {
  jwksCache = null;
}

async function fetchJwksKeys(
  supabaseUrl: string,
  forceRefresh = false,
): Promise<CachedJwk[]> {
  const jwksUrl = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`;
  const now = Date.now();
  if (
    !forceRefresh &&
    jwksCache &&
    jwksCache.url === jwksUrl &&
    now - jwksCache.fetchedAtMs < 10 * 60_000
  ) {
    return jwksCache.keys;
  }

  const resp = await fetch(jwksUrl);
  if (!resp.ok) {
    throw new UnauthorizedException('Unable to fetch Supabase JWKS keys.');
  }
  const body = (await resp.json()) as {
    keys?: Array<JsonWebKey & { kid?: string }>;
  };
  const keys: CachedJwk[] = (body.keys ?? []).map((jwk) => ({
    kid: jwk.kid,
    keyObject: createPublicKey({ key: jwk, format: 'jwk' }),
  }));
  jwksCache = { url: jwksUrl, fetchedAtMs: now, keys };
  return keys;
}

export function verifyAccessTokenSync(token: string): AuthenticatedPrincipal {
  const cfg = loadConfig();
  const secrets = [cfg.jwtSecret];
  if (cfg.supabaseJwtSecret && cfg.supabaseJwtSecret !== cfg.jwtSecret) {
    secrets.push(cfg.supabaseJwtSecret);
  }

  let lastErr: unknown;
  for (const secret of secrets) {
    try {
      const decoded = jwt.verify(token, secret) as JwtPayload;
      return {
        userId: decoded.sub,
        email: decoded.email ?? null,
        platformRole: decoded.platformRole ?? null,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new UnauthorizedException('Invalid or expired session token.');
}

export async function verifyAccessToken(
  token: string,
  jwksResolver?: (kid?: string, forceRefresh?: boolean) => Promise<KeyObject[]>,
): Promise<AuthenticatedPrincipal> {
  const decodedComplete = jwt.decode(token, { complete: true }) as {
    header?: { alg?: string; kid?: string };
  } | null;
  const alg = decodedComplete?.header?.alg ?? 'HS256';
  const kid = decodedComplete?.header?.kid;

  if (alg.startsWith('HS')) {
    return verifyAccessTokenSync(token);
  }

  const cfg = loadConfig();
  const resolveKeys = async (forceRefresh: boolean): Promise<KeyObject[]> => {
    if (jwksResolver) {
      return jwksResolver(kid, forceRefresh);
    }
    if (!cfg.supabaseUrl || cfg.supabaseUrl.includes('<PROJECT_REF>')) {
      throw new UnauthorizedException(
        'Supabase URL not configured for asymmetric JWT.',
      );
    }
    const entries = await fetchJwksKeys(cfg.supabaseUrl, forceRefresh);
    const matching = kid ? entries.filter((e) => e.kid === kid) : entries;
    return (matching.length > 0 ? matching : entries).map((e) => e.keyObject);
  };

  let keys = await resolveKeys(false);
  if (keys.length === 0) {
    keys = await resolveKeys(true);
  }

  let lastErr: unknown;
  for (const key of keys) {
    try {
      const decoded = jwt.verify(token, key, {
        algorithms: [alg as jwt.Algorithm],
      }) as JwtPayload;
      return {
        userId: decoded.sub,
        email: decoded.email ?? null,
        platformRole: decoded.platformRole ?? null,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  // Retry once after cache refresh in case Supabase rotated its signing key
  const refreshedKeys = await resolveKeys(true);
  for (const key of refreshedKeys) {
    try {
      const decoded = jwt.verify(token, key, {
        algorithms: [alg as jwt.Algorithm],
      }) as JwtPayload;
      return {
        userId: decoded.sub,
        email: decoded.email ?? null,
        platformRole: decoded.platformRole ?? null,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new UnauthorizedException('Invalid or expired session token.');
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(protected readonly sessions: PortalSessions) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const token = req.headers.authorization?.match(
      /^Bearer ([A-Za-z0-9_-]{43})$/,
    )?.[1];
    if (!token) throw new UnauthorizedException('Sign in required.');
    const session = await this.sessions.resolve(token);
    if (
      session.scope === 'admin' &&
      trustedPortal(req.headers) !== session.origin
    )
      throw new UnauthorizedException();
    if (
      session.scope === 'admin' &&
      !['GET', 'HEAD'].includes(req.method) &&
      Date.now() - new Date(session.created_at).getTime() > 300000
    )
      throw new UnauthorizedException(
        'Sign in with your passkey again to continue.',
      );
    Object.assign(requestScope.getStore() || {}, {
      scope: session.scope,
      businessId: session.business_id,
    });
    req.authUser = {
      userId: session.user_id,
      email: session.email,
      platformRole: session.scope === 'admin' ? 'super_admin' : null,
    };
    req.rawAccessToken = token;
    return true;
  }
}
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  async canActivate(context: ExecutionContext) {
    if (!context.switchToHttp().getRequest().headers.authorization) return true;
    return super.canActivate(context);
  }
}

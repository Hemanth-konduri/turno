import 'server-only';
import { timingSafeEqual, createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';

export const publicOrigin = () => {
  const configured = process.env.WEB_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'http://localhost:3000';
};
export function privateStaff(h: Pick<Headers, 'get'>) {
  const adminOrigin = process.env.ADMIN_ORIGIN;
  if (!adminOrigin) return false;
  const adminUrl = new URL(adminOrigin);
  const secret = process.env.ADMIN_EDGE_SECRET;
  const presented = h.get('x-turno-private-edge') || '';
  if (presented) {
    return (
      !!secret &&
      secret.length >= 32 &&
      (h.get('host') === adminUrl.host ||
        h.get('x-turno-staff-host') === adminUrl.host) &&
      timingSafeEqual(
        createHash('sha256').update(secret).digest(),
        createHash('sha256').update(presented).digest(),
      )
    );
  }

  // On local development loopback/admin.localhost without a reverse proxy, allow direct staff host access.
  // Production always requires the shared x-turno-private-edge header.
  if (
    process.env.NODE_ENV === 'development' &&
    h.get('host') === adminUrl.host &&
    ['localhost', '127.0.0.1', 'admin.localhost'].includes(adminUrl.hostname)
  ) {
    return true;
  }

  return false;
}
export async function requireStaff() {
  if (!privateStaff(await headers())) notFound();
}
export type Scope = 'customer' | 'business' | 'admin';
export function cookieName(scope: Scope) {
  return (
    (process.env.NODE_ENV === 'production' ? '__Host-' : '') + 'turno_' + scope
  );
}
export async function upstream(
  path: string,
  scope: Scope,
  method = 'GET',
  body?: string,
  tokenOverride?: string,
) {
  const h = await headers();
  const staff = privateStaff(h);
  if (scope === 'admin' && !staff) notFound();
  const token =
    tokenOverride ?? (await cookies()).get(cookieName(scope))?.value;
  const origin =
    staff && scope === 'admin' ? process.env.ADMIN_ORIGIN! : publicOrigin();
  const url =
    (process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000') + path;
  const init: RequestInit = {
    method,
    cache: 'no-store',
    redirect: 'error',
    headers: {
      connection: 'close',
      'content-type': 'application/json',
      'x-turno-client-ip': h.get('x-turno-client-ip') || 'direct',
      'x-turno-gateway': process.env.PORTAL_GATEWAY_SECRET || '',
      'x-turno-origin': origin,
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body,
  };
  try {
    return await fetch(url, init);
  } catch (err) {
    if (method === 'GET') {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return await fetch(url, init);
    }
    throw err;
  }
}
export async function session(
  scope: Scope,
): Promise<{
  fullName: string;
  email: string;
  verified: boolean;
  scope: Scope;
  businessId: string;
} | null> {
  if (!(await cookies()).has(cookieName(scope))) return null;
  const r = await upstream('/auth/me', scope);
  if (r.status === 401) return null;
  if (!r.ok) throw new Error('Session service unavailable.');
  const data = await r.json();
  return data.scope === scope ? data : null;
}

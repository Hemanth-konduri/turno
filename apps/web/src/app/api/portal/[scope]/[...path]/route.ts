import { NextRequest, NextResponse } from 'next/server';
import {
  cookieName,
  privateStaff,
  publicOrigin,
  upstream,
  type Scope,
} from '@/lib/portal-server';

async function handle(
  req: NextRequest,
  ctx: { params: Promise<{ scope: string; path: string[] }> },
) {
  const { scope: raw, path: parts } = await ctx.params;
  if (
    !['customer', 'business', 'admin'].includes(raw) ||
    parts.some((p) => !/^[a-zA-Z0-9_-]+$/.test(p))
  )
    return new Response(null, { status: 404 });
  const scope = raw as Scope,
    path = '/' + parts.join('/'),
    search = req.nextUrl.search || '';
  const staff = scope === 'admin',
    origin = staff ? process.env.ADMIN_ORIGIN : publicOrigin();
  if (
    !origin ||
    (staff
      ? !privateStaff(req.headers)
      : req.headers.get('host') !== new URL(origin).host)
  )
    return new Response(null, { status: 404 });
  const hasBody = ['POST', 'PATCH', 'PUT'].includes(req.method);
  if (
    hasBody &&
    (req.headers.get('origin') !== origin ||
      req.headers.get('content-type')?.split(';')[0] !== 'application/json')
  )
    return new Response(null, { status: 403 });
  const common = path === '/auth/logout' || path === '/auth/me';
  const customerAllowed =
    scope === 'customer' &&
    ([
      '/auth/login',
      '/auth/otp/send',
      '/auth/otp/verify',
      '/auth/invitations/accept',
      '/businesses/apply',
      '/business-applications/mine',
      '/business-applications/workspace',
      '/business-applications/activate',
      '/business-applications/requirements',
      '/business-applications/revise',
      '/me/account',
      '/me/live',
      '/me/notifications/read',
      '/me/favourites',
      '/me/dependents','/me/dependents/remove',
      '/me/notification-preferences',
      '/appointments',
      '/memberships/purchase',
      '/payments/orders/appointment',
      '/payments/orders/membership',
      '/support/tickets',
      '/marketplace/businesses',
      '/public/queue/recover/request-otp',
      '/public/queue/recover/verify',
    ].includes(path) ||
      /^\/business-applications\/workspace\/[\da-f-]{36}(?:\/verify)?$/.test(path) ||
      /^\/me\/notifications\/[\da-f-]{36}\/read$/.test(path) ||
      /^\/memberships\/[\da-f-]{36}\/(?:qr-pass|freeze)$/.test(path) ||
      /^\/appointments\/[\da-f-]{36}\/(cancel|reschedule|review)$/.test(path) ||
      /^\/classes\/[\da-f-]{36}\/(?:book|cancel)$/.test(path) ||
      /^\/payments\/orders\/[\da-f-]{36}\/(?:simulate-capture|status|confirm)$/.test(path) ||
      /^\/marketplace\/businesses\/[a-zA-Z0-9_-]+(?:\/coupons\/validate|\/classes)?$/.test(
        path,
      ) ||
      /^\/marketplace\/providers\/[\da-f-]{36}\/slots$/.test(path) ||
      /^\/public\/queue\/[a-zA-Z0-9_-]+(?:\/leave|\/offers\/[\da-f-]{36}\/respond)?$/.test(
        path,
      ) ||
      /^\/public\/businesses\/[a-zA-Z0-9_-]+\/waiting-room\/[a-zA-Z0-9_-]+$/.test(
        path,
      ) ||
      /^\/support\/tickets\/[\da-f-]{36}(?:\/messages)?$/.test(path));
  const adminAllowed =
    staff &&
    (/^\/admin\/(overview|applications(?:\/[\da-f-]{36}\/(?:decision|request-details|documents\/[\da-f-]{36}\/review))?|documents\/[\da-f-]{36}|plans(?:\/[a-zA-Z0-9_-]+)?|businesses\/[\da-f-]{36}\/subscription|finance\/reconciliation|reviews(?:\/[\da-f-]{36}\/moderation)?|announcements|settings(?:\/[a-zA-Z0-9_-]+)?|audit-logs|support\/tickets(?:\/[\da-f-]{36})?)$/.test(
      path,
    ) ||
      /^\/support\/tickets\/[\da-f-]{36}(?:\/messages)?$/.test(path));
  const allowed =
    common ||
    customerAllowed ||
    (scope !== 'customer' &&
      (['/passkeys/begin', '/passkeys/finish'].includes(path) || adminAllowed));
  if (!allowed) return new Response(null, { status: 404 });
  const maxBodyBytes = path.endsWith('/verify') && path.startsWith('/business-applications/workspace/') ? 8500000 : ['/businesses/apply', '/business-applications/revise'].includes(path) ? 8500000 : 1450000;
  if (Number(req.headers.get('content-length') || 0) > maxBodyBytes)
    return new Response(null, { status: 413 });
  const body = hasBody ? await req.text() : undefined;
  if (body && Buffer.byteLength(body) > maxBodyBytes)
    return new Response(null, { status: 413 });
  let token = req.cookies.get(cookieName(scope))?.value;
  if (
    scope === 'business' &&
    path === '/passkeys/begin' &&
    (!token || (body && JSON.parse(body).activation))
  )
    token = req.cookies.get(cookieName('customer'))?.value;
  let r: Response;
  try {
    r = await upstream(path + search, scope, req.method, body, token);
  } catch (err) {
    const code = (err as { cause?: { code?: string } })?.cause?.code;
    if (
      (code === 'ECONNRESET' || code === 'ECONNREFUSED') &&
      (req.method === 'GET' || path === '/passkeys/begin')
    ) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        r = await upstream(path + search, scope, req.method, body, token);
      } catch {
        return NextResponse.json(
          { message: 'Backend API is restarting or unavailable. Please try again.' },
          { status: 503, headers: { 'cache-control': 'no-store' } },
        );
      }
    } else {
      return NextResponse.json(
        { message: 'Backend API is temporarily unavailable. Please try again.' },
        { status: 503, headers: { 'cache-control': 'no-store' } },
      );
    }
  }
  const contentType = r.headers.get('content-type') || '';
  if (
    staff &&
    req.method === 'GET' &&
    path.startsWith('/admin/documents/') &&
    r.ok &&
    !contentType.includes('application/json')
  ) {
    return new Response(r.body, {
      status: r.status,
      headers: {
        'content-type': contentType || 'application/octet-stream',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      },
    });
  }
  const data = await r
    .json()
    .catch(() => ({ message: 'Service unavailable.' }));
  if (
    staff && req.method === 'GET' && path.startsWith('/admin/documents/') &&
    r.ok && typeof data.pdf === 'string'
  ) {
    const pdf = new Uint8Array(Buffer.from(data.pdf, 'base64'));
    return new Response(pdf, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': 'inline',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
      },
    });
  }
  const { token: issued, ...safe } = data;
  const out = NextResponse.json(Array.isArray(data) ? data : safe, {
    status: r.status,
    headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
  if (r.ok && issued)
    out.cookies.set(cookieName(scope), issued, {
      httpOnly: true,
      secure:
        process.env.NODE_ENV === 'production' || origin.startsWith('https:'),
      sameSite: 'strict',
      path: '/',
      maxAge: scope === 'admin' ? 1800 : scope === 'business' ? 28800 : 604800,
    });
  if (path === '/auth/logout' && r.ok) out.cookies.delete(cookieName(scope));
  return out;
}
export { handle as GET, handle as POST, handle as PATCH, handle as PUT };

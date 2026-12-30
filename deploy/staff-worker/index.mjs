const encoder = new TextEncoder();

async function digest(value) {
  return crypto.subtle.digest('SHA-256', encoder.encode(value));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== env.STAFF_ORIGIN || !env.STAFF_PASSWORD || !env.ADMIN_EDGE_SECRET) {
      return new Response(null, { status: 404 });
    }

    const [actual, expected] = await Promise.all([
      digest(request.headers.get('authorization') || ''),
      digest(`Basic ${btoa(`staff:${env.STAFF_PASSWORD}`)}`),
    ]);
    if (!crypto.subtle.timingSafeEqual(actual, expected)) {
      return new Response('Staff sign-in required.', {
        status: 401,
        headers: {
          'WWW-Authenticate': 'Basic realm="Turno staff", charset="UTF-8"',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (url.pathname === '/') return Response.redirect(new URL('/admin', url), 302);
    const asset = url.pathname.startsWith('/_next/static/');
    const adminPage = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
    const adminApi = url.pathname.startsWith('/api/portal/admin/');
    if (!asset && !adminPage && !adminApi) return new Response(null, { status: 404 });

    const target = new URL(env.WEB_ORIGIN);
    target.pathname = url.pathname;
    target.search = url.search;
    const headers = new Headers(request.headers);
    for (const name of [...headers.keys()]) {
      if (name.startsWith('x-turno-') || name === 'authorization' || name === 'host' || name === 'forwarded' || name.startsWith('x-forwarded-')) {
        headers.delete(name);
      }
    }
    if (asset) {
      headers.delete('cookie');
    } else {
      headers.set('x-turno-private-edge', env.ADMIN_EDGE_SECRET);
      headers.set('x-turno-staff-host', url.host);
      headers.set('x-turno-client-ip', request.headers.get('cf-connecting-ip') || 'direct');
    }

    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
      cache: 'no-store',
    });
    const outgoing = new Response(response.body, response);
    outgoing.headers.set('Cache-Control', 'private, no-store');
    const location = outgoing.headers.get('Location');
    if (location) {
      const destination = new URL(location, target);
      if (destination.origin === target.origin) {
        outgoing.headers.set('Location', new URL(destination.pathname + destination.search + destination.hash, url).href);
      }
    }
    return outgoing;
  },
};

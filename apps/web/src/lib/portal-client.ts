export async function portal<T = Record<string, string>>(
  scope: string,
  path: string,
  body?: unknown,
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT',
): Promise<T> {
  const cleanPath = path.replace(/^\/+/, '');
  const resolvedMethod = method ?? (body === undefined ? 'GET' : 'POST');
  const r = await fetch('/api/portal/' + scope + '/' + cleanPath, {
    method: resolvedMethod,
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && scope === 'customer' && cleanPath.startsWith('me/')) {
    const error = new Error('Your session has ended. Sign in again.');
    error.name = 'SessionExpired';
    throw error;
  }
  if (!r.ok)
    throw new Error(
      data.message || 'Could not complete your request. Please try again.',
    );
  return data;
}
export function destination(fallback = '/account') {
  const next = new URLSearchParams(location.search).get('next');
  if (!next || !next.startsWith('/') || /[\\\u0000-\u001f]/.test(next))
    return fallback;
  const url = new URL(next, location.origin);
  return url.origin === location.origin && !url.pathname.startsWith('/admin')
    ? url.pathname + url.search + url.hash
    : fallback;
}

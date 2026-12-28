export const runtime = 'nodejs';

export async function POST(request: Request) {
  const signature = request.headers.get('x-razorpay-signature');
  if (!signature) return new Response('Webhook signature required.', { status: 401 });
  const body = await request.arrayBuffer();
  if (body.byteLength > 1024 * 1024) return new Response(null, { status: 413 });
  const headers = new Headers({
    'content-type': 'application/json',
    'x-razorpay-signature': signature,
  });
  const eventId = request.headers.get('x-razorpay-event-id');
  if (eventId) headers.set('x-razorpay-event-id', eventId);
  try {
    const api = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';
    const result = await fetch(api + '/webhooks/razorpay', {
      method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    return new Response(result.ok ? null : 'Webhook could not be processed.', { status: result.status });
  } catch {
    return new Response('Payment service unavailable.', { status: 503 });
  }
}

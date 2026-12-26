import { notFound } from 'next/navigation';
import {
  QueueTrackerView,
  type QueueTrackerData,
} from '@/components/customer/QueueTrackerView';

export const dynamic = 'force-dynamic';

export default async function QueueTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const apiBase = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';
  const res = await fetch(
    `${apiBase}/public/queue/${encodeURIComponent(token)}`,
    { cache: 'no-store' },
  );
  if (res.status === 404) notFound();
  if (!res.ok) {
    throw new Error('Could not load live queue tracker.');
  }
  const data = (await res.json()) as QueueTrackerData;
  return <QueueTrackerView token={token} initialData={data} />;
}

import { notFound } from 'next/navigation';
import {
  WaitingRoomBoard,
  type WaitingRoomBoardData,
} from '@/components/customer/WaitingRoomBoard';

export const dynamic = 'force-dynamic';

export default async function WaitingRoomPage({
  params,
}: {
  params: Promise<{ slug: string; branchSlug: string }>;
}) {
  const { slug, branchSlug } = await params;
  const apiBase = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';
  const res = await fetch(
    `${apiBase}/public/businesses/${encodeURIComponent(slug)}/waiting-room/${encodeURIComponent(branchSlug)}`,
    { cache: 'no-store' },
  );
  if (res.status === 404) notFound();
  if (!res.ok) {
    throw new Error('Could not load waiting room display.');
  }
  const board = (await res.json()) as WaitingRoomBoardData;
  return (
    <WaitingRoomBoard
      businessSlug={slug}
      branchSlug={branchSlug}
      initialBoard={board}
    />
  );
}

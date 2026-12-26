'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { portal } from '@/lib/portal-client';

export interface WaitingRoomSessionItem {
  queueSessionId: string;
  departmentName: string | null;
  providerName: string | null;
  status: 'open' | 'paused' | 'closed';
  delayMinutes: number;
  nowServingTokenLabel: string | null;
  upcomingTokens: string[];
}

export interface WaitingRoomBoardData {
  businessName: string;
  branchName: string;
  sessions: WaitingRoomSessionItem[];
}

export function WaitingRoomBoard({
  businessSlug,
  branchSlug,
  initialBoard,
}: {
  businessSlug: string;
  branchSlug: string;
  initialBoard: WaitingRoomBoardData;
}) {
  const [board, setBoard] = useState<WaitingRoomBoardData>(initialBoard);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await portal<WaitingRoomBoardData>(
        'customer',
        `public/businesses/${encodeURIComponent(businessSlug)}/waiting-room/${encodeURIComponent(branchSlug)}`,
      );
      setBoard(next);
    } finally {
      setRefreshing(false);
    }
  }, [businessSlug, branchSlug]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void reload();
    }, 10000);
    return () => window.clearInterval(id);
  }, [reload]);

  return (
    <div className="tn tn-WaitingRoomBoard min-h-dvh bg-[#392331] text-white">
      <header className="border-b border-white/15 px-6 py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href={`/book/${businessSlug}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/20 px-4 text-xs font-semibold hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Storefront
            </Link>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">
                Live waiting room
              </p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {board.businessName} · {board.branchName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/queue"
              className="inline-flex min-h-11 items-center rounded-full border border-white/25 px-4 text-xs font-semibold hover:bg-white/10"
            >
              Track my pass
            </Link>
            <button
              type="button"
              onClick={reload}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-[#392331] hover:bg-white/90"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10">
        {board.sessions.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-white/5 p-12 text-center">
            <p className="text-2xl font-semibold">
              No active queue sessions today
            </p>
            <p className="mt-2 text-sm text-white/70">
              Live tokens appear here as soon as the reception desk opens a
              queue.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {board.sessions.map((sess) => (
              <section
                key={sess.queueSessionId}
                className="flex flex-col justify-between rounded-2xl border border-white/15 bg-[#161618] p-7"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold">
                      {[sess.departmentName, sess.providerName]
                        .filter(Boolean)
                        .join(' · ') || 'General Desk'}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
                        sess.status === 'open'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          sess.status === 'open'
                            ? 'bg-emerald-400'
                            : 'bg-amber-400'
                        }`}
                      />
                      {sess.status}
                    </span>
                  </div>

                  {sess.delayMinutes > 0 && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-300">
                      <AlertTriangle
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Running ~{sess.delayMinutes} min behind
                    </p>
                  )}

                  <div className="mt-6 rounded-2xl bg-white p-6 text-[#392331]">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#73626A]">
                      Now serving
                    </p>
                    <p className="mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums">
                      {sess.nowServingTokenLabel || '—'}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/60">
                    Up next
                  </p>
                  {sess.upcomingTokens.length === 0 ? (
                    <p className="mt-2 text-sm text-white/65">
                      No tokens waiting.
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {sess.upcomingTokens.map((tok) => (
                        <span
                          key={tok}
                          className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 font-mono text-base font-semibold tabular-nums"
                        >
                          {tok}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

'use client';
import { useCallback, useRef, useState } from 'react';
import type { PublicQueueTrackerDto } from '@turno/shared';
import { portal } from '@/lib/portal-client';
import { formatIstDateTime } from './types';
import { Pass, useLive, liveEntry } from './Live';
import { RefreshCw } from 'lucide-react';
export type QueueTrackerData = PublicQueueTrackerDto & {
  queueSessionId: string;
};
export function QueueTrackerView({
  token,
  initialData,
}: {
  token: string;
  initialData: QueueTrackerData;
}) {
  const [data, setData] = useState<QueueTrackerData>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [syncError, setSyncError] = useState(false);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    setRefreshing(true);
    try {
      const next = await portal<QueueTrackerData>(
        'customer',
        `public/queue/${encodeURIComponent(token)}`,
      );
      if (id === seq.current) {
        setData(next);
        setSyncError(false);
      }
    } catch (err) {
      if (id === seq.current) setSyncError(true);
    } finally {
      if (id === seq.current) setRefreshing(false);
    }
  }, [token]);

  const [confirm, ask] = useState(false);
  const q = {
    id: data.queueSessionId,
    queue_session_id: data.queueSessionId,
    token_label: data.tokenLabel,
    status: data.status,
    session_status: data.sessionStatus,
    delay_minutes: data.delayMinutes,
    now_serving: data.nowServingTokenLabel,
    priority: data.priority,
    joined_at: data.joinedAt,
    business_name: data.businessName,
    business_slug: data.businessSlug,
    branch_name: data.branchName,
    provider_name: [data.departmentName, data.providerName]
      .filter(Boolean)
      .join(' · '),
    patients_ahead: data.patientsAhead,
    est_wait_minutes: data.estWaitMinutes,
  };
  useLive([q.queue_session_id], reload, liveEntry(q));
  async function respondOffer(offerId: string, accept: boolean) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await portal(
        'customer',
        `public/queue/${encodeURIComponent(token)}/offers/${offerId}/respond`,
        { accept },
        'POST',
      );
      setNotice(
        accept
          ? 'Earlier slot confirmed!'
          : 'Offer declined — staying in queue.',
      );
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function leaveQueue() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await portal(
        'customer',
        `public/queue/${encodeURIComponent(token)}/leave`,
        {},
        'POST',
      );
      setNotice('You left the queue.');
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const offer = data.activeOffer;
  return (
    <div className="lv-page">
      <div className="lv">
        <div className="lv-title">
          <a className="lv-brand" href="/">
            turno
          </a>
          <a href="/queue">Find another pass</a>
          <button disabled={busy || refreshing} onClick={reload}>
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>
        {syncError && (
          <p role="alert">
            Updates interrupted. This pass may be out of date.{' '}
            <a href="/queue">Recover pass</a>
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <Pass q={q} />
        {offer && liveEntry(q) && (
          <section className="lv-offer">
            <h2>Earlier visit available</h2>
            <p>
              {formatIstDateTime(offer.slotStartsAt)} IST · Reply by{' '}
              {formatIstDateTime(offer.expiresAt)} IST
            </p>
            <button
              disabled={busy}
              onClick={() => respondOffer(offer.id, true)}
            >
              Accept earlier time
            </button>
            <button
              disabled={busy}
              onClick={() => respondOffer(offer.id, false)}
            >
              Decline
            </button>
          </section>
        )}
        {liveEntry(q) &&
          ['waiting', 'called'].includes(q.status) &&
          (confirm ? (
            <section className="lv-offer">
              <h2>Leave this queue?</h2>
              <p>You’ll lose your position.</p>
              <button disabled={busy} onClick={leaveQueue}>
                Confirm leaving
              </button>
              <button disabled={busy} onClick={() => ask(false)}>
                Keep my place
              </button>
            </section>
          ) : (
            <button disabled={busy} onClick={() => ask(true)}>
              Leave queue
            </button>
          ))}
      </div>
    </div>
  );
}

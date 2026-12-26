'use client';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { portal } from '@/lib/portal-client';

export function MembershipPass({
  member,
  load,
}: {
  member: string;
  load?: () => Promise<string>;
}) {
  const [code, show] = useState('');
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const [until, setUntil] = useState(0);
  const [left, count] = useState(0);
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      count(remaining);
      if (!remaining) show('');
    }, 1000);
    const hide = () => {
      if (document.hidden) show('');
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [until, code]);
  async function issue() {
    lock(true);
    fail('');
    const started = Date.now();
    try {
      const value = load
        ? await load()
        : (
            await portal<{ qrPayload: string }>(
              'customer',
              'memberships/' + member + '/qr-pass',
            )
          ).qrPayload;
      if (!document.hidden) show(value);
      setUntil(started + 115000);
      count(115);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="mt-3 space-y-2 text-sm">
      <button
        type="button"
        disabled={busy}
        className="min-h-11 rounded-xl bg-[#005e96] px-4 text-white"
        onClick={issue}
      >
        {busy ? 'Loading…' : code ? 'Refresh pass' : 'Show check-in QR'}
      </button>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {code && (
        <div className="w-fit max-w-full rounded-xl border bg-white p-3 text-center">
          <QRCodeSVG
            value={code}
            marginSize={4}
            size={280}
            className="mx-auto h-auto max-w-full"
          />
          <p>Single use · {left}s remaining</p>
          <button
            className="min-h-11 underline"
            type="button"
            onClick={() => show('')}
          >
            Hide pass
          </button>
        </div>
      )}
    </div>
  );
}

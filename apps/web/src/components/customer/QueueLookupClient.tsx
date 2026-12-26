'use client';
import './Live.css';

import { useState } from 'react';

import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Search } from 'lucide-react';
import { portal } from '@/lib/portal-client';

export function QueueLookupClient() {
  const router = useRouter();
  const [rawToken, setRawToken] = useState('');

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function openTracker(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = rawToken.trim();
    if (!cleaned) return;
    const match = cleaned.match(
      /^(?:https?:\/\/[^/]+)?\/(?:queue|q)\/([a-zA-Z0-9_-]+)(?:[?#].*)?$/,
    );
    const token = match?.[1] || cleaned;
    if (!/^[a-zA-Z0-9_-]+$/.test(token)) {
      setError('Enter the private link or pass code from reception.');
      return;
    }
    router.push('/queue/' + encodeURIComponent(token));
  }

  async function requestRecoveryOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await portal<{ devOtp?: string }>(
        'customer',
        'public/queue/recover/request-otp',
        { phone: phone.trim() },
        'POST',
      );
      setOtpSent(true);
      setNotice(
        res.devOtp
          ? `Development OTP: ${res.devOtp}`
          : 'Enter the verification code sent to your phone.',
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyRecoveryOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await portal<{ qrToken: string }>(
        'customer',
        'public/queue/recover/verify',
        { phone: phone.trim(), code: code.trim() },
        'POST',
      );
      router.push(`/queue/${encodeURIComponent(res.qrToken)}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lv-page">
      <main className="lv">
        <div className="lv-title">
          <a className="lv-brand" href="/">
            turno
          </a>
          <a href="/account#queues">My queues</a>
        </div>
        <div className="lv-intro">
          <h1>Track your turn</h1>
          <p>
            Paste your private queue link or recover it with the phone number
            you used at reception.
          </p>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={openTracker}
            className="space-y-4 rounded-2xl border border-[#dbe8f1] bg-white p-6 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-[#09283b]" aria-hidden="true" />
              <h2 className="text-base font-semibold">Open queue pass</h2>
            </div>
            <label className="block text-xs font-semibold text-[#254761]">
              Queue link or private code
              <input
                required
                value={rawToken}
                onChange={(e) => setRawToken(e.target.value)}
                placeholder="Paste link or code"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-[#b4cddc] px-3 font-mono text-sm"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#09283b] px-5 text-sm font-semibold text-white hover:bg-[#004775]"
            >
              <span>Track live queue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <form
            onSubmit={otpSent ? verifyRecoveryOtp : requestRecoveryOtp}
            className="space-y-4 rounded-2xl border border-[#dbe8f1] bg-white p-6 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#005e96]" aria-hidden="true" />
              <h2 className="text-base font-semibold">Lost your queue link?</h2>
            </div>
            <label className="block text-xs font-semibold text-[#254761]">
              Phone number used at check-in
              <input
                required
                type="tel"
                readOnly={otpSent}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-[#b4cddc] px-3 text-sm"
              />
            </label>
            {otpSent && (
              <label className="block text-xs font-semibold text-[#254761]">
                Verification code
                <input
                  required
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="6-digit OTP"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[#b4cddc] px-3 font-mono text-sm"
                />
              </label>
            )}
            {notice && (
              <p role="status" className="text-xs font-medium text-emerald-700">
                {notice}
              </p>
            )}
            {otpSent && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOtpSent(false);
                  setCode('');
                  setNotice('');
                  setError('');
                }}
              >
                Change phone number
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full rounded-full bg-[#005e96] px-5 text-sm font-semibold text-white hover:bg-[#004775] disabled:opacity-50"
            >
              {busy
                ? 'Checking…'
                : otpSent
                  ? 'Verify & open pass'
                  : 'Send recovery code'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

'use client';
import { useEffect, useState, type FormEvent } from 'react';
import {
  startRegistration,
  startAuthentication,
} from '@simplewebauthn/browser';
import { portal } from '@/lib/portal-client';
import { button, field } from './PortalLayout';
type Options =
  | Parameters<typeof startRegistration>[0]['optionsJSON']
  | Parameters<typeof startAuthentication>[0]['optionsJSON'];
export function PasskeyForm({
  scope,
  slug = '',
  activate = false,
  backup = false,
}: {
  scope: 'admin' | 'business';
  slug?: string;
  activate?: boolean;
  backup?: boolean;
}) {
  const [enroll, setEnroll] = useState(activate || backup),
    [email, setEmail] = useState(''),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [showBootstrap, setShowBootstrap] = useState(false);
  const business = scope === 'business';
  const [workspace, setWorkspace] = useState(false);
  const [idValue, setIdValue] = useState(slug);
  const [staffInvite, setStaffInvite] = useState(false);
  useEffect(() => {
    setStaffInvite(location.hash.startsWith('#staff='));
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (business && !workspace) {
      setWorkspace(true);
      return;
    }
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      if (scope === 'business' && enroll && !backup) {
        if (!sent) {
          await portal('customer', 'auth/otp/send', {
            email,
            createUser: true,
          });
          setSent(true);
          setNotice('Check your email for a verification code.');
          return;
        }
        await portal('customer', 'auth/otp/verify', {
          email,
          code: form.get('code'),
        });
      }
      if (
        scope === 'business' &&
        enroll &&
        !backup &&
        location.hash.startsWith('#staff=')
      ) {
        await portal('customer', 'auth/invitations/accept', {
          token: location.hash.slice(7),
        });
        history.replaceState(null, '', location.pathname + location.search);
      }
      const { id, options } = await portal<{ id: string; options: Options }>(
        scope,
        'passkeys/begin',
        {
          email,
          slug: form.get('slug'),
          bootstrap: form.get('bootstrap'),
          activation: location.hash.slice(1) || undefined,
          enroll,
        },
      );
      const response = enroll
        ? await startRegistration({
            optionsJSON: options as Parameters<
              typeof startRegistration
            >[0]['optionsJSON'],
          })
        : await startAuthentication({
            optionsJSON: options as Parameters<
              typeof startAuthentication
            >[0]['optionsJSON'],
          });
      await portal(scope, 'passkeys/finish', { id, response });
      history.replaceState(null, '', location.pathname);
      location.replace(
        scope === 'admin' ? '/admin/dashboard' : activate && !staffInvite ? '/business/workspace/setup' : '/business/workspace',
      );
    } catch (e) {
      const err = e as Error;
      if (
        err.name === 'NotAllowedError' ||
        err.message?.includes('timed out or was not allowed')
      ) {
        setError(
          'Passkey prompt was cancelled, timed out, or blocked by your browser/device. Make sure a device screen lock/Windows Hello PIN or Chrome passkey profile is enabled, accept the browser prompt when it appears, and try again.',
        );
      } else {
        setError(err.message);
      }
      if (business && enroll) {
        setSent(false);
        setNotice('');
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      {business && (
        <div
          key={sent ? 'code' : workspace ? 'workspace' : 'email'}
          aria-live="polite"
        >
          <h1>
            {sent
              ? 'Check your inbox'
              : workspace
                ? 'Your workspace ID'
                : enroll
                  ? 'Activate your workspace'
                  : 'Business sign in'}
          </h1>
          {!sent && (
            <p>
              {workspace
                ? 'Enter the ID from your invitation for ' + email + '.'
                : enroll
                  ? 'Enter the work email that received your invitation.'
                  : 'Use your work email to access your team’s workspace.'}
            </p>
          )}
        </div>
      )}
      <label className="block" hidden={business && workspace}>
        {scope === 'admin' ? 'Staff email' : 'Work email'}
        <input
          type="email"
          className={field}
          value={email}
          readOnly={sent}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
        />
      </label>
      {business && workspace && (
        <label className="block" hidden={sent}>
          Workspace ID
          <input
            className={field}
            name="slug"
            value={idValue}
            onChange={(e) => setIdValue(e.target.value)}
            readOnly={sent}
            autoFocus
            required
            maxLength={63}
          />
        </label>
      )}
      {scope === 'admin' && enroll && !backup && (
        <label className="block">
          <span>First-time setup secret</span>
          <div className="relative mt-1.5">
            <input
              type={showBootstrap ? 'text' : 'password'}
              name="bootstrap"
              required
              placeholder="Paste ADMIN_BOOTSTRAP_SECRET from .env"
              className={field + ' mt-0 pr-20 font-mono text-sm'}
              autoComplete="one-time-code"
            />
            <button
              type="button"
              onClick={() => setShowBootstrap((v) => !v)}
              className="absolute right-2 top-1/2 min-h-9 -translate-y-1/2 rounded-lg px-2.5 text-xs font-medium text-[#4B5563] hover:bg-[#F7F7F8]"
            >
              {showBootstrap ? 'Hide' : 'Show'}
            </button>
          </div>
          <span className="mt-1 block text-xs text-[#6B7280]">
            Use the 48-character{' '}
            <code className="font-mono">ADMIN_BOOTSTRAP_SECRET</code> from{' '}
            <code className="font-mono">.env</code> (not your account password).
          </span>
        </label>
      )}
      {sent && (
        <label className="block">
          Email verification code
          <input
            className={field}
            name="code"
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
            required
          />
        </label>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={button}>
        {busy
          ? 'Please wait…'
          : business && !workspace
            ? 'Continue'
            : enroll
              ? scope === 'business' && !sent && !backup
                ? 'Verify email'
                : 'Register passkey'
              : 'Sign in with passkey'}
      </button>
      {business && workspace && (
        <button
          disabled={busy}
          type="button"
          onClick={() => {
            if (sent) setSent(false);
            else setWorkspace(false);
            setError('');
            setNotice('');
          }}
        >
          Back
        </button>
      )}
      {business && (staffInvite || !workspace) && (
        <div className="ta-links">
          <a
            href={
              (activate ? '/business/login' : '/business/activate') +
              (slug ? '?slug=' + encodeURIComponent(slug) : '')
            }
          >
            {activate ? 'Sign in with a passkey' : 'Activate your workspace'}
          </a>
          <a href="/business/apply">List your business</a>
        </div>
      )}
      {!business && !activate && !backup && (
        <button
          type="button"
          className="block min-h-11 underline"
          onClick={() => {
            setEnroll(!enroll);
            setError('');
            setSent(false);
          }}
        >
          {enroll
            ? 'Use an existing passkey'
            : scope === 'admin'
              ? 'Set up first admin passkey'
              : 'Activate staff credentials'}
        </button>
      )}
    </form>
  );
}

'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, ArrowRight, ArrowLeft } from 'lucide-react';
import { clearLegacySession } from '@/lib/auth-session';
import { destination, portal } from '@/lib/portal-client';

export type Mode = 'login' | 'signup' | 'recover' | 'verify';
import { AuthShell } from './AuthShell';
export function CustomerForm({
  mode,
  business,
  status,
}: {
  mode: Mode;
  business: boolean;
  status: boolean;
}) {
  const [busy, lock] = useState(false);
  useEffect(() => {
    clearLegacySession();
  }, []);
  function change(next: Mode) {
    location.assign('/' + next + location.search);
  }
  const [otp, toggle] = useState(mode !== 'login'),
    [sent, setSent] = useState(false),
    [contact, setContact] = useState(''),
    [error, fail] = useState(''),
    [notice, notify] = useState(''),
    [visible, show] = useState(false),
    [seconds, count] = useState(0);
  const login = mode === 'login',
    signup = mode === 'signup',
    owner = mode === 'verify';
  const focus = useRef<HTMLInputElement>(null);
  useEffect(() => {
    focus.current?.focus({ preventScroll: true });
  }, [sent]);
  useEffect(() => {
    if (seconds) {
      const id = setTimeout(() => count(seconds - 1), 1000);
      return () => clearTimeout(id);
    }
  }, [seconds]);
  const target = contact.includes('@')
    ? { email: contact.trim() }
    : { phone: contact.trim() };
  async function send() {
    if (busy) return;
    lock(true);
    fail('');
    try {
      const r = await portal('customer', 'auth/otp/send', {
        ...target,
        createUser: signup || (owner && !status),
      });
      notify(
        r.devOtp ? 'Development code: ' + r.devOtp : 'Code sent to ' + contact,
      );
      count(60);
      setSent(true);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (otp && !sent) return send();
    const form = new FormData(e.currentTarget);
    lock(true);
    fail('');
    try {
      if (otp)
        await portal('customer', 'auth/otp/verify', {
          ...target,
          code: form.get('code'),
          fullName: form.get('fullName') || undefined,
          password: form.get('password') || undefined,
        });
      else
        await portal('customer', 'auth/login', {
          identifier: contact.trim(),
          password: form.get('password'),
        });
      location.assign(destination(owner ? '/business/apply' : '/account'));
    } catch (e) {
      fail((e as Error).message);
      lock(false);
    }
  }
  function reset(useCode: boolean) {
    toggle(useCode);
    setSent(false);
    fail('');
    notify('');
    show(false);
  }
  return (
    <AuthShell business={business}>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="ta-step" key={String(sent) + otp}>
            <h1>
              {sent
                ? 'Check your code'
                : login
                  ? 'Welcome back'
                  : signup
                    ? 'Create your account'
                    : owner
                      ? status
                        ? 'Check your application'
                        : 'Verify your work email'
                      : 'Reset your password'}
            </h1>
            <p role="status">
              {notice ||
                (login
                  ? 'Sign in to manage your bookings and passes.'
                  : signup
                    ? 'Book services and follow your place in line.'
                    : owner
                      ? status
                        ? 'Use the email you applied with to receive a sign-in code.'
                        : 'We’ll send a code to start your business application.'
                      : 'We’ll send a code to confirm it’s you.')}
            </p>
            {!sent ? (
              <label>
                {owner ? 'Work email' : 'Email or phone with country code'}
                <input
                  ref={focus}
                  required
                  type={owner ? 'email' : 'text'}
                  value={contact}
                  autoComplete="username"
                  maxLength={254}
                  onChange={(e) => setContact(e.target.value)}
                />
              </label>
            ) : (
              <>
                <label>
                  Verification code
                  <input
                    ref={focus}
                    name="code"
                    required
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6,10}"
                    maxLength={10}
                    className="ta-code"
                  />
                </label>
                <div className="ta-line">
                  <button type="button" onClick={() => reset(true)}>
                    Change contact
                  </button>
                  <button type="button" disabled={seconds > 0} onClick={send}>
                    {seconds ? 'Resend in ' + seconds + 's' : 'Resend code'}
                  </button>
                </div>
                {signup && (
                  <label>
                    Full name
                    <input
                      name="fullName"
                      required
                      maxLength={120}
                      autoComplete="name"
                    />
                  </label>
                )}
              </>
            )}
            {(!otp || (sent && !login && !owner)) && (
              <label>
                {login
                  ? 'Password'
                  : signup
                    ? 'Password (optional, 12+ characters)'
                    : 'New password (12+ characters)'}
                <span className="ta-password">
                  <input
                    name="password"
                    type={visible ? 'text' : 'password'}
                    required={!signup}
                    minLength={login ? 1 : 12}
                    maxLength={128}
                    autoComplete={login ? 'current-password' : 'new-password'}
                  />
                  <button
                    type="button"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    onClick={() => show(!visible)}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="ta-primary" disabled={busy}>
              {busy
                ? 'Please wait…'
                : otp && !sent
                  ? 'Send verification code'
                  : login
                    ? 'Sign in'
                    : signup
                      ? 'Create account'
                      : owner
                        ? 'Verify email'
                        : 'Save password'}
              <ArrowRight size={18} />
            </button>
          </div>
          {login && (
            <div className="ta-line">
              <button type="button" onClick={() => reset(!otp)}>
                {otp ? 'Use password' : 'Use a code'}
              </button>
              <button type="button" onClick={() => change('recover')}>
                Forgot password?
              </button>
            </div>
          )}
          {!owner && (
            <div className="ta-switch">
              {login ? 'New to Turno? ' : signup ? 'Already registered? ' : ''}
              <button
                type="button"
                onClick={() => change(login ? 'signup' : 'login')}
              >
                {login ? (
                  'Sign up'
                ) : signup ? (
                  'Sign in'
                ) : (
                  <>
                    <ArrowLeft size={15} /> Back to sign in
                  </>
                )}
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </AuthShell>
  );
}

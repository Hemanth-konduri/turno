'use client';
import { useState } from 'react';
import { portal } from '@/lib/portal-client';
import styles from './business-onboarding.module.css';

export function OwnerActivation({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div>
    <button type="button" disabled={busy} className={styles.primary} onClick={async () => {
      setBusy(true);
      setError('');
      try {
        const { path } = await portal<{ path: string }>('customer', 'business-applications/activate', { id });
        location.assign(path);
      } catch (err) {
        setError((err as Error).message);
        setBusy(false);
      }
    }}>{busy ? 'Preparing activation…' : 'Set up owner passkey'}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}

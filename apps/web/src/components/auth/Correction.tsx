'use client';
import { useState } from 'react';
import { portal } from '@/lib/portal-client';
import styles from './business-onboarding.module.css';

export function Correction({ id, documentTypes, requiredTypes }: { id: string; documentTypes: string[]; requiredTypes: string[] }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="mt-4 space-y-3" onSubmit={async (event) => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setError('');
      const form = new FormData(event.currentTarget);
      try {
        const documents: Record<string, string> = {};
        for (const type of documentTypes) {
          const file = form.get(type);
          if (!(file instanceof File) || !file.size) continue;
          if (file.size > 1048576) throw new Error('Each PDF must be 1 MB or smaller.');
          documents[type] = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.onerror = () => reject(new Error('Could not read ' + file.name));
            reader.readAsDataURL(file);
          });
        }
        await portal('customer', 'business-applications/revise', { id, note: form.get('note'), documents });
        location.reload();
      } catch (err) {
        setError((err as Error).message);
        setBusy(false);
      }
    }}>
      <label className="block">Response to reviewer
        <textarea name="note" required maxLength={1500} />
      </label>
      {documentTypes.map((type) => (
        <label className={styles.upload} key={type}>
          {type.replaceAll('_', ' ')} · {requiredTypes.includes(type) ? 'Required' : 'Optional'}
          <input type="file" name={type} accept=".pdf,application/pdf" required={requiredTypes.includes(type)} />
        </label>
      ))}
      <button className={styles.primary} disabled={busy}>{busy ? 'Submitting…' : 'Resubmit for review'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

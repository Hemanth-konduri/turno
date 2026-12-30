'use client';
import { useState } from 'react';
import { portal } from '@/lib/portal-client';
import styles from '@/components/auth/business-onboarding.module.css';

export function VerificationUpload({ id, name, instructions, requirements }: {
  id: string; name: string; instructions: string; requirements: { type: string; label: string }[];
}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  return <form className={styles.application} onSubmit={async (event) => {
    event.preventDefault();
    if (busy || !requirements.length) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const documents = Object.fromEntries(await Promise.all(requirements.map(async ({type,label}) => {
        const file = fields.get(type);
        if (!(file instanceof File) || !file.size || file.size > 1048576) throw new Error('Attach a PDF up to 1 MB for ' + label + '.');
        const pdf = await new Promise<string>((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = () => reject(new Error('Could not read ' + file.name));
          reader.readAsDataURL(file);
        });
        return [type,pdf];
      })));
      await portal('customer','business-applications/workspace/' + id + '/verify',{ legalName:fields.get('legalName'),documents });
      location.assign('/business/status');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }}>
    <h1>Verify {name}</h1>
    <p>{instructions}</p>
    <p>Attach one PDF per item, up to 1 MB each.</p>
    <label className={styles.inputLabel}>Registered business name<input name="legalName" maxLength={150} required /></label>
    {requirements.map(({type,label}) => <label className={styles.upload} key={type}>{label}
      <input name={type} type="file" accept=".pdf,application/pdf" required />
    </label>)}
    {!requirements.length && <p role="alert">Document requirements could not be loaded. Refresh this page to try again.</p>}
    {error && <p role="alert">{error}</p>}
    <div className={styles.formActions}><button className={styles.primary} disabled={busy || !requirements.length}>
      {busy ? 'Submitting…' : 'Submit for verification'}
    </button></div>
  </form>;
}

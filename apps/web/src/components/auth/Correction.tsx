'use client';
import { useState } from 'react';
import { portal } from '@/lib/portal-client';
import styles from './business-onboarding.module.css';
export function Correction({ id, documentTypes }: { id: string; documentTypes: string[] }) {
  const [error, setError] = useState('');
  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        try {
          const f = form.get('pdf') as File;
          if (!f.size || f.size > 1048576)
            throw new Error('Choose a PDF up to 1 MB.');
          const pdf = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(',')[1]);
            r.onerror = reject;
            r.readAsDataURL(f);
          });
          await portal('customer', 'business-applications/revise', {
            id,
            note: form.get('note'),
            docType: form.get('docType'),
            pdf,
          });
          location.reload();
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      <label className="block">
        Response to reviewer
        <textarea name="note"  required maxLength={1500} />
      </label>
      <label className="block">
        Document to replace
        <select name="docType"  required>
          {documentTypes.map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      <label className="block">
        Replacement PDF
        <input
          type="file"
          accept="application/pdf"
          required
          name="pdf"
          
        />
      </label>
      <button className={styles.primary}>Resubmit for review</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

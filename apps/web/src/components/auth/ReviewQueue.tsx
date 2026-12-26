'use client';
import { useState } from 'react';
import { portal } from '@/lib/portal-client';
import { button, field } from './PortalLayout';
type Row = {
  id: string;
  slug: string;
  name: string;
  legalName: string;
  categoryCode: string;
  description: string;
  status: string;
  ownerName: string;
  contactEmail: string;
  contactPhone: string;
  branch?: {
    address_line1: string;
    city: string;
    state: string;
    postal_code: string;
  };
  documents: { id: string; docType: string; notes?: string }[];
};
export function ReviewQueue({ rows }: { rows: Row[] }) {
  const [filter, setFilter] = useState('pending_review'),
    [error, setError] = useState(''),
    [result, setResult] = useState<Record<string, string> | null>(null),
    [busy, setBusy] = useState(false);
  async function download(id: string) {
    try {
      const doc = await portal('admin', 'admin/documents/' + id);
      if (!doc.pdf && !doc.signedUrl)
        throw new Error('This document is unavailable.');
      if (doc.signedUrl) {
        window.open(doc.signedUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      const url = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(doc.pdf), (c) => c.charCodeAt(0))], {
          type: 'application/pdf',
        }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'business-registration.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="space-y-5">
      <label className="block">
        Application status
        <select
          className={field}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {['pending_review', 'approved', 'rejected', 'suspended'].map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {result && (
        <section className="rounded-xl bg-[#edf4eb] p-4" role="status">
          <h2 className="font-semibold">Decision saved — {result.status}</h2>
          {result.delivery === 'sent' && (
            <p>The owner invitation was emailed to {result.email}.</p>
          )}
          {result.activationUrl && (
            <>
              <p className="mt-2">
                Send this single-use activation link to {result.email}. It
                expires in 24 hours.
              </p>
              <input
                aria-label="Owner activation link"
                readOnly
                className={field}
                value={result.activationUrl}
                onFocus={(e) => e.target.select()}
              />
            </>
          )}
          {result.website && (
            <p className="mt-2 break-all">
              Customer website — {result.website}
              <br />
              Staff sign-in — {result.staffUrl}
            </p>
          )}
          <button className="mt-3 underline" onClick={() => location.reload()}>
            Refresh applications
          </button>
        </section>
      )}
      {!rows.some((r) => r.status === filter) && (
        <p>No applications with this status.</p>
      )}
      {rows
        .filter((r) => r.status === filter)
        .map((r) => (
          <details className="rounded-xl border p-4" key={r.id}>
            <summary className="cursor-pointer font-semibold">
              {r.name} · {r.categoryCode}
            </summary>
            <div className="my-4 space-y-2">
              <p>
                {r.legalName}
                <br />
                {r.description}
              </p>
              <p>
                {r.ownerName}
                <br />
                {r.contactEmail} · {r.contactPhone}
              </p>
              <p>
                {r.branch &&
                  [
                    r.branch.address_line1,
                    r.branch.city,
                    r.branch.state,
                    r.branch.postal_code,
                  ]
                    .filter(Boolean)
                    .join(', ')}
              </p>
              {r.documents.map((d) => (
                <div key={d.id}>
                  <button
                    className="min-h-11 underline"
                    onClick={() => download(d.id)}
                  >
                    Download {d.docType}
                  </button>
                  {d.notes && <p>{d.notes}</p>}
                </div>
              ))}
            </div>
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                setError('');
                const form = new FormData(e.currentTarget);
                try {
                  const decision = (
                    e.nativeEvent as SubmitEvent
                  ).submitter?.getAttribute('value');
                  if (
                    decision !== 'approved' &&
                    !String(form.get('reason')).trim()
                  )
                    throw new Error('Enter a reason for the applicant.');
                  const data = await portal(
                    'admin',
                    'admin/applications/' + r.id + '/decision',
                    {
                      decision,
                      reason: form.get('reason'),
                      subdomain: form.get('subdomain'),
                    },
                  );
                  setResult({ ...data, email: r.contactEmail });
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="block">
                Official subdomain
                <input
                  className={field}
                  name="subdomain"
                  defaultValue={r.slug}
                />
              </label>
              <label className="block">
                Review note
                <textarea name="reason" className={field} />
              </label>
              <div className="flex flex-wrap gap-3">
                <button disabled={busy} className={button} value="approved">
                  {r.status === 'approved'
                    ? 'Issue activation link'
                    : 'Approve application'}
                </button>
                <button
                  disabled={busy}
                  value={r.status === 'approved' ? 'suspended' : 'rejected'}
                  className="min-h-11 px-2 underline"
                >
                  {r.status === 'approved'
                    ? 'Suspend access'
                    : 'Request corrections'}
                </button>
              </div>
            </form>
          </details>
        ))}
    </div>
  );
}

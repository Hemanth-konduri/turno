import Link from 'next/link';
import { redirect } from 'next/navigation';
import { session, upstream } from '@/lib/portal-server';
import { BusinessOnboarding } from '@/components/auth/BusinessOnboarding';
import styles from '@/components/auth/business-onboarding.module.css';
import { OwnerActivation } from '@/components/auth/OwnerActivation';
import { Correction } from '@/components/auth/Correction';
const updateLabels: Record<string, string> = {
  'application.submitted': 'Application submitted',
  'application.resubmitted': 'Corrections submitted',
  'application.changes_required': 'Changes requested',
  'application.approved': 'Application approved',
  'application.activated': 'Owner passkey activated',
  'application.suspended': 'Application suspended',
};

export default async function Page() {
  if (!(await session('customer'))) redirect('/business/verify?next=/business/status');
  const r = await upstream('/business-applications/mine', 'customer');
  if (!r.ok) throw new Error('Unable to load applications.');
  const rows: {
    id: string;
    name: string;
    slug: string;
    status: string;
    status_reason: string;
    host: string;
    private_setup?: boolean;
    details_requested?: boolean;
    owner_status: string | null;
    created_at: string;
    updates: { id: string; event_type: string; created_at: string }[];
    document_types: string[];
    rejected_documents: { doc_type: string; rejection_reason: string }[];
  }[] = await r.json();
  return (
    <BusinessOnboarding illustrated>
      <p className={styles.kicker}>Business onboarding</p>
      <h1>Your applications</h1>
      {!rows.length && <p className={styles.description}>You have no applications yet.</p>}
      {rows.map((business) => (
        <article key={business.id} className={styles.panel}>
          <h2>{business.name}</h2>
          {business.status === 'pending_review' ? (
            <>
              <p className={styles.kicker}>Verification in progress</p>
              <p className={styles.description}>Turno has received your application and is reviewing your business details and documents. You can close this page and return here to see the decision or any requested changes.</p>
              <a href="/business/status" className={styles.secondary}>Check status</a>
            </>
          ) : business.status === 'approved' ? (
            <>
              <p className={styles.kicker}>Approved</p>
              {business.owner_status === 'invited' ? (
                <>
                  <p className={styles.description}>Verify your owner email and register a passkey to open your workspace. You can start here using the account you applied with.</p>
                  <OwnerActivation id={business.id} />
                </>
              ) : (
                <>
                  <p className={styles.description}>Use your passkey to sign in and continue the workspace setup checklist.</p>
                  <Link className={styles.primary} href={'/business/login?slug=' + encodeURIComponent(business.slug)}>Sign in to workspace</Link>
                </>
              )}
            </>
          ) : business.status === 'rejected' ? (
            <>
              <p className={styles.kicker}>Changes required</p>
              {business.status_reason && <p>{business.status_reason}</p>}
              {business.rejected_documents?.map((doc) => (
                <div className={styles.panel} key={doc.doc_type}>
                  <strong>{doc.doc_type.replaceAll('_', ' ')}</strong>
                  <p>{doc.rejection_reason}</p>
                </div>
              ))}
              <Correction id={business.id} documentTypes={business.document_types} requiredTypes={(business.rejected_documents ?? []).map((doc) => doc.doc_type)} />
            </>
          ) : (
            <>
              <p className={styles.kicker}>{business.status === 'draft' && business.private_setup ? 'Details received' : business.status.replaceAll('_', ' ')}</p>
              {business.status_reason && <p>{business.status_reason}</p>}
              {business.status === 'draft' && business.private_setup && <p>{business.details_requested ? 'Turno has requested verification documents.' : 'Turno will contact you about verification and next steps.'}</p>}
            </>
          )}
          {business.status === 'draft' && business.details_requested && (
            <Link className={styles.secondary} href={'/business/onboarding/' + business.id}>Upload verification documents</Link>
          )}
          <section className={styles.history} aria-label="Application activity">
            <h3>Application activity</h3>
            <ul>
              {(business.updates?.length ? business.updates : [{ id: business.id, event_type: 'application.submitted', created_at: business.created_at }]).map((update) => (
                <li key={update.id}>
                  <span>{updateLabels[update.event_type]}</span>
                  <time dateTime={update.created_at}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(update.created_at))}</time>
                </li>
              ))}
            </ul>
          </section>
        </article>
      ))}
      {!rows.length && <Link className={styles.primary} href="/business/apply">Start an application</Link>}
    </BusinessOnboarding>
  );
}

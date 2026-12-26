import Link from 'next/link';
import { redirect } from 'next/navigation';
import { session, upstream } from '@/lib/portal-server';
import { BusinessOnboarding } from '@/components/auth/BusinessOnboarding';
import styles from '@/components/auth/business-onboarding.module.css';
import { Correction } from '@/components/auth/Correction';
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
    document_types: string[];
    rejected_documents: { doc_type: string; rejection_reason: string }[];
  }[] = await r.json();
  return (
    <BusinessOnboarding>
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
              <p className={styles.description}>Your business is approved. Set up your workspace to get started.</p>
              <ol>
                <li>Open the activation link from Turno and register your owner passkey. If you haven’t received the link, ask the Turno team to send it.</li>
                <li>Sign in to your workspace once the passkey is set up.</li>
                <li>Confirm your branch details and opening hours, add your team, and configure your services, prices, and availability.</li>
                <li>Check your customer booking page and confirm that customers can find the services and times you’ve set up.</li>
              </ol>
              <div className={styles.actions}>
                <Link className={styles.primary} href={'/business/login?slug=' + encodeURIComponent(business.slug)}>Sign in to workspace</Link>
                <Link className={styles.secondary} href={'/book/' + encodeURIComponent(business.slug)}>View booking page</Link>
              </div>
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
              <Correction id={business.id} documentTypes={business.document_types} />
            </>
          ) : (
            <>
              <p className={styles.kicker}>{business.status.replaceAll('_', ' ')}</p>
              {business.status_reason && <p>{business.status_reason}</p>}
            </>
          )}
        </article>
      ))}
      {!rows.length && <Link className={styles.primary} href="/business/apply">Start an application</Link>}
    </BusinessOnboarding>
  );
}

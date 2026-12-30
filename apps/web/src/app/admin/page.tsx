import { ArrowUpRight, Building2, FileCheck2, KeyRound } from 'lucide-react';
import { requireStaff } from '@/lib/portal-server';
import { PasskeyForm } from '@/components/auth/PasskeyForm';
import styles from './AdminLogin.module.css';

export const metadata = { title: 'Administrator sign-in | Turno' };

export default async function Page() {
  await requireStaff();
  return (
    <main className={styles.page}>
      <aside className={styles.brandPanel} aria-label="Turno administration">
        <div className={styles.brand}>turno<span>.</span></div>
        <div className={styles.intro}>
          <p>Platform administration</p>
          <h2>Manage your business network.</h2>
          <ul>
            <li><FileCheck2 size={20} aria-hidden="true" /> Review business applications</li>
            <li><Building2 size={20} aria-hidden="true" /> Manage listings and plans</li>
          </ul>
        </div>
        <span className={styles.private}>Private staff portal <ArrowUpRight size={14} aria-hidden="true" /></span>
      </aside>
      <section className={styles.signIn} aria-labelledby="admin-title">
        <div className={styles.content}>
          <div className={styles.icon}><KeyRound size={24} aria-hidden="true" /></div>
          <h1 id="admin-title">Administrator sign-in</h1>
          <p>Use your staff email and registered device passkey to continue.</p>
          <PasskeyForm scope="admin" />
        </div>
      </section>
    </main>
  );
}

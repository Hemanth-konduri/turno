import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { AuthShell } from './AuthShell';
import type { ReactNode } from 'react';
import styles from './business-onboarding.module.css';

export function BusinessOnboarding({ children, illustrated = false }: { children: ReactNode; illustrated?: boolean }) {
  if (illustrated) return <AuthShell business><div className={styles.illustrated}>{children}</div></AuthShell>;
  return (
    <div className={styles.shell}>
      <header>
        <div className={styles.identity}><Link href="/business" className={styles.brand}>turno<span>.</span></Link><span>Business</span></div>
        <Link href="/business/status" className={styles.statusLink}>Application status <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </header>
      <main>{children}</main>
    </div>
  );
}

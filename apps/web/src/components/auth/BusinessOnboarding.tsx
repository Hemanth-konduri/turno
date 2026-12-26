import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './business-onboarding.module.css';

export function BusinessOnboarding({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <header>
        <Link href="/business" className={styles.brand}>turno<span>.</span></Link>
        <Link href="/business/status">Application status</Link>
      </header>
      <main>{children}</main>
    </div>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { session, upstream } from '@/lib/portal-server';
import { BusinessOnboarding } from '@/components/auth/BusinessOnboarding';
import styles from '@/components/auth/business-onboarding.module.css';

export default async function WorkspaceSetup() {
  const owner = await session('business');
  if (!owner?.businessId) redirect('/business/login');
  const result = await upstream('/businesses/' + owner.businessId + '/dashboard', 'business');
  if (result.status === 401) redirect('/business/login');
  if (!result.ok) throw new Error('Workspace setup is unavailable.');
  const { business, branches, services, providers } = await result.json() as {
    business: { is_owner: boolean; name: string; slug: string; category_code: string };
    branches: { id: string; status: string; operating_hours?: Record<string, unknown[]> }[];
    services: { id: string; is_active: boolean }[];
    providers: { status: string; branch_ids: string[] }[];
  };
  if (!business.is_owner) redirect('/business/workspace');
  const activeBranches = branches.filter((branch) => branch.status === 'active');
  const gym = business.category_code === 'gym';
  const team = gym ? 'trainers' : business.category_code === 'salon' ? 'stylists' : 'doctors';
  const steps = [
    { title: 'Confirm branch and opening hours', detail: 'Check your address, time zone and opening hours.', href: '#branches',
      done: activeBranches.some((branch) => Object.values(branch.operating_hours ?? {}).some((day) => Array.isArray(day) && day.length > 0)) },
    { title: 'Add ' + team + ' and assign branches', detail: 'Add profiles and invite any staff who need workspace access.', href: '#team',
      done: providers.some((provider) => provider.status === 'active' && provider.branch_ids.some((id) => activeBranches.some((branch) => branch.id === id))) },
    { title: 'Set up your services', detail: 'Add service names, durations, prices and locations.', href: '#services', done: services.some((service) => service.is_active) },
  ];
  const complete = steps.filter((step) => step.done).length;
  return (
    <BusinessOnboarding>
      <p className={styles.kicker}>{business.name}</p>
      <h1>Set up your workspace</h1>
      <p className={styles.description}>{complete} of {steps.length} setup checks complete. Your progress updates as you save changes in the workspace.</p>
      {steps.map((step) => (
        <section className={styles.panel} key={step.href}>
          <p className={styles.kicker}>{step.done ? 'Complete' : 'To do'}</p>
          <h2>{step.title}</h2>
          <p className={styles.description}>{step.detail}</p>
          <Link className={styles.secondary} href={'/business/workspace' + step.href}>{step.done ? 'Review' : 'Set up'}</Link>
        </section>
      ))}
      <section className={styles.panel}>
        <h2>{gym ? 'Check class and booking availability' : 'Check appointment availability'}</h2>
        <p className={styles.description}>{gym ? 'Set trainer schedules and classes, then check what members see.' : 'Set team schedules, then check the times customers can book.'}</p>
        <div className={styles.actions}>
          <Link className={styles.secondary} href={'/business/workspace' + (gym ? '#gym' : '#schedule')}>Open scheduling</Link>
          <Link className={styles.secondary} href={'/book/' + encodeURIComponent(business.slug)}>Preview booking page</Link>
          <Link className={styles.secondary} href="/business/workspace/website">Design website</Link>
        </div>
      </section>
      <Link className={styles.primary} href="/business/workspace">Open workspace</Link>
    </BusinessOnboarding>
  );
}

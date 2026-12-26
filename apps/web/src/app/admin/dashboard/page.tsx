import { redirect } from 'next/navigation';
import { AdminDashboardShell } from '@/components/admin/AdminDashboardShell';
import type {
  ApplicationRow,
  OverviewStats,
  PlanRow,
  PlatformSettingRow,
  SupportTicketRow,
} from '@/components/admin/types';
import { requireStaff, session, upstream } from '@/lib/portal-server';

export default async function Page() {
  await requireStaff();
  const staffUser = await session('admin');
  if (!staffUser) redirect('/admin');

  const [overviewRes, appsRes, plansRes, ticketsRes, settingsRes] =
    await Promise.all([
      upstream('/admin/overview', 'admin'),
      upstream('/admin/applications', 'admin'),
      upstream('/admin/plans', 'admin'),
      upstream('/admin/support/tickets', 'admin'),
      upstream('/admin/settings', 'admin'),
    ]);

  if (
    ![overviewRes, appsRes, plansRes, ticketsRes, settingsRes].every(
      (r) => r.ok,
    )
  ) {
    throw new Error('Could not load the Super Admin dashboard.');
  }

  const [
    initialOverview,
    initialApplications,
    initialPlans,
    initialTickets,
    initialSettings,
  ] = await Promise.all([
    overviewRes.json() as Promise<OverviewStats>,
    appsRes.json() as Promise<ApplicationRow[]>,
    plansRes.ok ? (plansRes.json() as Promise<PlanRow[]>) : Promise.resolve([]),
    ticketsRes.ok
      ? (ticketsRes.json() as Promise<SupportTicketRow[]>)
      : Promise.resolve([]),
    settingsRes.ok
      ? (settingsRes.json() as Promise<PlatformSettingRow[]>)
      : Promise.resolve([]),
  ]);

  return (
    <AdminDashboardShell
      user={staffUser}
      initialOverview={initialOverview}
      initialApplications={initialApplications}
      initialPlans={initialPlans}
      initialTickets={initialTickets}
      initialSettings={initialSettings}
    />
  );
}

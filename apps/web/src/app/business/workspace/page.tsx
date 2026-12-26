import { redirect } from 'next/navigation';
import { session, upstream } from '@/lib/portal-server';
import Workspace from './Workspace';
import type { AppointmentDto } from '@turno/shared';

export const metadata = { title: 'Business workspace | Turno' };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ date?: string }>
}) {
  const s = await session('business');
  if (!s?.businessId) redirect('/business/login');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const { date } = await searchParams;
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date) ? date : today;
  const base = '/businesses/' + s.businessId;
  const [dashboard, schedule] = await Promise.all([
    upstream(base + '/dashboard', 'business'),
    upstream(base + '/appointments?date=' + day, 'business').catch(() => null),
  ]);
  if (dashboard.status === 401) redirect('/business/login');
  if (!dashboard.ok) throw new Error('Workspace unavailable');
  const { business, management, metrics, branches, services, providers } = await dashboard.json();
  let rows: AppointmentDto[] | null = schedule?.ok ? await schedule.json() : null;
  if (schedule?.status === 403) {
    const allowed = await Promise.all(branches.map(async ({id}: {id:string}) => {
      const r = await upstream(base + '/appointments?date=' + day + '&branchId=' + id, 'business');
      return r.ok ? await r.json() as AppointmentDto[] : null;
    }));
    if (allowed.some(Boolean)) rows = allowed.flatMap((items:AppointmentDto[]|null) => items ?? [])
      .sort((a:AppointmentDto,b:AppointmentDto) => Date.parse(a.startsAt)-Date.parse(b.startsAt));
  }

  return <Workspace gym={business.category_code==='gym'} salon={business.category_code==='salon'} hospital={business.category_code==='hospital'} management={management} slug={business.slug} name={business.name} user={s.fullName} day={day} today={today}
    metrics={metrics} branches={branches} services={services} providers={providers}
    appointments={rows?.map(({id, customerName, branchId, branchName, providerName, serviceName, startsAt, status}) =>
      ({id, customerName, branchId, branchName, providerName, serviceName, startsAt, status})) ?? null} />;
}

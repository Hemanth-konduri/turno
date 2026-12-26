import { redirect } from 'next/navigation';
import { session } from '@/lib/portal-server';
import { BusinessOnboarding } from '@/components/auth/BusinessOnboarding';
import { BusinessApplication } from '@/components/auth/BusinessApplication';
export default async function Page() {
  const s = await session('customer');
  if (!s?.verified) redirect('/business/verify?next=/business/apply');
  return (
    <BusinessOnboarding>
      <BusinessApplication owner={s.fullName} email={s.email} />
    </BusinessOnboarding>
  );
}

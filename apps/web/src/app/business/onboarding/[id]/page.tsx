import { notFound, redirect } from 'next/navigation';
import { session, upstream } from '@/lib/portal-server';
import { BusinessOnboarding } from '@/components/auth/BusinessOnboarding';
import { VerificationUpload } from './PrivateSetup';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await session('customer');
  if (!user?.verified) redirect('/business/verify?next=' + encodeURIComponent('/business/onboarding/' + id));
  const result = await upstream('/business-applications/workspace/' + id,'customer');
  if (result.status === 404) redirect('/business/status');
  if (!result.ok) throw new Error('Could not load the private workspace.');
  const request: { name: string; category_code: string; instructions: string } = await result.json();
  const requirements = await upstream('/business-applications/requirements?category=' + encodeURIComponent(request.category_code),'customer');
  return <BusinessOnboarding illustrated><VerificationUpload id={id} name={request.name} instructions={request.instructions}
    requirements={requirements.ok ? await requirements.json() : []} /></BusinessOnboarding>;
}

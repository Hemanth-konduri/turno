import { CustomerForm } from '@/components/auth/CustomerForm';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <CustomerForm
      mode="recover"
      business={typeof next === 'string' && next.startsWith('/business/')}
      status={next === '/business/status'}
    />
  );
}

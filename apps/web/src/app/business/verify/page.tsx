import { CustomerForm } from '@/components/auth/CustomerForm';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <CustomerForm
      mode="verify"
      business={true}
      status={next === '/business/status'}
    />
  );
}

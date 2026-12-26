import { BusinessOnboarding } from '@/components/auth/BusinessOnboarding';
import { PasskeyForm } from '@/components/auth/PasskeyForm';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  return (
    <BusinessOnboarding>
      <PasskeyForm
        scope="business"
        slug={(await searchParams).slug}
        activate={true}
      />
    </BusinessOnboarding>
  );
}

import { PortalLayout } from '@/components/auth/PortalLayout';
import { PasskeyForm } from '@/components/auth/PasskeyForm';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  return (
    <PortalLayout section="Business workspace" title="Activate your workspace">
      <PasskeyForm
        scope="business"
        slug={(await searchParams).slug}
        activate={true}
      />
    </PortalLayout>
  );
}

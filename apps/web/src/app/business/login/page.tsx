import { PortalLayout } from '@/components/auth/PortalLayout';
import { PasskeyForm } from '@/components/auth/PasskeyForm';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  return (
    <PortalLayout section="Business workspace" title="Workspace sign-in">
      <PasskeyForm
        scope="business"
        slug={(await searchParams).slug}
        activate={false}
      />
    </PortalLayout>
  );
}

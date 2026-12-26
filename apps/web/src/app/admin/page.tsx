import { requireStaff } from '@/lib/portal-server';
import { PortalLayout } from '@/components/auth/PortalLayout';
import { PasskeyForm } from '@/components/auth/PasskeyForm';
export default async function Page() {
  await requireStaff();
  return (
    <PortalLayout section="Staff access" title="Administrator sign-in">
      <PasskeyForm scope="admin" />
    </PortalLayout>
  );
}

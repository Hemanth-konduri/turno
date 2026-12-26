import type { Metadata } from 'next';
import {
  BusinessHome,
  type PublicPlan,
} from '@/components/customer/BusinessHome';

export const metadata: Metadata = {
  title: 'Turno for Businesses — Clinics, Salons & Gyms',
  description:
    'Offer online appointments, live queue tracking and memberships with Turno.',
};

export const dynamic = 'force-dynamic';
export default async function BusinessLandingPage() {
  let plans: PublicPlan[] | null = null;
  try {
    const response = await fetch(
      (process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000') +
        '/marketplace/plans',
      { cache: 'no-store', signal: AbortSignal.timeout(4000) },
    );
    if (response.ok) plans = await response.json();
  } catch {
    // Keep applications accessible while the pricing service is offline.
  }
  return <BusinessHome plans={plans} />;
}

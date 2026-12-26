import { AuthShell } from './AuthShell';
import { Brand, PageMotion } from '../customer/Editorial';
import Link from 'next/link';
import type { ReactNode } from 'react';

export const field =
  'mt-1.5 block min-h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm text-[#0D0D0D] placeholder:text-[#9CA3AF] focus:outline-2 focus:outline-offset-2 focus:outline-[#6950F3]';
export const button =
  'inline-flex min-h-12 items-center justify-center rounded-full bg-[#0D0D0D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#262626] disabled:opacity-50';

export function PortalLayout({
  title,
  section,
  children,
}: {
  title: string;
  section: string;
  children: ReactNode;
}) {
  if (section.startsWith('Business'))
    return (
      <AuthShell business>
        {section === 'Business onboarding' && title === 'Your applications' && (
          <h1>{title}</h1>
        )}
        {children}
      </AuthShell>
    );
  if (section === 'Customer account')
    return (
      <div className="tn tn-auth">
        <PageMotion />
        <header className="tn-wrap tn-bar">
          <Brand />
          <Link href="/explore">Explore services</Link>
        </header>
        <main className="tn-wrap">
          <div className="tn-auth-art" data-rise>
            <p>
              Make time for <em>yourself.</em>
            </p>
          </div>
          <section data-rise>
            <div className="tn-kicker">
              <span />
              {section}
            </div>
            <h1>{title}</h1>
            {children}
          </section>
        </main>
      </div>
    );
  return (
    <main className="min-h-dvh bg-[#F7F7F8] px-4 pb-16 text-[#0D0D0D] sm:px-8">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between border-b border-[#E5E7EB]">
        <Link
          className="text-2xl font-bold tracking-[-0.03em] text-[#0D0D0D]"
          href="/"
        >
          turno<span className="text-[#6950F3]">.</span>
        </Link>
        <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#4B5563]">
          {section}
        </span>
      </header>
      <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:mt-14 sm:p-10">
        <h1 className="mb-6 text-2xl font-semibold tracking-[-0.02em] text-[#0D0D0D] sm:text-3xl">
          {title}
        </h1>
        {children}
      </section>
    </main>
  );
}

'use client';

import Link from 'next/link';
import type { Audience } from '@/components/landing/landing-content';

/** Floating pill that moves visitors between the customer and business pages. */
export function AudienceSwitch({ audience }: { audience: Audience }) {
  const item = (a: Audience, href: string, label: string) => (
    <Link
      href={href}
      aria-current={audience === a ? 'page' : undefined}
      className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
        audience === a ? 'bg-[#f4bdb8] text-[#23214f]' : 'text-white/85 hover:text-white'
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div
      role="navigation"
      aria-label="Choose your view"
      className="fixed bottom-4 left-1/2 z-[65] flex -translate-x-1/2 gap-1 rounded-full border border-white/15 bg-[#23214f]/90 p-1 shadow-soft backdrop-blur-md"
    >
      {item('customer', '/', 'For customers')}
      {item('business', '/business', 'For businesses')}
    </div>
  );
}

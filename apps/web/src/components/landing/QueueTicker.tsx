'use client';

import { useEffect, useRef } from 'react';
import { ensureGsapRegistered, gsap } from '@/lib/gsap';
import type { Audience } from '@/components/landing/landing-content';

const LINES: Record<Audience, string[]> = {
  customer: ['Join the queue from your phone', 'See your turn live', 'No more crowded waiting rooms', 'Book an exact slot'],
  business: ['Slots and walk-ins in one view', 'OTP check-ins', 'Empty chairs refilled', 'Reconciled payments'],
};

/** Pink band: a "now serving" number that ticks forward, beside a looping marquee. */
export function QueueTicker({ audience }: { audience: Audience }) {
  const bandRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const lines = LINES[audience];

  useEffect(() => {
    ensureGsapRegistered();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      gsap.to('.tick-track', { xPercent: -50, duration: 30, ease: 'none', repeat: -1 });
    }, bandRef);

    let n = 24;
    const id = window.setInterval(() => {
      n += 1;
      if (!numRef.current) return;
      numRef.current.textContent = `#${n}`;
      gsap.fromTo(numRef.current, { yPercent: 90, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
    }, 2600);

    return () => {
      window.clearInterval(id);
      ctx.revert();
    };
  }, []);

  const row = [...lines, ...lines];

  return (
    <div ref={bandRef} data-nav-theme="petal" className="flex items-stretch overflow-hidden bg-[#f4bdb8] text-[#23214f]">
      <div className="z-10 flex shrink-0 items-center gap-3 bg-[#f4bdb8] px-5 py-5 sm:px-10">
        <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#a5445c]" />
        <span className="font-hand text-xl sm:text-2xl">now serving</span>
        <span className="inline-block overflow-hidden">
          <span ref={numRef} aria-live="off" className="inline-block font-serif-display text-4xl font-medium tabular-nums sm:text-5xl">
            #24
          </span>
        </span>
      </div>
      <div aria-hidden="true" className="flex flex-1 items-center overflow-hidden border-l border-[#23214f]/20">
        <div className="tick-track flex w-max shrink-0 gap-10 whitespace-nowrap pl-10 font-serif-display text-2xl sm:text-3xl">
          {[...row, ...row].map((t, i) => (
            <span key={i} className="flex items-center gap-10">
              {t}
              <span>·</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

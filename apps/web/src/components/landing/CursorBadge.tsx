'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { gsap } from '@/lib/gsap';

export function CursorBadge() {
  const badgeRef = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (prefersReduced || isTouch || !badgeRef.current) return;

    const el = badgeRef.current;
    const xTo = gsap.quickTo(el, 'x', { duration: 0.25, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.25, ease: 'power3.out' });

    const onMove = (e: MouseEvent) => {
      xTo(e.clientX);
      yTo(e.clientY);

      const target = (e.target as HTMLElement | null)?.closest(
        '[data-cursor-badge]',
      ) as HTMLElement | null;

      if (target) {
        const badgeText = target.getAttribute('data-cursor-badge') || 'learn more';
        setLabel(badgeText);
      } else {
        setLabel(null);
      }
    };

    const onLeaveWindow = () => setLabel(null);

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeaveWindow);

    return () => {
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeaveWindow);
    };
  }, []);

  return (
    <div
      ref={badgeRef}
      aria-hidden="true"
      className={`pointer-events-none fixed top-0 left-0 z-[70] -translate-x-1/2 -translate-y-1/2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        label ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
      }`}
    >
      <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#f4bdb8] text-[#23214f] shadow-soft hand-filter-soft">
        <svg viewBox="0 0 120 120" className="animate-spin-badge h-[88%] w-[88%]">
          <defs>
            <path
              id="cursor-badge-path"
              d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
            />
          </defs>
          <text
            fill="currentColor"
            className="font-hand text-[13px] tracking-[1.6px]"
          >
            <textPath href="#cursor-badge-path" startOffset="0%">
              {`${label || 'learn more'} · ${label || 'learn more'} · `}
            </textPath>
          </text>
        </svg>
        <ArrowUpRight className="absolute h-4 w-4 stroke-[2.2]" />
      </div>
    </div>
  );
}

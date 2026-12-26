'use client';

import { useEffect, useRef } from 'react';
import { ensureGsapRegistered, gsap, ScrollTrigger } from '@/lib/gsap';
import { SpinBadge } from '@/components/landing/SpinBadge';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';

const AUDIENCE_STACK = [
  {
    num: '01',
    title: 'Individuals & walk-ins',
    description:
      'Skip uncertain phone holds and crowded reception rooms. Discover clinics, salons, and studios nearby, lock an exact time slot, or join a live QR queue from your phone.',
    bg: '#4a52b5',
    ink: '#ffffff',
  },
  {
    num: '02',
    title: 'Clinics & doctors',
    description:
      'Unify pre-booked OPD consultations with unpredictable walk-in arrivals. Verify patients cleanly with 6-digit OTPs and keep examination rooms flowing on schedule.',
    bg: '#f8e2e5',
    ink: '#5849b4',
  },
  {
    num: '03',
    title: 'Salons & studios',
    description:
      'Match stylist availability, service durations, and chair turnover automatically. When someone cancels last-minute, Turno offers the opening to the next waiting guest.',
    bg: '#9e4d97',
    ink: '#ffffff',
  },
  {
    num: '04',
    title: 'Gyms & coaches',
    description:
      'Orchestrate personal training assessments, recovery pods, and recurring member check-ins alongside reconciled Razorpay payments and multi-branch controls.',
    bg: '#f5cbd4',
    ink: '#5849b4',
  },
];

export function JourneyStackSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const splitTopRef = useRef<HTMLDivElement>(null);
  const splitBottomRef = useRef<HTMLHeadingElement>(null);
  const { scrollTo } = useSmoothScroll();

  useEffect(() => {
    ensureGsapRegistered();
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        if (splitTopRef.current && splitBottomRef.current) {
          gsap.from(splitTopRef.current, {
            x: -110,
            opacity: 0.25,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: splitTopRef.current,
              start: 'top 85%',
              end: 'top 35%',
              scrub: 0.6,
            },
          });

          gsap.from(splitBottomRef.current, {
            x: 110,
            opacity: 0.25,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: splitBottomRef.current,
              start: 'top 88%',
              end: 'top 38%',
              scrub: 0.6,
            },
          });
        }

        const cards = gsap.utils.toArray<HTMLElement>('.stack-fly-card');
        cards.forEach((card, idx) => {
          if (idx === cards.length - 1) return;
          const nextCard = cards[idx + 1];
          const dir = idx % 2 === 0 ? -1 : 1;

          gsap.to(card, {
            x: dir * 130,
            y: -70,
            rotation: dir * 5,
            scale: 0.92,
            opacity: 0.2,
            ease: 'none',
            scrollTrigger: {
              trigger: nextCard,
              start: 'top 80%',
              end: 'top 22%',
              scrub: 0.65,
            },
          });
        });
      }, sectionRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      data-nav-theme="midnight"
      className="relative bg-[#23214f] text-white pt-24 sm:pt-32 pb-28 sm:pb-36 px-[var(--page-gutter)] overflow-x-clip"
    >
      <div className="mx-auto max-w-[1440px]">
        {/* Split Headline + Overlapping Spinning Flamingo Badge */}
        <div className="relative flex flex-col items-center text-center mb-20 sm:mb-28">
          <div
            ref={splitTopRef}
            className="text-[clamp(22px,4.4vw,68px)] font-light tracking-[0.2em] leading-none text-white/90 lowercase"
          >
            show up with
          </div>

          <div className="relative inline-block mt-2">
            <h2
              ref={splitBottomRef}
              className="font-serif-display font-medium text-white text-[clamp(64px,13vw,196px)] leading-[0.82] tracking-[-0.02em]"
            >
              purpose.
            </h2>

            <div className="mt-6 sm:mt-0 sm:absolute sm:-bottom-8 sm:-right-20 lg:-right-28 z-10">
              <SpinBadge
                text="book a slot"
                bgColor="#f4bdb8"
                textColor="#23214f"
                size="md"
                onClick={() => scrollTo('#contact')}
                ariaLabel="Book a Turno demo or consultation"
              />
            </div>
          </div>
        </div>

        {/* Sticky Stacked Fly-Out Cards */}
        <ol className="space-y-12 sm:space-y-16">
          {AUDIENCE_STACK.map((item, idx) => (
            <li
              key={item.num}
              style={{
                backgroundColor: item.bg,
                color: item.ink,
                zIndex: idx + 1,
              }}
              className="stack-fly-card sticky top-[92px] rounded-[28px] sm:rounded-[36px] min-h-[380px] sm:min-h-[430px] p-8 sm:p-14 lg:p-16 shadow-soft overflow-hidden flex flex-col justify-between"
            >
              {/* Huge 01-04 Watermark */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none font-serif-display font-medium text-[clamp(140px,22vw,290px)] leading-[0.75] opacity-[0.08] absolute -top-2 right-6 sm:right-12 tabular-nums"
              >
                {item.num}
              </div>

              {/* Left Copy */}
              <div className="relative z-10 max-w-2xl">
                <span className="inline-block font-mono text-xs tracking-widest opacity-70 mb-3 tabular-nums">
                  {item.num}
                </span>
                <h3 className="font-serif-display font-medium text-[clamp(44px,6.8vw,106px)] leading-[0.92] tracking-[-0.01em]">
                  {item.title}
                </h3>
                <p className="mt-6 text-base sm:text-xl font-medium leading-[1.48] opacity-90 max-w-[42ch]">
                  {item.description}
                </p>
              </div>

              {/* Bottom-right Mountain Silhouette */}
              <svg
                aria-hidden="true"
                viewBox="0 0 800 220"
                preserveAspectRatio="none"
                className="pointer-events-none absolute bottom-0 right-0 w-[75%] sm:w-[55%] h-[42%] opacity-20"
              >
                <path
                  d="M0,220 L140,120 L290,175 L460,65 L640,150 L800,85 L800,220 Z"
                  fill="currentColor"
                />
              </svg>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

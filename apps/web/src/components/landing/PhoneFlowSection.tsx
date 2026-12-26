'use client';

import { useEffect, useRef } from 'react';
import { ensureGsapRegistered, gsap } from '@/lib/gsap';
import type { LandingContent } from '@/components/landing/landing-content';

/**
 * Pinned, scroll-scrubbed walkthrough. Copy on the left and the phone screen
 * on the right cross-fade together as the visitor scrolls through each step.
 */
export function PhoneFlowSection({ content }: { content: LandingContent['flow'] }) {
  const sectionRef = useRef<HTMLElement>(null);
  const steps = content.steps;

  useEffect(() => {
    ensureGsapRegistered();
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const copies = gsap.utils.toArray<HTMLElement>('.flow-copy');
        const screens = gsap.utils.toArray<HTMLElement>('.flow-screen');
        const dots = gsap.utils.toArray<HTMLElement>('.flow-dot');
        const n = copies.length;

        gsap.set([...copies.slice(1), ...screens.slice(1)], { opacity: 0, y: 36 });
        gsap.set('.flow-bar', { scaleY: 0, transformOrigin: 'top' });

        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: `+=${n * 70}%`,
            scrub: 0.6,
            pin: true,
            anticipatePin: 1,
          },
        });

        tl.to('.flow-bar', { scaleY: 1, duration: n - 1 }, 0);
        for (let i = 1; i < n; i += 1) {
          const at = i - 1;
          tl.to([copies[i - 1], screens[i - 1]], { opacity: 0, y: -36, duration: 0.4 }, at + 0.55)
            .to([copies[i], screens[i]], { opacity: 1, y: 0, duration: 0.4 }, at + 0.8)
            .to(dots[i], { backgroundColor: '#f4bdb8', scale: 1.3, duration: 0.2 }, at + 0.8)
            .to(dots[i - 1], { scale: 1, duration: 0.2 }, at + 0.8);
        }
        tl.to({}, { duration: 0.4 });
      }, sectionRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="how"
      ref={sectionRef}
      data-nav-theme="midnight"
      className="relative flex min-h-svh items-center overflow-hidden bg-[#23214f] px-[var(--page-gutter)] py-20 text-white"
      style={{
        backgroundImage:
          'radial-gradient(circle at 80% 30%, rgba(106,82,196,0.4), transparent 55%)',
      }}
    >
      <div className="mx-auto grid w-full max-w-[1240px] items-center gap-12 md:grid-cols-[1.1fr_0.9fr]">
        <div>
          <div className="text-[clamp(18px,2.4vw,30px)] font-light lowercase tracking-[0.2em] text-white/80">
            {content.eyebrow}
          </div>
          <h2 className="mt-3 max-w-[14em] font-serif-display text-[clamp(38px,5.6vw,84px)] font-medium leading-[0.94] tracking-[-0.02em]">
            {content.title}
          </h2>

          <div className="relative mt-10 flex gap-6 sm:mt-14">
            <div aria-hidden="true" className="relative w-[3px] shrink-0 rounded-full bg-white/15 motion-reduce:hidden">
              <div className="flow-bar absolute inset-0 rounded-full bg-[#f4bdb8]" />
            </div>
            <div className="relative min-h-[210px] flex-1 motion-reduce:min-h-0">
              {steps.map((s, i) => (
                <div
                  key={s.label}
                  className="flow-copy motion-safe:absolute motion-safe:inset-0 motion-reduce:mb-8"
                >
                  <span className="font-hand text-2xl text-[#f4bdb8]">
                    {String(i + 1).padStart(2, '0')} · {s.label}
                  </span>
                  <h3 className="mt-1 font-serif-display text-[clamp(28px,3.6vw,52px)] font-medium leading-[0.98]">
                    {s.title}
                  </h3>
                  <p className="mt-4 max-w-[34ch] text-base leading-relaxed text-white/80 sm:text-lg">
                    {s.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div aria-hidden="true" className="mt-6 flex gap-2 motion-reduce:hidden">
            {steps.map((s, i) => (
              <span
                key={s.label}
                className="flow-dot h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: i === 0 ? '#f4bdb8' : 'rgba(255,255,255,0.3)', transform: i === 0 ? 'scale(1.3)' : undefined }}
              />
            ))}
          </div>
        </div>

        {/* Phone */}
        <div className="mx-auto w-[min(270px,72vw)] rounded-[42px] border border-white/20 bg-[#f7f3ea] p-3 shadow-soft hand-filter-soft sm:w-[300px]">
          <div className="relative aspect-[9/17] overflow-hidden rounded-[32px] bg-[#3f409e]">
            <div aria-hidden="true" className="absolute left-1/2 top-3 h-1.5 w-16 -translate-x-1/2 rounded-full bg-white/25" />
            {steps.map((s, i) => (
              <div
                key={s.label}
                className={`flow-screen absolute inset-0 flex flex-col justify-center gap-4 p-7 ${i > 0 ? 'motion-reduce:hidden' : ''}`}
              >
                <span className="font-hand text-xl text-[#f4bdb8]">{s.label}</span>
                <div className="font-serif-display text-[clamp(46px,6vw,70px)] font-medium leading-none tabular-nums">
                  {s.big}
                </div>
                <div className="text-sm text-white/80">{s.sub}</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {s.chips.map((c) => (
                    <span key={c} className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

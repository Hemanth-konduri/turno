'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { LandingContent } from '@/components/landing/landing-content';
import { ArrowUpRight } from 'lucide-react';
import { ensureGsapRegistered, gsap, ScrollTrigger } from '@/lib/gsap';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';

export function HeroSection({ content, showBookingSearch = false }: {
  content: LandingContent['hero'];
  showBookingSearch?: boolean;
}) {
  const DUST_PHRASES = content.phrases;
  const outerRef = useRef<HTMLElement>(null);
  const artWrapRef = useRef<HTMLDivElement>(null);
  const layerFarRef = useRef<SVGSVGElement>(null);
  const layerMidRef = useRef<SVGSVGElement>(null);
  const layerNearRef = useRef<SVGSVGElement>(null);
  const layerRidgeRef = useRef<SVGSVGElement>(null);
  const layerFrontRef = useRef<SVGSVGElement>(null);
  const eyebrowRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const dustRef = useRef<HTMLSpanElement>(null);

  const { scrollTo } = useSmoothScroll();
  const [phraseIndex, setPhraseIndex] = useState(0);

  // Scroll-scrubbed multi-plane parallax + horizontal text split + intro reveal
  useEffect(() => {
    ensureGsapRegistered();
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const triggerCfg = {
          trigger: outerRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.65,
        };

        if (artWrapRef.current) {
          gsap.to(artWrapRef.current, {
            yPercent: -12,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }
        if (layerFarRef.current) {
          gsap.to(layerFarRef.current, {
            yPercent: 24,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }
        if (layerMidRef.current) {
          gsap.to(layerMidRef.current, {
            yPercent: 15,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }
        if (layerNearRef.current) {
          gsap.to(layerNearRef.current, {
            yPercent: 8,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }
        if (layerRidgeRef.current) {
          gsap.to(layerRidgeRef.current, {
            yPercent: 3,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }

        if (eyebrowRef.current) {
          gsap.to(eyebrowRef.current, {
            x: -220,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }
        if (titleRef.current) {
          gsap.to(titleRef.current, {
            x: 220,
            ease: 'none',
            scrollTrigger: triggerCfg,
          });
        }
        if (introRef.current) {
          gsap.fromTo(
            introRef.current,
            { opacity: 0, y: 34 },
            {
              opacity: 1,
              y: 0,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: outerRef.current,
                start: '20% top',
                end: '72% bottom',
                scrub: 0.5,
              },
            },
          );
        }
      }, outerRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  // Dust scattering character animation cycling every 2.4s
  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    const timer = window.setInterval(() => {
      if (prefersReduced || !dustRef.current) {
        setPhraseIndex((prev) => (prev + 1) % DUST_PHRASES.length);
        return;
      }

      const chars = dustRef.current.querySelectorAll('.dust-char');
      gsap.to(chars, {
        opacity: 0,
        x: () => gsap.utils.random(-26, 26),
        y: () => gsap.utils.random(-32, -8),
        rotation: () => gsap.utils.random(-24, 24),
        scale: () => gsap.utils.random(0.85, 1.35),
        filter: 'blur(8px)',
        duration: 0.48,
        stagger: { each: 0.02, from: 'random' },
        ease: 'power2.in',
        onComplete: () => {
          setPhraseIndex((prev) => (prev + 1) % DUST_PHRASES.length);
        },
      });
    }, 2400);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReduced || !dustRef.current) return;

    const chars = dustRef.current.querySelectorAll('.dust-char');
    gsap.fromTo(
      chars,
      {
        opacity: 0,
        x: () => gsap.utils.random(-18, 18),
        y: () => gsap.utils.random(12, 28),
        rotation: () => gsap.utils.random(-16, 16),
        scale: 1.18,
        filter: 'blur(8px)',
      },
      {
        opacity: 1,
        x: 0,
        y: 0,
        rotation: 0,
        scale: 1,
        filter: 'blur(0px)',
        duration: 0.52,
        stagger: { each: 0.02, from: 'random' },
        ease: 'power2.out',
      },
    );
  }, [phraseIndex]);

  const currentPhrase = DUST_PHRASES[phraseIndex];

  return (
    <section
      id="top"
      ref={outerRef}
      className="relative h-[225svh] bg-[#f7f3ea] p-[var(--page-gutter)]"
    >
      <div
        data-cursor-badge="learn more"
        onClick={() => scrollTo('#needs')}
        className="sticky top-[var(--page-gutter)] h-[calc(100svh-calc(var(--page-gutter)*2))] w-full rounded-[28px] sm:rounded-[36px] overflow-hidden bg-[#3f409e] text-white shadow-soft cursor-pointer flex flex-col justify-between"
      >
        {/* Multi-Plane Mountain & Reflected Lake Landscape */}
        <div
          ref={artWrapRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-0 -top-0 h-[118%] w-full overflow-hidden"
        >
          {/* Indigo Sky Gradient + Atmospheric Haze */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, #3f409e 0%, #4b4cb4 42%, #6866cc 66%, #3f409e 82%, #2b2b7a 100%)',
            }}
          />

          {/* Soft Pastel Dawn Mist */}
          <div
            className="absolute inset-x-0 top-[26%] h-[40%] opacity-45"
            style={{
              background:
                'radial-gradient(60% 45% at 50% 50%, #f4bdb8 0%, transparent 72%)',
            }}
          />

          {/* Far Mountain Range */}
          <svg
            ref={layerFarRef}
            viewBox="0 0 1440 500"
            preserveAspectRatio="none"
            className="absolute bottom-[28%] left-0 w-full h-[46%]"
          >
            <path
              d="M0,360 L160,210 L320,295 L510,145 L720,275 L920,130 L1140,260 L1320,175 L1440,255 L1440,500 L0,500 Z"
              fill="#5553ba"
              fillOpacity="0.65"
            />
          </svg>

          {/* Mid Mountain Range */}
          <svg
            ref={layerMidRef}
            viewBox="0 0 1440 500"
            preserveAspectRatio="none"
            className="absolute bottom-[22%] left-0 w-full h-[44%]"
          >
            <path
              d="M0,330 L210,170 L430,310 L650,190 L880,320 L1080,165 L1290,290 L1440,210 L1440,500 L0,500 Z"
              fill="#3c3c99"
              fillOpacity="0.82"
            />
          </svg>

          {/* Near Mountain Range */}
          <svg
            ref={layerNearRef}
            viewBox="0 0 1440 500"
            preserveAspectRatio="none"
            className="absolute bottom-[16%] left-0 w-full h-[40%]"
          >
            <path
              d="M0,290 L180,360 L410,200 L640,340 L890,210 L1110,350 L1330,220 L1440,280 L1440,500 L0,500 Z"
              fill="#2f2f80"
              fillOpacity="0.92"
            />
          </svg>

          {/* Ridge Silhouette */}
          <svg
            ref={layerRidgeRef}
            viewBox="0 0 1440 420"
            preserveAspectRatio="none"
            className="absolute bottom-[10%] left-0 w-full h-[32%]"
          >
            <path
              d="M0,250 Q240,180 480,265 T960,235 T1440,250 L1440,420 L0,420 Z"
              fill="#26266b"
            />
          </svg>

          {/* Foreground Lake Reflection */}
          <svg
            ref={layerFrontRef}
            viewBox="0 0 1440 300"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 w-full h-[22%]"
          >
            <rect width="1440" height="300" fill="#23214f" />
            <ellipse
              cx="720"
              cy="75"
              rx="420"
              ry="24"
              fill="#6a52c4"
              fillOpacity="0.28"
            />
            <ellipse
              cx="540"
              cy="130"
              rx="260"
              ry="12"
              fill="#f4bdb8"
              fillOpacity="0.16"
            />
          </svg>
        </div>

        {/* Hero Internal Navbar matching mentaledgeteam.com */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-20 px-6 sm:px-10 lg:px-14 pt-6 sm:pt-8 grid grid-cols-2 md:grid-cols-[1fr_auto_1fr] items-center gap-4"
        >
          {/* Logo */}
          <Link
            href="/"
            className="inline-flex items-baseline gap-1 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full px-1"
          >
            <span className="font-serif-display text-2xl sm:text-3xl font-medium tracking-tight leading-none">
              turno
            </span>
            <span className="font-script text-lg sm:text-xl opacity-90 leading-none">
              queue
            </span>
          </Link>

          {/* Center Nav Links */}
          <nav
            aria-label="Hero navigation"
            className="hidden md:flex items-center gap-7 text-[17px] font-medium"
          >
            <button
              type="button"
              onClick={() => scrollTo('#services')}
              className="text-white/90 hover:text-white hover:scale-105 transition-all cursor-pointer"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => scrollTo('#about')}
              className="text-white/90 hover:text-white hover:scale-105 transition-all cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => scrollTo('#reviews')}
              className="text-white/90 hover:text-white hover:scale-105 transition-all cursor-pointer"
            >
              Stories
            </button>
          </nav>

          {/* Right Auth & CTA */}
          <div className="flex items-center justify-end gap-3">
            <Link
              href={content.ctaHref==='/business/apply'?'/business/login':'/login'}
              className="hidden sm:inline-flex items-center text-sm font-medium text-white/90 hover:text-white px-2.5 py-1.5 rounded-full hover:bg-white/10 transition-colors"
            >
              Log in
            </Link>
            <button
              type="button"
              onClick={() => scrollTo('#contact')}
              className="hand-btn-light hand-filter-soft inline-flex items-center gap-1.5 px-4 py-1.5 text-xl sm:text-2xl leading-none cursor-pointer"
            >
              <span>Get in touch</span>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4 stroke-[2.2]" />
            </button>
          </div>
        </div>

        {/* Center Hero Headline */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-4">
          <div
            ref={eyebrowRef}
            className="text-[clamp(28px,5.6vw,84px)] font-light tracking-[0.18em] leading-none text-white/95 lowercase select-none"
          >
            <span ref={dustRef} className="inline-block">
              {currentPhrase.split('').map((char, i) => (
                <span
                  key={`${phraseIndex}-${i}`}
                  className="dust-char inline-block"
                >
                  {char === ' ' ? '\u00A0' : char}
                </span>
              ))}
            </span>
          </div>

          <h1
            ref={titleRef}
            className="font-serif-display font-medium text-white text-[clamp(76px,16vw,238px)] leading-[0.8] tracking-[-0.02em] mt-2 sm:mt-3 select-none"
          >
            {content.word}
          </h1>
          {showBookingSearch && (
            <form
              action="/explore"
              role="search"
              aria-label="Find appointments"
              onClick={(event) => event.stopPropagation()}
              className="mt-6 grid w-full max-w-4xl cursor-auto grid-cols-2 gap-1 rounded-2xl bg-white p-2 text-left text-sm text-[#1d1b3a] shadow-lg md:grid-cols-[1.5fr_1fr_1fr_auto] md:rounded-full"
            >
              <input type="search" name="q" aria-label="Venue or specialist" placeholder="Venue or specialist" className="min-h-11 min-w-0 rounded-xl px-3" />
              <input name="city" aria-label="City" placeholder="Any city" className="min-h-11 min-w-0 border-l px-3" />
              <select name="category" aria-label="Booking category" className="min-h-11 min-w-0 rounded-xl bg-white px-2">
                <option value="all">All categories</option>
                <option value="hospital">Clinics &amp; doctors</option>
                <option value="salon">Hair &amp; beauty</option>
                <option value="gym">Fitness studios</option>
              </select>
              <button type="submit" className="min-h-11 rounded-full bg-[#29275b] px-5 font-semibold text-white hover:bg-[#413e83]">Search</button>
            </form>
          )}
        </div>

        {/* Bottom-left Intro Reveal on Scroll */}
        <div
          ref={introRef}
          onClick={(e) => e.stopPropagation()}
          className="relative z-20 px-6 sm:px-10 lg:px-14 pb-7 sm:pb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <p className="text-base sm:text-xl lg:text-[25px] font-medium leading-[1.42] text-white/95 max-w-[28em]">
            {content.intro}
          </p>

          <Link
            href={content.ctaHref}
            className="w-fit inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25 transition-colors"
          >
            <span>{content.cta}</span>
            <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

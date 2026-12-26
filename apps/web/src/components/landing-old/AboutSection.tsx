'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { ensureGsapRegistered, gsap, ScrollTrigger } from '@/lib/gsap';

export function AboutSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    ensureGsapRegistered();
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.about-reveal', {
          y: 28,
          opacity: 0,
          duration: 0.75,
          stagger: 0.1,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 76%',
            once: true,
          },
        });
      }, sectionRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="about"
      ref={sectionRef}
      data-nav-theme="forest"
      className="relative bg-[#0d302b] text-white pt-16 sm:pt-24 pb-44 sm:pb-56 overflow-hidden"
    >
      {/* Rolling Hills & Pink Blossom Tree Canopy Artwork */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {/* Soft Olive-Forest Rolling Hills */}
        <svg
          viewBox="0 0 1440 520"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 w-full h-[64%]"
        >
          <path
            d="M0,260 Q320,160 680,255 T1440,210 L1440,520 L0,520 Z"
            fill="#245048"
            fillOpacity="0.65"
          />
          <path
            d="M0,335 Q420,245 840,320 T1440,295 L1440,520 L0,520 Z"
            fill="#5a7f62"
            fillOpacity="0.55"
          />
        </svg>

        {/* Pink Flowering Canopy Accent Top Right */}
        <svg
          viewBox="0 0 600 420"
          className="absolute -top-6 -right-12 w-[340px] sm:w-[520px] opacity-65"
        >
          <circle cx="380" cy="140" r="110" fill="#f0b2c0" fillOpacity="0.32" />
          <circle cx="470" cy="195" r="85" fill="#f8e2e5" fillOpacity="0.28" />
          <circle cx="305" cy="190" r="70" fill="#f4bdb8" fillOpacity="0.3" />
        </svg>
      </div>

      {/* Content Container */}
      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-10">
        {/* Floating Circular Portraits with Handwritten Labels & Curved Arrows */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center mb-16 sm:mb-24">
          {/* Circle 1: Iris Purple */}
          <div className="about-reveal flex items-center justify-center md:justify-start gap-4 sm:gap-6">
            <div className="relative h-40 w-40 sm:h-[184px] sm:w-[184px] rounded-full bg-[#4a52b5] p-2 shadow-soft shrink-0">
              <div className="relative h-full w-full rounded-full overflow-hidden">
                <Image
                  src="/images/hero-doctor.jpg"
                  alt="Clinics & specialist doctors using Turno"
                  fill
                  loading="lazy"
                  sizes="184px"
                  className="object-cover grayscale contrast-110"
                />
              </div>
            </div>

            <div className="-rotate-6 flex flex-col items-start">
              <span className="font-script text-2xl sm:text-[26px] text-[#f8e2e5] leading-tight">
                Clinics &amp; Doctors
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 70 30"
                className="w-14 h-7 text-[#f8e2e5] mt-1"
              >
                <path
                  d="M64,6 Q32,4 8,22 M8,22 L17,19 M8,22 L12,13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Circle 2: Flamingo Coral */}
          <div className="about-reveal flex items-center justify-center md:justify-end gap-4 sm:gap-6">
            <div className="rotate-6 flex flex-col items-end">
              <span className="font-script text-2xl sm:text-[26px] text-[#e5d7a2] leading-tight">
                Salons &amp; Gyms
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 70 30"
                className="w-14 h-7 text-[#e5d7a2] mt-1"
              >
                <path
                  d="M6,6 Q38,4 62,22 M62,22 L53,19 M62,22 L58,13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="relative h-32 w-32 sm:h-[144px] sm:w-[144px] rounded-full bg-[#f4bdb8] p-2 shadow-soft shrink-0">
              <div className="relative h-full w-full rounded-full overflow-hidden">
                <Image
                  src="/images/hero-gym.jpg"
                  alt="Salons & fitness studios powered by Turno"
                  fill
                  loading="lazy"
                  sizes="144px"
                  className="object-cover grayscale contrast-110"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Display Headline + Copy */}
        <div className="max-w-4xl">
          <h2 className="about-reveal font-serif-display font-medium text-[clamp(50px,6.6vw,112px)] leading-[0.95] tracking-[-0.01em] text-white drop-shadow-sm">
            About the concept
          </h2>

          <p className="about-reveal mt-6 text-base sm:text-xl lg:text-[26px] font-medium leading-[1.48] text-white/95 max-w-[30em] drop-shadow-sm">
            Turno was built around one simple idea: appointments and walk-in queues shouldn&apos;t fight each other. By pairing predictable booking windows, real-time QR waitlists, Supabase OTP check-ins, and reconciled Razorpay payments, every clinic, salon, and gym feels effortless to visit.
          </p>
        </div>
      </div>

      {/* Seamless 160px Bottom Fade into Cream (#f7f3ea) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
        style={{
          background:
            'linear-gradient(180deg, rgba(247,243,234,0) 0%, #f7f3ea 100%)',
        }}
      />
    </section>
  );
}

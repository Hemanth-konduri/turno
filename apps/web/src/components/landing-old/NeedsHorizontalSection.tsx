'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { ensureGsapRegistered, gsap, ScrollTrigger } from '@/lib/gsap';

const NEED_CARDS = [
  {
    id: 'patients',
    eyebrow: 'HELP FOR',
    title: 'ME',
    subtitle: 'Book exact slots or scan QR to track live turn time',
    bg: '#4a52b5',
    tilt: '-1deg',
    offsetY: '1.5vh',
    image: '/images/hero-doctor.jpg',
    alt: 'Clinic patient consultation',
  },
  {
    id: 'clinic',
    eyebrow: 'HELP FOR',
    title: 'MY CLINIC',
    subtitle: 'Manage doctors, OPD walk-ins & OTP arrivals smoothly',
    bg: '#a5445c',
    tilt: '0.8deg',
    offsetY: '-2vh',
    image: '/images/phone-specialist.jpg',
    alt: 'Clinic reception coordinator',
  },
  {
    id: 'salon',
    eyebrow: 'HELP WITH',
    title: 'MY SALON',
    subtitle: 'Auto-fill empty chairs from waitlists when plans change',
    bg: '#3962a4',
    tilt: '-0.6deg',
    offsetY: '2.5vh',
    image: '/images/hero-doctor.jpg',
    alt: 'Salon chair and guest scheduling',
  },
  {
    id: 'gym',
    eyebrow: 'HELP LEADING',
    title: 'MY GYM',
    subtitle: 'Run memberships, trainers & Razorpay payouts together',
    bg: '#9e4d97',
    tilt: '1.2deg',
    offsetY: '-0.5vh',
    image: '/images/hero-gym.jpg',
    alt: 'Fitness coach managing training schedule',
  },
];

export function NeedsHorizontalSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<SVGSVGElement>(null);
  const eyebrowRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    ensureGsapRegistered();
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const track = trackRef.current;
        if (!track || !sectionRef.current) return;

        const getScrollDistance = () =>
          Math.max(400, track.scrollWidth - window.innerWidth + window.innerWidth * 0.12);

        const panTween = gsap.to(track, {
          x: () => -getScrollDistance(),
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            pin: true,
            scrub: 0.75,
            start: 'top top',
            end: () => `+=${getScrollDistance()}`,
            invalidateOnRefresh: true,
          },
        });

        if (artRef.current) {
          gsap.to(artRef.current, {
            xPercent: -24,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top top',
              end: () => `+=${getScrollDistance()}`,
              scrub: 0.75,
              invalidateOnRefresh: true,
            },
          });
        }

        if (eyebrowRef.current && titleRef.current) {
          gsap.to(eyebrowRef.current, {
            x: -160,
            opacity: 0.25,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top top',
              end: '+=550',
              scrub: 0.6,
            },
          });
          gsap.to(titleRef.current, {
            x: 160,
            opacity: 0.25,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top top',
              end: '+=550',
              scrub: 0.6,
            },
          });
        }

        const cards = gsap.utils.toArray<HTMLElement>('.need-card-item');
        cards.forEach((card, index) => {
          if (index === 0) return;
          gsap.from(card, {
            y: -140,
            rotation: -7,
            opacity: 0,
            duration: 0.85,
            ease: 'back.out(1.25)',
            scrollTrigger: {
              trigger: card,
              containerAnimation: panTween,
              start: 'left 88%',
              toggleActions: 'play none none reverse',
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
      id="needs"
      ref={sectionRef}
      data-nav-theme="petal"
      className="relative min-h-screen w-full overflow-hidden needs-sky-gradient flex flex-col justify-between"
    >
      {/* Multi-ellipse atmospheric glow clouds */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(45% 25% at 22% 28%, rgba(255,255,255,0.45), transparent 70%), radial-gradient(40% 25% at 78% 22%, rgba(255,255,255,0.38), transparent 70%)',
        }}
      />

      {/* Top Split Heading */}
      <div className="relative z-10 pt-20 sm:pt-24 px-6 sm:px-12 text-center select-none">
        <div
          ref={eyebrowRef}
          className="text-[clamp(22px,4.8vw,72px)] font-light tracking-[0.18em] leading-none text-[#5849b4] lowercase"
        >
          what is it that
        </div>
        <h2
          ref={titleRef}
          className="font-serif-display font-medium text-[#5849b4] text-[clamp(56px,13vw,206px)] leading-[0.82] tracking-[-0.02em] mt-2"
        >
          you need?
        </h2>
      </div>

      {/* Horizontal Card Track */}
      <div className="relative z-20 flex-1 flex items-center py-8">
        <div
          ref={trackRef}
          className="flex items-center gap-[5vw] pl-[10vw] pr-[20vw] will-change-transform"
        >
          {NEED_CARDS.map((card) => (
            <article
              key={card.id}
              style={{
                backgroundColor: card.bg,
                transform: `translateY(${card.offsetY}) rotate(${card.tilt})`,
              }}
              className="need-card-item relative shrink-0 w-[78vw] sm:w-[54vw] lg:w-[44vw] h-[44svh] min-h-[300px] max-h-[430px] rounded-[28px] sm:rounded-[36px] text-white p-7 sm:p-10 shadow-soft overflow-hidden flex flex-col justify-between"
            >
              <div className="relative z-10 max-w-[66%]">
                <div className="text-xs sm:text-sm lg:text-base font-semibold tracking-[6px] sm:tracking-[8px] uppercase text-white/85">
                  {card.eyebrow}
                </div>
                <h3 className="mt-2 font-serif-display font-medium text-[clamp(42px,8vw,92px)] leading-[0.84] tracking-[-0.01em]">
                  {card.title}
                </h3>
                <p className="mt-4 text-xs sm:text-sm text-white/85 leading-relaxed max-w-[26ch]">
                  {card.subtitle}
                </p>
              </div>

              {/* Grayscale/Tinted Editorial Cutout Bottom Right */}
              <div className="absolute -bottom-3 -right-2 h-[64%] w-[44%] rounded-tl-[28px] overflow-hidden border-t border-l border-white/20 shadow-lg">
                <Image
                  src={card.image}
                  alt={card.alt}
                  fill
                  loading="lazy"
                  sizes="320px"
                  className="object-cover grayscale contrast-110"
                />
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Panoramic Canyon Silhouette Artwork */}
      <svg
        ref={artRef}
        aria-hidden="true"
        viewBox="0 0 2200 320"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 left-0 w-[145%] h-[34svh]"
      >
        <path
          d="M0,190 L180,115 L360,180 L590,85 L840,175 L1080,95 L1340,195 L1620,105 L1890,185 L2200,120 L2200,320 L0,320 Z"
          fill="#d1778d"
          fillOpacity="0.48"
        />
        <path
          d="M0,235 Q310,165 620,240 T1240,210 T1860,235 L2200,205 L2200,320 L0,320 Z"
          fill="#6e3a6c"
          fillOpacity="0.55"
        />
      </svg>

      {/* Bottom Seamless Fade into Midnight (#23214f) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[22svh]"
        style={{
          background:
            'linear-gradient(180deg, rgba(35,33,79,0) 0%, #23214f 100%)',
        }}
      />
    </section>
  );
}

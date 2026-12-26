'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Pause,
  Play,
} from 'lucide-react';
import { ensureGsapRegistered, gsap, ScrollTrigger } from '@/lib/gsap';
import { SpinBadge } from '@/components/landing/SpinBadge';

const OFFER_CARDS = [
  {
    num: '01',
    title: 'Online slot booking',
    description:
      'Publish real-time provider availability with buffer windows, service durations, and instant lock guarantees so two guests never claim the same chair or room.',
    bg: '#123a33',
    ink: '#ffffff',
    staggerOffset: false,
  },
  {
    num: '02',
    title: 'Live QR walk-in queue',
    description:
      'Replace clipboards and crowded lounges. Visitors scan once at your desk to track their token position and live ETA directly on their phone.',
    bg: '#a8c3a6',
    ink: '#123a33',
    staggerOffset: true,
  },
  {
    num: '03',
    title: 'Cancellation auto-fill',
    description:
      'When an appointment finishes early or cancels, Turno dispatches an instant time-boxed upgrade offer to the next eligible walk-in in line.',
    bg: '#e5d7a2',
    ink: '#123a33',
    staggerOffset: false,
  },
  {
    num: '04',
    title: 'OTP check-in & RBAC',
    description:
      'Authenticate customers and desk arrivals with passwordless 6-digit Supabase OTPs while scoping branch permissions cleanly per staff role.',
    bg: '#245048',
    ink: '#ffffff',
    staggerOffset: true,
  },
  {
    num: '05',
    title: 'Razorpay & memberships',
    description:
      'Collect advance deposits, verify HMAC-signed Razorpay webhooks idempotently, and reconcile payouts and gym plans across every branch.',
    bg: '#5a7f62',
    ink: '#ffffff',
    staggerOffset: false,
  },
];

const TESTIMONIALS = [
  {
    quote:
      'Our OPD waiting area used to overflow every morning. With Turno syncing scheduled slots and walk-in QR tokens automatically, patients walk straight in calm and on time.',
    author: 'Dr. Kavya Deshmukh, Aura Multispeciality Clinic',
  },
  {
    quote:
      'Auto-filling late cancellations from the live waitlist recovered dozens of empty stylist hours in our very first month without a single manual phone call.',
    author: 'Nandini Kulkarni, Studio Botanica Hair & Wellness',
  },
  {
    quote:
      'Managing trainer evaluations, recovery pods, and member OTP check-ins in one system simplified our entire reception workflow across all three clubs.',
    author: 'Rohan Malhotra, IronPulse Athletic Club',
  },
  {
    quote:
      'Clients love watching their turn move in real time while grabbing coffee nearby instead of sitting anxiously wondering when their name will be called.',
    author: 'Meera Iyer, Lumina Skin & Aesthetics',
  },
  {
    quote:
      'Having Razorpay deposits, Supabase OTP sign-in, and Super Admin branch approvals unified out of the box saved our operations team months of manual coordination.',
    author: 'Vikramjit Sen, CareGrid Healthcare Group',
  },
];

export function GroveSection({business=false}:{business?:boolean}) {
  const sectionRef = useRef<HTMLElement>(null);
  const slideContentRef = useRef<HTMLDivElement>(null);

  // Contact form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSent, setFormSent] = useState(false);

  // Testimonial slider state
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    ensureGsapRegistered();
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.grove-reveal', {
          y: 30,
          opacity: 0,
          duration: 0.75,
          stagger: 0.1,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: '.grove-contact-row',
            start: 'top 80%',
            once: true,
          },
        });

        const offerEls = gsap.utils.toArray<HTMLElement>('.offer-card-item');
        offerEls.forEach((card) => {
          gsap.from(card, {
            y: 36,
            opacity: 0,
            duration: 0.75,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 85%',
              once: true,
            },
          });
        });
      }, sectionRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (paused || prefersReduced) return;

    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReduced || !slideContentRef.current) return;

    gsap.killTweensOf(slideContentRef.current);
    gsap.fromTo(
      slideContentRef.current,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
    );
  }, [slideIdx]);

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSent(false);

    if (!firstName.trim() || !email.trim() || !message.trim()) {
      setFormError('Please fill in your first name, email, and message.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setFormSent(true);
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setMessage('');
  };

  const currentStory = TESTIMONIALS[slideIdx];

  return (
    <section
      ref={sectionRef}
      data-nav-theme="forest"
      className="relative bg-[#0d302b] text-white overflow-x-clip"
    >
      {/* Top Forest Canopy Transition from Midnight (#23214f) -> Forest Night (#0d302b) */}
      <div
        aria-hidden="true"
        className="relative h-28 sm:h-40 w-full overflow-hidden bg-[#23214f]"
      >
        <svg
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <path
            d="M0,130 Q180,55 380,115 T760,85 T1140,120 T1440,80 L1440,220 L0,220 Z"
            fill="#123a33"
          />
          <path
            d="M0,165 Q240,105 510,155 T1010,135 T1440,160 L1440,220 L0,220 Z"
            fill="#0d302b"
          />
        </svg>
      </div>

      <div className="mx-auto max-w-[1440px] px-5 sm:px-10 lg:px-14 pt-10 pb-28 space-y-28 sm:space-y-36">
        {/* 1. Contact / Demo Section ("Let's talk.") */}
        <div
          id="contact"
          className="grove-contact-row grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start"
        >
          <div className="lg:col-span-5 grove-reveal">
            <h2 className="font-serif-display font-medium text-[clamp(56px,7.4vw,126px)] leading-[0.95] tracking-[-0.01em] text-white">
              Let&apos;s talk.
            </h2>
            <p className="mt-6 text-base sm:text-xl lg:text-[26px] font-medium leading-[1.45] text-white/90 max-w-[26em]">
              Whether you run a single neighborhood clinic, a multi-chair salon, or a fitness collective—tell us how your team schedules and we&apos;ll tailor Turno around your workflow.
            </p>
          </div>

          <div className="lg:col-span-7 grove-reveal relative pb-12">
            <form
              onSubmit={handleContactSubmit}
              noValidate
              className="relative rounded-[24px] bg-[#f7f3ea] text-[#1d1b3a] p-6 sm:p-9 lg:p-10 shadow-soft"
            >
              {formError && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl bg-rose-100 border border-[#a8413e]/30 px-4 py-3 text-xs font-medium text-[#a8413e]"
                >
                  {formError}
                </div>
              )}

              {formSent && (
                <div
                  role="status"
                  className="mb-5 rounded-xl bg-[#a8c3a6]/35 border border-[#123a33]/25 px-4 py-3 text-xs font-semibold text-[#123a33] flex items-center gap-2"
                >
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>
                    Thank you! Your inquiry is ready—our onboarding team will reach out shortly.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-first"
                    className="block text-xs font-semibold text-[#123a33] mb-1.5"
                  >
                    First name *
                  </label>
                  <input
                    id="contact-first"
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Aarav"
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-[#1d1b3a] border border-black/10 focus:outline-none focus:ring-2 focus:ring-[#123a33]/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-last"
                    className="block text-xs font-semibold text-[#123a33] mb-1.5"
                  >
                    Last name
                  </label>
                  <input
                    id="contact-last"
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Sharma"
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-[#1d1b3a] border border-black/10 focus:outline-none focus:ring-2 focus:ring-[#123a33]/30"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold text-[#123a33] mb-1.5"
                  >
                    Email *
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="team@clinic.com"
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-[#1d1b3a] border border-black/10 focus:outline-none focus:ring-2 focus:ring-[#123a33]/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-phone"
                    className="block text-xs font-semibold text-[#123a33] mb-1.5"
                  >
                    Phone number
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-[#1d1b3a] border border-black/10 focus:outline-none focus:ring-2 focus:ring-[#123a33]/30"
                  />
                </div>
              </div>

              <div className="mt-4 pb-6">
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-[#123a33] mb-1.5"
                >
                  Message *
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us about your clinics, chairs, branches, or queue needs..."
                  className="w-full rounded-xl bg-white px-4 py-3 text-sm text-[#1d1b3a] border border-black/10 focus:outline-none focus:ring-2 focus:ring-[#123a33]/30 resize-none"
                />
              </div>

              {/* Overlapping Pine Spinning Submit Badge matching right: 15%, bottom: -30% */}
              <div className="absolute right-[8%] sm:right-[12%] -bottom-14 z-10">
                <SpinBadge
                  type="submit"
                  text="send message"
                  bgColor="#123a33"
                  textColor="#ffffff"
                  size="md"
                  ariaLabel="Send message to Turno team"
                />
              </div>
            </form>
          </div>
        </div>

        {/* 2. Staggered 2-Column Offer Cards Grid */}
        <div id="services" className="pt-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7 sm:gap-9 lg:gap-11 md:pb-32">
            {OFFER_CARDS.map((card) => (
              <article
                key={card.num}
                style={{ backgroundColor: card.bg, color: card.ink }}
                className={`offer-card-item relative rounded-[28px] sm:rounded-[36px] min-h-[340px] sm:min-h-[400px] p-8 sm:p-11 lg:p-12 shadow-soft overflow-hidden flex flex-col justify-between ${
                  card.staggerOffset
                    ? 'md:translate-y-20 lg:translate-y-32'
                    : ''
                }`}
              >
                {/* Giant Translucent Number Watermark */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none font-serif-display font-medium text-[clamp(130px,18vw,240px)] leading-[0.75] opacity-[0.08] absolute -top-2 right-6 tabular-nums"
                >
                  {card.num}
                </div>

                <div className="relative z-10 max-w-md">
                  <h3 className="font-serif-display font-medium text-[clamp(40px,4.5vw,78px)] leading-[0.98] tracking-[-0.01em]">
                    {card.title}
                  </h3>
                  <p className="mt-5 text-sm sm:text-base leading-relaxed opacity-90 max-w-[36ch]">
                    {card.description}
                  </p>
                </div>

                <div className="relative z-10 mt-8 flex items-center justify-between gap-4">
                  <Link
                    href={business?"/business/apply":"/signup"}
                    className="group inline-flex items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
                  >
                    <span className="font-hand text-2xl sm:text-3xl leading-none">
                      Learn more
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-current/35 transition-transform duration-200 group-hover:translate-x-1"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* 3. Editorial Testimonials Slider */}
        <div
          id="reviews"
          aria-roledescription="carousel"
          aria-label="Client testimonials"
          className="pt-8 sm:pt-12"
        >
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-8">
            <button
              type="button"
              aria-label="Previous testimonial"
              onClick={() =>
                setSlideIdx(
                  (prev) => (prev - 1 + TESTIMONIALS.length) % TESTIMONIALS.length,
                )
              }
              className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </button>

            <div ref={slideContentRef} className="text-center px-2 sm:px-6 max-w-4xl mx-auto">
              <div className="text-xs font-mono tracking-widest text-white/60 mb-5 tabular-nums">
                {slideIdx + 1} of {TESTIMONIALS.length}
              </div>

              <blockquote className="font-serif-display font-normal text-[clamp(24px,3.2vw,52px)] leading-[1.24] text-white">
                &ldquo;{currentStory.quote}&rdquo;
              </blockquote>

              <div className="mt-7 font-hand text-2xl sm:text-3xl text-[#e5d7a2]">
                {currentStory.author}
              </div>
            </div>

            <button
              type="button"
              aria-label="Next testimonial"
              onClick={() =>
                setSlideIdx((prev) => (prev + 1) % TESTIMONIALS.length)
              }
              className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ArrowRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          {/* Pagination Dots + Pause/Play */}
          <div className="mt-10 flex items-center justify-center gap-4">
            <div className="flex items-center gap-2.5">
              {TESTIMONIALS.map((item, idx) => (
                <button
                  key={item.author}
                  type="button"
                  aria-label={`Go to testimonial ${idx + 1}`}
                  aria-current={idx === slideIdx ? 'true' : undefined}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-2.5 w-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === slideIdx
                      ? 'bg-[#e5d7a2] scale-125'
                      : 'bg-white/25 hover:bg-white/50'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              aria-label={
                paused ? 'Play testimonial rotation' : 'Pause testimonial rotation'
              }
              aria-pressed={paused}
              onClick={() => setPaused((p) => !p)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              {paused ? (
                <Play aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <Pause aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

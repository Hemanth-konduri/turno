'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Pause,
  Play,
  Menu,
  X,
  Plus,
} from 'lucide-react';
import { ensureGsapRegistered, gsap } from '@/lib/gsap';
import { SignOut } from '../auth/SignOut';

export const photos = {
  salon: '/images/salon.webp',
  hospital: '/images/hero-doctor.jpg',
  gym: '/images/hero-gym.jpg',
};
const slides = [
  {
    key: 'salon',
    label: 'Hair & beauty',
    alt: 'A stylist finishing soft waves in a sunlit salon',
  },
  {
    key: 'hospital',
    label: 'Clinics',
    alt: 'Doctor in a bright clinic',
  },
  {
    key: 'gym',
    label: 'Fitness studios',
    alt: 'Instructor in a Pilates studio',
  },
] as const;

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="tn-brand" aria-label="Turno home">
      <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <ellipse
            key={a}
            cx="20"
            cy="10.6"
            rx="5.6"
            ry="10"
            transform={'rotate(' + a + ' 20 20)'}
            fill="currentColor"
          />
        ))}
        <circle cx="20" cy="20" r="4" fill="#fffbf6" />
      </svg>
      turno
    </Link>
  );
}

export function Masthead({
  business = false,
  signedIn = false,
  account = false,
  login = '/login',
  signup = '/signup',
  home = '/',
  children,
}: {
  business?: boolean;
  signedIn?: boolean;
  account?: boolean;
  login?: string;
  signup?: string;
  home?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const links = business
    ? [
        ['For customers', '/'],
        ['Industries', '#industries'],
        ['Business tools', '#tools'],
        ['Application status', '/business/status'],
      ]
    : [
        ['Explore', home + 'explore'],
        ['Track queue', home + 'queue'],
        ['Features', home + '#how-it-works'],
        ['For business', home + 'business'],
      ];
  return (
    <header
      className="tn-header"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <PageMotion />
      <div className="tn-wrap tn-bar">
        <Brand href={home} />
        <nav id="tn-nav" aria-label="Main" data-open={open}>
          {links.map(([text, url]) => (
            <Link key={text} href={url} onClick={() => setOpen(false)}>
              {text}
              {text === 'For business' && <ArrowUpRight size={15} />}
            </Link>
          ))}
          {!signedIn && !account && (
            <Link
              className="tn-mobile"
              href={business ? '/business/login' : login}
            >
              Sign in
            </Link>
          )}
        </nav>
        <div className="tn-actions">
          {children ||
            (account ? (
              <Link href="/account" className="tn-btn">
                My account
              </Link>
            ) : signedIn ? (
              <>
                <Link href="/account" className="tn-btn">
                  My account
                </Link>
                <SignOut scope="customer" />
              </>
            ) : (
              <>
                <Link
                  className="tn-login"
                  href={business ? '/business/login' : login}
                >
                  Sign in
                </Link>
                <Link
                  className="tn-btn"
                  href={business ? '/business/apply' : signup}
                >
                  {business ? 'List your business' : 'Get started'}{' '}
                  <ArrowUpRight size={16} />
                </Link>
              </>
            ))}
          <button
            className="tn-mobile"
            aria-label="Toggle menu"
            aria-expanded={open}
            aria-controls="tn-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Gallery() {
  const initial = 0;
  const [index, setIndex] = useState(initial);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [hover, setHover] = useState(false);
  const [visible, setVisible] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const position = useRef({ value: initial });
  const target = useRef(initial);
  const drag = useRef<{
    x: number;
    start: number;
    id: number;
    distance: number;
  } | null>(null);
  const move = useRef<(amount: number) => void>(() => {});

  useEffect(() => {
    const el = stage.current!;
    const cards = Array.from(el.querySelectorAll<HTMLElement>('.reel-card'));
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const pos = position.current;
    const mobile = matchMedia('(max-width: 760px)');
    const paint = () => {
      cards.forEach((card, i) => {
        // Wrap out of sight. The centre and both neighbours remain mounted during a drag.
        const offset = gsap.utils.wrap(-3, 3, i - pos.value);
        const d = Math.abs(offset);
        card.style.visibility = d >= 1.5 ? 'hidden' : 'visible';
        card.style.opacity = String(gsap.utils.clamp(0, 1, (1.5 - d) * 2));
        card.style.zIndex = String(100 - Math.round(d * 50));
        card.style.transform =
          'translate(-50%,-50%) translate(' +
          gsap.utils.clamp(-1, 1, offset) * (mobile.matches ? 25 : 101) +
          '%,' +
          Math.min(d * d, 3) * 8 +
          '%) rotate(' +
          offset * (mobile.matches ? 9 : 4) +
          'deg) scale(' +
          (1 - Math.min(d, 1) * (mobile.matches ? 0.19 : 0.09)) +
          ')';
        card.style.setProperty('--shift', -offset * 6 + '%');
        card.style.setProperty('--shade', String(Math.min(d, 1) * 0.22));
      });
    };
    const settle = (amount: number) => {
      target.current += amount;
      const next = gsap.utils.wrap(0, 6, target.current);
      setIndex(next);
      gsap.killTweensOf(pos);
      if (media.matches) {
        pos.value = target.current;
        paint();
        return;
      }
      gsap.to(pos, {
        value: target.current,
        duration: amount ? 0.96 : 0.5,
        ease: 'power3.out',
        onUpdate: paint,
      });
    };
    move.current = settle;
    const sync = () => {
      setReduced(media.matches);
      if (media.matches) settle(0);
    };
    sync();
    paint();
    mobile.addEventListener('change', paint);
    media.addEventListener('change', sync);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.22 },
    );
    observer.observe(el);
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || drag.current) return;
      gsap.killTweensOf(pos);
      drag.current = {
        x: e.clientX,
        start: pos.value,
        id: e.pointerId,
        distance: 0,
      };
    };
    const pan = (e: PointerEvent) => {
      const gesture = drag.current;
      if (!gesture || e.pointerId !== gesture.id) return;
      const distance = e.clientX - gesture.x;
      if (Math.abs(distance) < 6 && !gesture.distance) return;
      if (!gesture.distance) {
        el.setPointerCapture(e.pointerId);
        setPaused(true);
      }
      gesture.distance = distance;
      if (!media.matches) {
        pos.value =
          gesture.start -
          gsap.utils.clamp(-1, 1, distance / cards[0].offsetWidth);
        paint();
      }
    };
    const end = (e: PointerEvent) => {
      const gesture = drag.current;
      if (!gesture || gesture.id !== e.pointerId) return;
      drag.current = null;
      settle(
        e.type === 'pointerup' &&
          Math.abs(gesture.distance) > Math.min(60, cards[0].offsetWidth * 0.14)
          ? -Math.sign(gesture.distance)
          : 0,
      );
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', pan);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      mobile.removeEventListener('change', paint);
      observer.disconnect();
      media.removeEventListener('change', sync);
      gsap.killTweensOf(pos);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', pan);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [initial]);

  const timer = useRef<gsap.core.Tween | null>(null);
  useEffect(() => {
    const tween = gsap.fromTo(
      clock.current,
      { scaleX: 0 },
      {
        scaleX: 1,
        duration: 6.5,
        ease: 'none',
        paused: true,
        onComplete: () => move.current(1),
      },
    );
    timer.current = tween;
    return () => {
      tween.kill();
    };
  }, [index]);
  useEffect(() => {
    timer.current?.paused(paused || hover || !visible || reduced);
  }, [index, paused, hover, visible, reduced]);
  function step(n: number) {
    setPaused(true);
    move.current(n);
  }
  return (
    <div
      className="reel"
      role="region"
      aria-label="Services"
      aria-roledescription="carousel"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setPaused(true);
      }}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          step(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div className="reel-stage" ref={stage}>
        {[...slides, ...slides].map((slide, i) => {
          const active = i === index;
          const direction = (i - index + 6) % 6 === 1 ? 1 : -1;
          const caption = (
            <>
              <span className="reel-title">
                <span>{slide.label}</span>
              </span>
              <ArrowUpRight />
            </>
          );
          return (
            <div
              className="reel-card"
              key={i}
              data-active={active}
              aria-hidden={!active}
            >
              <div className="reel-photo">
                <img
                  draggable={false}
                  src={photos[slide.key]}
                  alt={active ? slide.alt : ''}
                  fetchPriority={active ? 'high' : 'auto'}
                />
              </div>
              {active ? (
                <Link
                  draggable={false}
                  href={'/explore?category=' + slide.key}
                  className="reel-caption"
                >
                  {caption}
                </Link>
              ) : (
                <button
                  tabIndex={-1}
                  className="reel-caption"
                  onClick={() => step(direction)}
                >
                  {caption}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="reel-bar">
        <button aria-label="Previous service" onClick={() => step(-1)}>
          <ArrowLeft />
        </button>
        <span aria-live={paused ? 'polite' : 'off'}>
          <span className="sr-only">{slides[index % 3].label} </span>0
          {(index % 3) + 1}
        </span>
        <span className="reel-time">
          <span ref={clock} />
        </span>
        <span>03</span>
        <button aria-label="Next service" onClick={() => step(1)}>
          <ArrowRight />
        </button>
        {!reduced && (
          <button
            aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
      </div>
    </div>
  );
}

export function Hero({ children }: { children: ReactNode }) {
  return (
    <section className="tn-feature">
      <div className="tn-wrap">
        <h1>
          <span className="line-cut">
            <span>Make time for</span>
          </span>{' '}
          <span className="line-cut">
            <em>yourself.</em>
          </span>
        </h1>
        {children}
      </div>
      <Gallery />
    </section>
  );
}

export function Questions({ items }: { items: string[][] }) {
  return (
    <section className="tn-wrap tn-questions" data-section>
      <h2>
        Common <em>questions</em>
      </h2>
      <div>
        {items.map(([question, answer]) => (
          <details key={question}>
            <summary>
              {question}
              <Plus aria-hidden="true" />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function EndLinks() {
  return (
    <footer className="tn-wrap tn-footer">
      <Brand />
      <Link href="/explore">Explore</Link>
      <Link href="/queue">Track queue</Link>
      <Link href="/business">For business</Link>
      <Link href="/business/login">Business sign in</Link>
    </footer>
  );
}

export function Closing() {
  return (
    <>
      <Questions
        items={[
          [
            'Can I look around before signing in?',
            'Yes. Browse the directory and compare places first. Sign in when you’re ready to book.',
          ],
          [
            'How do I change an appointment?',
            'Open Appointments in your account. Select the visit to see the available rescheduling or cancellation options.',
          ],
          [
            'What if I lose my queue token?',
            'Choose Track queue and enter the phone number you used at check-in. Verify the code to recover your active pass.',
          ],
        ]}
      />
      <EndLinks />
    </>
  );
}
export function PageMotion() {
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const page = root.current?.closest('.tn');
    if (!page) return;
    ensureGsapRegistered();
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const rise = page.querySelectorAll(
        '[data-rise], .tn-QueueLookupClient form',
      );
      if (rise.length)
        gsap.from(rise, {
          y: 20,
          opacity: 0,
          stagger: 0.075,
          duration: 0.78,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
        });

      const reel = page.querySelector('.reel');
      if (reel || page.classList.contains('operator')) {
        gsap.from(page.querySelectorAll('.line-cut > *'), {
          yPercent: 105,
          rotate: 4,
          transformOrigin: 'left bottom',
          duration: 1.05,
          stagger: 0.11,
          ease: 'power4.out',
          clearProps: 'transform',
        });
      }
      if (reel) {
        gsap.from(reel, {
          y: 70,
          opacity: 0,
          duration: 1.15,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
        gsap.to(page.querySelectorAll('.reel-photo'), {
          yPercent: 9,
          ease: 'none',
          scrollTrigger: {
            trigger: reel,
            start: 'top 42%',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }
      page.querySelectorAll('.tn-window').forEach((frame) => {
        const img = frame.querySelector('img');
        if (img)
          gsap.fromTo(
            img,
            { yPercent: -5 },
            {
              yPercent: 5,
              ease: 'none',
              scrollTrigger: {
                trigger: frame,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.65,
              },
            },
          );
      });
      const band = page.querySelector('.operator-band > div');
      if (band) {
        gsap.from(page.querySelector('.operator-scene'), {
          clipPath: 'inset(0 0 100% 0)',
          duration: 1.05,
          ease: 'power3.inOut',
          clearProps: 'clipPath',
        });
        gsap.from(page.querySelectorAll('.operator-schedule>div'), {
          opacity: 0,
          y: 18,
          stagger: 0.09,
          delay: 0.65,
          duration: 0.6,
          clearProps: 'opacity,transform',
        });
        gsap.fromTo(
          band,
          { xPercent: -2 },
          {
            xPercent: -20,
            ease: 'none',
            scrollTrigger: {
              trigger: band.parentElement,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.65,
            },
          },
        );
        page.querySelectorAll('.operator-steps li').forEach((item) =>
          gsap.from(item, {
            x: 30,
            opacity: 0.3,
            scrollTrigger: {
              trigger: item,
              start: 'top 92%',
              end: 'center 68%',
              scrub: 0.45,
            },
          }),
        );
      }
      page
        .querySelectorAll(
          '[data-section]:not([hidden]), #booking-checkout-form > div > section',
        )
        .forEach((el) =>
          gsap.from(el, {
            y: 32,
            duration: 0.85,
            ease: 'power3.out',
            clearProps: 'transform',
            scrollTrigger: { trigger: el, start: 'top 95%', once: true },
          }),
        );
    });
    return () => mm.revert();
  }, []);
  return <span hidden ref={root} />;
}

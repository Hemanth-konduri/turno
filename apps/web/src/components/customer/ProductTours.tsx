'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  Users,
  Activity,
  MapPin,
  RefreshCw,
  Scissors,
  Globe,
  ListOrdered,
  LayoutDashboard,
  Dumbbell,
  Heart,
  ChevronRight,
} from 'lucide-react';
import { ensureGsapRegistered, gsap } from '@/lib/gsap';
import { useSmoothScroll } from '../providers/SmoothScrollProvider';

function useTourMotion() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = root.current!;
    ensureGsapRegistered();
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const select = (selector: string) =>
        host.querySelectorAll<HTMLElement>(selector);
      select('.chapter').forEach((scene: HTMLElement) => {
        const q = gsap.utils.selector(scene);
        const tl = gsap.timeline({
          scrollTrigger: { trigger: scene, start: 'top 83%', once: true },
          defaults: { ease: 'power3.out' },
        });
        tl.from(q('.tour-copy > *'), {
          y: 34,
          opacity: 0,
          stagger: 0.085,
          duration: 0.78,
          clearProps: 'transform,opacity',
        })
          .from(
            q('.exhibit'),
            {
              rotationY: -15,
              rotationX: 9,
              scale: 0.88,
              y: 45,
              opacity: 0,
              duration: 1,
              clearProps: 'transform,opacity',
            },
            0.08,
          )
          .from(
            q('[data-pop]'),
            {
              y: 24,
              scale: 0.93,
              opacity: 0,
              stagger: 0.09,
              duration: 0.68,
              ease: 'back.out(1.35)',
              clearProps: 'transform,opacity',
            },
            0.36,
          );
        const path = scene.querySelector('.ink-path');
        if (path)
          gsap.fromTo(
            path,
            { strokeDashoffset: 1 },
            {
              strokeDashoffset: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: scene,
                start: 'top 92%',
                end: 'bottom 50%',
                scrub: 0.5,
              },
            },
          );
        const float = q('.tour-float');
        if (float.length)
          gsap.fromTo(
            float,
            { yPercent: 18, rotation: -4 },
            {
              yPercent: -20,
              rotation: 3,
              ease: 'none',
              scrollTrigger: {
                trigger: scene,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.8,
              },
            },
          );
      });
      select('.biz-sheet+ .biz-sheet').forEach((sheet: HTMLElement) => {
        gsap.to(sheet.previousElementSibling!, {
          scale: 0.94,
          transformOrigin: '50% 0%',
          ease: 'none',
          scrollTrigger: {
            trigger: sheet,
            start: 'top 85%',
            end: 'top 18%',
            scrub: 0.3,
          },
        });
      });
      select('[data-total]').forEach((el: HTMLElement) => {
        const total = Number(el.dataset.total);
        gsap.fromTo(
          el,
          { textContent: 0 },
          {
            textContent: total,
            snap: { textContent: 1 },
            duration: 1.5,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 90%', once: true },
          },
        );
      });
    });
    return () => mm.revert();
  }, []);
  return root;
}

function useChange(value: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(
      el,
      { y: 7, opacity: 0.2 },
      {
        y: 0,
        opacity: 1,
        duration: 0.4,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
      },
    );
    return () => {
      tween.revert();
    };
  }, [value]);
  return ref;
}

function Booking() {
  const [slot, choose] = useState(1);
  const times = ['10:30', '12:15', '14:00'];
  const ref = useChange(slot);
  return (
    <div className="tour-stage">
      <div className="exhibit booking-example">
        <div className="tour-venue">
          <img src="/images/salon.webp" alt="" />
          <div>
            <b>Studio Alba</b>
            <small>
              <MapPin />
              Indiranagar · Bengaluru
            </small>
          </div>
        </div>
        <div className="tour-row" data-pop>
          <Scissors /> Cut &amp; style <b>₹850</b>
        </div>
        <div className="tour-days" data-pop>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => (
            <span key={i}>
              {day}
              <b>{12 + i}</b>
            </span>
          ))}
        </div>
        <div className="tour-choice" data-pop>
          {times.map((time, i) => (
            <button
              type="button"
              key={time}
              aria-pressed={slot === i}
              onClick={() => choose(i)}
            >
              {time}
            </button>
          ))}
        </div>
      </div>
      <div className="tour-float">
        <div ref={ref} aria-live="polite">
          <CalendarDays />
          Wed 14 · {times[slot]}
        </div>
      </div>
    </div>
  );
}

function Queue() {
  const [ahead, advance] = useState(2);
  const ref = useChange(ahead);
  return (
    <div className="tour-stage">
      <div className="exhibit queue-example">
        <div className="queue-top">
          <span>
            <i /> Live queue
          </span>
          <b>Willow Clinic</b>
        </div>
        <small>Your token</small>
        <strong>A18</strong>
        <div className="queue-dots" data-pop>
          {[16, 17, 18].map((n, i) => (
            <span key={n} data-past={i < 2 - ahead}>
              {i < 2 - ahead ? <Check /> : 'A' + n}
            </span>
          ))}
        </div>
        <div ref={ref} aria-live="polite">
          {ahead === 0
            ? 'It’s your turn'
            : ahead === 1
              ? '1 person ahead'
              : '2 people ahead'}
        </div>
        <button type="button" onClick={() => advance(ahead ? ahead - 1 : 2)}>
          {ahead ? 'Advance the demo' : 'Replay'}
          {ahead ? <ArrowRight /> : <RefreshCw />}
        </button>
      </div>
    </div>
  );
}

function Family() {
  const [person, choose] = useState(1);
  const ref = useChange(person);
  const names = ['Myself', 'Mira', 'Arun'];
  return (
    <div className="tour-stage">
      <div className="exhibit family-example">
        <b>Who’s visiting?</b>
        {names.map((name, i) => (
          <button
            type="button"
            key={name}
            data-pop
            aria-pressed={i === person}
            onClick={() => choose(i)}
          >
            <span>{name[0]}</span>
            {name}
            <i>{i === person && <Check />}</i>
          </button>
        ))}
      </div>
      <div className="tour-float">
        <div ref={ref} aria-live="polite">
          <Heart />
          Checkup for {person === 0 ? 'me' : names[person]}
        </div>
      </div>
    </div>
  );
}

function Fitness() {
  const [session, choose] = useState(0);
  const ref = useChange(session);
  return (
    <div className="tour-stage">
      <div className="exhibit fitness-example">
        <div className="tour-pass">
          <small>
            <Dumbbell />
            Forma Studio
          </small>
          <b>Monthly unlimited</b>
          <span>Active membership</span>
        </div>
        <div className="tour-row">
          Wednesday <small>Class timetable</small>
        </div>
        {['Morning Pilates', 'Slow flow yoga'].map((x, i) => (
          <button
            type="button"
            key={x}
            data-pop
            aria-pressed={session === i}
            onClick={() => choose(i)}
          >
            <time>{i ? '17:30' : '08:00'}</time>
            {x}
            <ChevronRight />
          </button>
        ))}
      </div>
      <div className="tour-float">
        <div ref={ref} aria-live="polite">
          <Clock3 />
          {session ? '60 min · 5 spots left' : '45 min · 3 spots left'}
        </div>
      </div>
    </div>
  );
}

const features = [
  {
    key: 'book',
    label: 'Appointments',
    icon: CalendarDays,
    first: 'An opening that',
    last: 'fits your day.',
    description:
      'Compare nearby places, check prices and pick a specialist. Choose an open time to book. If plans change, check your appointment for rescheduling options.',
    hint: 'Try another time',
    action: 'Find a service',
    href: '/explore',
    visual: Booking,
  },
  {
    key: 'line',
    label: 'Live queues',
    icon: ListOrdered,
    first: 'Your queue,',
    last: 'in your pocket.',
    description:
      'Enter the token from your visit to see how many people are ahead. Lost your pass? Recover it with the phone number you used at check-in.',
    hint: 'Watch the line move',
    action: 'Track my turn',
    href: '/queue',
    visual: Queue,
  },
  {
    key: 'family',
    label: 'Family profiles',
    icon: Users,
    first: 'One account for',
    last: 'the whole family.',
    description:
      'Save a family member’s details once. Choose their name at checkout and see their appointment alongside yours in your account.',
    hint: 'Switch the visitor',
    action: 'Open my account',
    href: '/account',
    visual: Family,
  },
  {
    key: 'classes',
    label: 'Fitness',
    icon: Activity,
    first: 'Find a class.',
    last: 'Keep your rhythm.',
    description:
      'Browse studio plans and class times. Check availability before reserving a place, then find your membership and upcoming sessions together in your account.',
    hint: 'Compare class times',
    action: 'Explore fitness',
    href: '/explore?category=gym',
    visual: Fitness,
  },
];

export function FeatureLinks() {
  const { scrollTo } = useSmoothScroll();
  return (
    <nav
      id="how-it-works"
      className="tour-jump"
      aria-label="Explore customer features"
    >
      {features.map(({ key, label, icon: Icon }) => (
        <a
          key={key}
          href={'#tour-' + key}
          onClick={(e) => {
            e.preventDefault();
            scrollTo('#tour-' + key);
          }}
        >
          <Icon />
          {label}
        </a>
      ))}
    </nav>
  );
}
export function CustomerTour() {
  const root = useTourMotion();
  return (
    <div className="customer-tour" ref={root}>
      {features.map(
        (
          {
            key,
            label,
            first,
            last,
            description,
            action,
            href,
            visual: Visual,
            hint,
          },
          i,
        ) => (
          <section
            key={key}
            id={'tour-' + key}
            className={'chapter chapter-' + key}
          >
            <div className="tn-wrap">
              <div className="tour-copy">
                <small>
                  0{i + 1} / {label}
                </small>
                <h2>
                  {first} <em>{last}</em>
                </h2>
                <p>{description}</p>
                <Link href={href} className="tour-link">
                  {action}
                  <ArrowUpRight />
                </Link>
              </div>
              <div className="tour-art">
                <svg
                  className="tour-ink"
                  viewBox="0 0 600 480"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    className="ink-path"
                    pathLength="1"
                    strokeDasharray="1"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    d={
                      [
                        'M-45 384 C 242 410 535 38 175 71 C -99 97 145 526 487 360 S 519 32 460 135 S 615 260 690 202',
                        'M-50 182 C73 14 149 468 475 382 C742 312 428 4 134 140 C-28 215 129 382 202 267 S485 195 650 310',
                        'M-44 325 Q160 19 343 86 C575 157 590 411 470 404 C330 395 270 144 117 161 C-24 178 14 355 179 345 S399 15 650 119',
                        'M-25 138 C125 356 602 30 512 253 S-9 369 105 205 S429 72 662 364',
                      ][i]
                    }
                  />
                </svg>
                <Visual />
                <small className="tour-hint">
                  Interactive example · {hint}
                </small>
              </div>
            </div>
          </section>
        ),
      )}
    </div>
  );
}

function Shop() {
  const [selected, set] = useState(0);
  const ref = useChange(selected);
  return (
    <div className="exhibit shop-example">
      <div className="shop-url">
        <Globe />
        Studio Alba · Booking page
      </div>
      <div className="shop-banner">
        <b>Studio Alba</b>
        <small>Hair & beauty</small>
      </div>
      {['Cut & style', 'Colour consultation'].map((name, i) => (
        <button
          key={name}
          type="button"
          data-pop
          aria-pressed={selected === i}
          onClick={() => set(i)}
        >
          {name}
          <span>{i ? '₹450' : '₹850'}</span>
          <ChevronRight />
        </button>
      ))}
      <div className="shop-next" ref={ref} aria-live="polite">
        <Clock3 />{' '}
        {selected
          ? '30 min · Next opening at 15:00'
          : '45 min · Next opening at 12:15'}
      </div>
    </div>
  );
}

function Board() {
  const [step, advance] = useState(0);
  const ref = useChange(step);
  return (
    <div className="exhibit board-example">
      <div className="board-display">
        <small>Now serving</small>
        <div ref={ref} aria-live="polite">
          <b>A{16 + step}</b>
        </div>
        <div className="board-line">
          {[17, 18, 19].map((n) => (
            <span key={n} data-pop data-done={n <= 16 + step}>
              {n <= 16 + step ? <Check /> : 'A' + n}
            </span>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => advance((step + 1) % 4)}>
        {step === 3 ? 'Restart example' : 'Preview next turn'}
        <ArrowRight />
      </button>
    </div>
  );
}

function Workspace() {
  return (
    <div className="exhibit workspace-example">
      <div className="tour-row">
        <LayoutDashboard />
        Business workspace
      </div>
      <b>Willow Clinic</b>
      <small>Today’s overview</small>
      <div className="metric-row">
        {['Appointments', 'Waiting', 'Completed'].map((label, i) => (
          <div key={label} data-pop>
            <b data-total={[24, 5, 12][i]}>{[24, 5, 12][i]}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

const benefits = [
  {
    label: 'Online storefront',
    title: 'A booking page you can share.',
    text: 'Send clients straight to your services, prices and available times. They can choose a provider and book even when your reception desk is closed.',
    hint: 'Select a service to see its next opening',
    visual: Shop,
  },
  {
    label: 'Walk-in queues',
    title: 'Give the waiting room a shared view.',
    text: 'Display the current turn on a waiting-room screen. Visitors can also check their own place by phone, so your team can spend less time answering “Am I next?”',
    hint: 'See how the display changes between visits',
    visual: Board,
  },
  {
    label: 'Daily overview',
    title: 'See the day at a glance.',
    text: 'Sign in with a passkey to check today’s appointments, people waiting and completed visits. Use those counts to decide when reception needs an extra hand.',
    hint: 'Sample counts from a clinic workspace',
    visual: Workspace,
  },
];

export function BusinessTour() {
  const root = useTourMotion();
  return (
    <div className="business-tour" id="tools" ref={root}>
      <div className="tn-wrap">
        <div className="business-intro">
          <small>Inside Turno</small>
          <h2>From the first click to the front desk.</h2>
        </div>
        {benefits.map(({ label, title, text, hint, visual: Visual }, i) => (
          <section className={'chapter biz-sheet sheet-' + i} key={label}>
            <div className="tour-copy">
              <small>
                0{i + 1} / {label}
              </small>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
            <div className="biz-art">
              <Visual />
              <small className="tour-hint">Example · {hint}</small>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

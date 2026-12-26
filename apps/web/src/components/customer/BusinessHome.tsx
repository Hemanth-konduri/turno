'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  ArrowUpRight,
  ArrowUp,
  CalendarDays,
  Check,
  ChevronRight,
  Dumbbell,
  MapPin,
  Menu,
  Plus,
  Scissors,
  Stethoscope,
  Users,
  ChartNoAxesCombined,
  ListOrdered,
  Store,
  CalendarCheck2,
  X,
  Search,
  Building2,
} from 'lucide-react';
import { ensureGsapRegistered } from '@/lib/gsap';
import { formatMoney } from './types';
import './BusinessHome.css';

export type PublicPlan = {
  code: string;
  name: string;
  priceMinor: number;
  currency: string;
  billingInterval: 'month' | 'year';
  limits: {
    branches?: number;
    providers?: number;
    bookings_per_month?: number;
  };
  commissionBps: number;
};
const industries = [
  {
    name: 'Salons & beauty',
    icon: Scissors,
    img: '/images/salon.webp',
    title: 'Make every chair count.',
    text: 'Let clients choose a stylist and book treatments together. See which chairs are available before you take a walk-in.',
    benefits: [
      'Stylist shifts and chair assignments',
      'Service packages and billing',
      'Walk-ins alongside online appointments',
    ],
  },
  {
    name: 'Clinics & hospitals',
    icon: Stethoscope,
    img: '/images/hero-doctor.jpg',
    title: 'Keep reception and doctors in sync.',
    text: 'Give patients a choice of doctors and times. Reception can check them in and share a queue pass as they arrive.',
    benefits: [
      'Doctor schedules and availability',
      'Patient records and consultations',
      'Live queue tracking for patients',
    ],
  },
  {
    name: 'Gyms & fitness',
    icon: Dumbbell,
    img: '/images/hero-gym.jpg',
    title: 'From first class to renewal.',
    text: 'Set up memberships, plan classes around your trainers and check members in with a QR pass.',
    benefits: [
      'Membership renewals and freezes',
      'Class capacity and waitlists',
      'Attendance and trainer reports',
    ],
  },
];
const tools = [
  {
    name: 'Bookings',
    icon: CalendarDays,
    detail:
      'See who’s coming in and when. Keep your online bookings and front-desk appointments on the same calendar.',
    title: 'Today’s appointments',
    rows: [
      ['09:00', 'Hair styling', 'Completed'],
      ['10:30', 'Haircut', 'In progress'],
      ['11:30', 'Hair colour', 'Booked'],
    ],
  },
  {
    name: 'Live queues',
    icon: ListOrdered,
    detail:
      'Register walk-ins and call the next person. Customers can follow their place in line from their phones.',
    title: 'Reception queue',
    rows: [
      ['A21', 'Consultation', 'In session'],
      ['A22', 'Follow-up', 'Called'],
      ['A23', 'Consultation', 'Waiting'],
    ],
  },
  {
    name: 'Team schedules',
    icon: Users,
    detail:
      'Assign shifts, block time off and see which team members are available at each branch.',
    title: 'Team availability',
    rows: [
      ['Mira', '09:00 – 17:00', 'On shift'],
      ['Dev', '10:00 – 18:00', 'On shift'],
      ['Ana', '14:00 – 20:00', 'Later today'],
    ],
  },
  {
    name: 'Reports',
    icon: ChartNoAxesCombined,
    detail:
      'Review visits, attendance and sales across your locations. Use the results to plan staffing and opening hours.',
    title: 'Branch overview',
    rows: [
      ['North', '42 visits', '₹21,400'],
      ['West', '31 visits', '₹16,200'],
      ['East', '25 visits', '₹12,800'],
    ],
  },
];
const steps = [
  [
    'Verify your email',
    'Use an email you can access to create or verify the owner account.',
  ],
  [
    'Submit your details',
    'Add your business, branch address and registration document for review.',
  ],
  [
    'Activate your workspace',
    'After approval, open the invitation, register a passkey and set up your team and services.',
  ],
];
const faq = [
  [
    'Can I use Turno for multiple locations?',
    'Yes. Choose a plan with enough branches, then assign staff and services to each location. You can switch branches in the workspace.',
  ],
  [
    'Can I still accept walk-ins?',
    'Yes. Reception can register a walk-in and issue a queue token. Customers can use the token to check their position and estimated wait.',
  ],
  [
    'What do I need to apply?',
    'You’ll need a verified email, business and branch details, and a registration document in PDF format. Choose the category that best describes your services.',
  ],
  [
    'How do I correct an application?',
    'Open Application status with your verified account. You can read the reviewer’s request, update the requested information and resubmit.',
  ],
  [
    'How do I sign in after approval?',
    'Open the activation invitation first and register a passkey. Then use Business login with your work email, workspace ID and passkey.',
  ],
];
function Logo() {
  return (
    <a
      href="/business"
      className="bh-logo"
      aria-label="Turno for business home"
    >
      <i />
      turno<span>Business</span>
    </a>
  );
}
function Apply({ label = 'List your business' }: { label?: string }) {
  return (
    <a className="bh-action" href="/business/apply">
      {label}
      <ArrowRight size={18} />
    </a>
  );
}
function Industry() {
  const [index, set] = useState(0);
  const item = industries[index];
  return (
    <section id="industries" className="bh-wrap bh-section bh-rise">
      <div className="bh-center">
        <small>Industries</small>
        <h2>Built for the way you work.</h2>
      </div>
      <div role="group" aria-label="Business type" className="bh-tabs">
        {industries.map(({ name, icon: Icon }, i) => (
          <button key={name} aria-pressed={index === i} onClick={() => set(i)}>
            <Icon size={18} />
            {name}
          </button>
        ))}
      </div>
      <div className="bh-industry" key={item.name}>
        <img src={item.img} alt="" loading="lazy" />
        <div aria-live="polite">
          <h3>{item.title}</h3>
          <p>{item.text}</p>
          <ul>
            {item.benefits.map((b) => (
              <li key={b}>
                <Check size={17} />
                {b}
              </li>
            ))}
          </ul>
          <a className="bh-text" href="/business/apply">
            Start your application <ArrowUpRight size={17} />
          </a>
        </div>
      </div>
    </section>
  );
}
function Workspace() {
  const [index, set] = useState(0);
  const selected = tools[index];
  return (
    <section className="bh-work" id="tools">
      <div className="bh-wrap bh-section bh-rise">
        <div>
          <small>Workspace tour</small>
          <h2>Your day at a glance.</h2>
          <div role="group" aria-label="Workspace tools">
            {tools.map(({ name, icon: Icon, detail }, i) => (
              <button
                className="bh-tool"
                key={name}
                aria-pressed={index === i}
                onClick={() => set(i)}
              >
                <Icon size={22} />
                <span>
                  {name}
                  {index === i && <span>{detail}</span>}
                </span>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        </div>
        <div className="bh-monitor">
          <div className="bh-top">
            <span>
              <i />
              <i />
              <i />
            </span>
            Workspace preview
          </div>
          <div className="bh-display" key={index} aria-live="polite">
            <div className="bh-display-title">
              <selected.icon />
              {selected.title}
            </div>
            {selected.rows.map(([time, service, status], i) => (
              <div key={time} className="bh-row">
                <span>{time}</span>
                <strong>{service}</strong>
                <b>{status}</b>
                {index === 3 && <i style={{ width: [95, 73, 54][i] + '%' }} />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
function Pricing({ plans }: { plans: PublicPlan[] | null }) {
  const [branches, setBranches] = useState(1);
  return (
    <section className="bh-wrap bh-section bh-rise" id="pricing">
      <div className="bh-center">
        <small>Plans and pricing</small>
        <h2>Room for your next branch.</h2>
        <p>Compare locations, team size and monthly booking limits.</p>
      </div>
      {plans?.length ? (
        <>
          <div className="bh-tabs" role="group" aria-label="Number of branches">
            {[1, 2, 6].map((n, i) => (
              <button
                aria-pressed={n === branches}
                key={n}
                onClick={() => setBranches(n)}
              >
                {['One branch', '2+ branches', '6+ branches'][i]}
              </button>
            ))}
          </div>
          <div className="bh-prices">
            {plans.map((p) => {
              const custom = p.code === 'enterprise' && p.priceMinor === 0;
              const limits = p.limits;
              const fits =
                limits.branches == null || limits.branches >= branches;
              return (
                <article key={p.code} className={fits ? '' : 'bh-limited'}>
                  <h3>{p.name}</h3>
                  <div className="bh-price">
                    {custom ? 'Custom' : formatMoney(p.priceMinor, p.currency)}
                    {!custom && <span> / {p.billingInterval}</span>}
                  </div>
                  <ul>
                    {(
                      [
                        ['branches', 'branch', 'branches'],
                        ['providers', 'provider', 'providers'],
                        [
                          'bookings_per_month',
                          'booking / month',
                          'bookings / month',
                        ],
                      ] as const
                    ).map(([key, single, plural]) => {
                      const n = limits[key];
                      return (
                        <li key={key}>
                          <Check size={15} />
                          {n == null
                            ? 'Custom ' + plural
                            : n.toLocaleString('en-IN') +
                              ' ' +
                              (n === 1 ? single : plural)}
                        </li>
                      );
                    })}
                    <li>
                      <Check size={15} />
                      {p.commissionBps / 100}% marketplace commission
                    </li>
                  </ul>
                  {fits ? (
                    <a href="/business/apply" className="bh-text">
                      Apply for Turno <ArrowRight size={16} />
                    </a>
                  ) : (
                    <span className="bh-note">Below your branch count</span>
                  )}
                </article>
              );
            })}
          </div>
          <p className="bh-fine">
            Applying starts a business review. It won’t purchase a subscription.
          </p>
        </>
      ) : (
        <div className="bh-unavailable">
          <p>
            {plans
              ? 'No plans are currently listed.'
              : 'Pricing is temporarily unavailable.'}
          </p>
          <button onClick={() => location.reload()}>Refresh pricing</button>
        </div>
      )}
    </section>
  );
}
export function BusinessHome({ plans }: { plans: PublicPlan[] | null }) {
  const root = useRef<HTMLDivElement>(null);
  const [menu, toggle] = useState(false);
  useEffect(() => {
    const gsap = ensureGsapRegistered(),
      media = gsap.matchMedia();
    const ctx = gsap.context(() => {
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.bh-enter', {
          opacity: 0,
          y: 20,
          duration: 0.75,
          stagger: 0.09,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
        root.current
          ?.querySelectorAll('.bh-rise')
          .forEach((el) =>
            gsap.from(el, {
              y: 42,
              duration: 0.8,
              ease: 'power3.out',
              scrollTrigger: { trigger: el, start: 'top 95%', once: true },
            }),
          );
      });
    }, root);
    return () => {
      media.revert();
      ctx.revert();
    };
  }, []);
  return (
    <div className="bh" ref={root} id="top">
      <header
        onKeyDown={(e) => {
          if (e.key === 'Escape') toggle(false);
        }}
      >
        <div className="bh-wide bh-nav">
          <Logo />
          <nav
            id="biz-nav"
            className={menu ? 'bh-open' : ''}
            onClick={() => toggle(false)}
          >
            <a href="#industries">Industries</a>
            <a href="#tools">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQs</a>
            <a href="/">
              For customers <ArrowUpRight size={15} />
            </a>
          </nav>
          <div>
            <a href="/business/login">Log in</a>
            <Apply label="Get started" />
            <button
              className="bh-menu"
              aria-expanded={menu}
              aria-controls="biz-nav"
              aria-label="Menu"
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="bh-wide bh-hero">
          <div className="bh-copy">
            <small className="bh-enter">Turno for business</small>
            <h1 className="bh-enter">
              More bookings.
              <br />
              <em>Less busywork.</em>
            </h1>
            <p className="bh-enter">
              Manage online bookings, walk-ins and staff schedules from one
              workspace for your salon, clinic or gym.
            </p>
            <div className="bh-actions bh-enter">
              <Apply />
              <a href="#tools">
                See how it works <ArrowRight size={17} />
              </a>
            </div>
            <a className="bh-status" href="/business/status">
              Already applied? <strong>Check your status</strong>
            </a>
          </div>
          <div className="bh-image">
            <Image
              src="/images/business-owner.png"
              alt="Salon owner holding her tablet"
              fill
              priority
              sizes="(max-width: 800px) 94vw, 43vw"
            />
            <div className="bh-alert bh-enter">
              <i>
                <CalendarCheck2 />
              </i>
              <span>
                <strong>Booking confirmed</strong>
                <span>Hair styling · 11:30 am</span>
              </span>
              <Check size={17} />
            </div>
          </div>
        </section>
        <Industry />
        <Workspace />
        <section className="bh-wrap bh-section bh-duo bh-rise" id="marketplace">
          <div className="bh-market">
            <div className="bh-listing">
              <div>
                <Search size={17} />
                Hair styling <MapPin size={17} />
                Nearby
              </div>
              <img src="/images/salon.webp" alt="" loading="lazy" />
              <strong>Muse Hair Studio</strong>
              <span>Sample listing · Salon</span>
            </div>
            <span className="bh-badge">
              <Check size={18} />
              Appointment booked
            </span>
          </div>
          <div>
            <small>Turno marketplace</small>
            <h2>Get discovered locally.</h2>
            <p>
              Show customers what you offer, what it costs and when you’re
              available. They can choose a service and book from your public
              profile.
            </p>
            <a className="bh-text" href="/explore">
              Explore the marketplace <ArrowUpRight size={17} />
            </a>
          </div>
        </section>
        <section className="bh-wide bh-branches bh-rise" id="branches">
          <div>
            <small>Multi-branch management</small>
            <h2>One team across locations.</h2>
            <p>
              Keep opening hours, staff and services specific to each branch.
              Switch locations to see the right schedule and queue.
            </p>
            <a href="#pricing">
              Compare branch limits <ArrowRight size={17} />
            </a>
          </div>
          <div className="bh-map" aria-hidden="true">
            <span>
              <Building2 />
              Turno
            </span>
            <span>
              <Store />
              North branch
            </span>
            <span>
              <Store />
              South branch
            </span>
            <span>
              <Store />
              West branch
            </span>
          </div>
        </section>
        <Pricing plans={plans} />
        <section className="bh-start" id="how-it-works">
          <div className="bh-wrap bh-section bh-rise">
            <small>Getting started</small>
            <h2>From application to opening day.</h2>
            <ol>
              {steps.map(([title, desc], i) => (
                <li key={title}>
                  <b>0{i + 1}</b>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </li>
              ))}
            </ol>
            <a className="bh-text" href="/business/status">
              Track your application <ArrowRight size={18} />
            </a>
          </div>
        </section>
        <section className="bh-wrap bh-section bh-faq bh-rise" id="faq">
          <div>
            <small>Business FAQs</small>
            <h2>Good to know.</h2>
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={20} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="bh-wide bh-final bh-rise">
          <h2>Ready for your next booking?</h2>
          <div className="bh-actions">
            <Apply />
            <a href="/business/login">
              Business login <ArrowUpRight size={18} />
            </a>
          </div>
        </section>
      </main>
      <footer>
        <div className="bh-wrap">
          <div className="bh-links">
            <div>
              <Logo />
              <p>
                Bookings, queues and people.
                <br />
                All in one place.
              </p>
            </div>
            <nav>
              <strong>Product</strong>
              <a href="#industries">Industries</a>
              <a href="#tools">Features</a>
              <a href="#marketplace">Marketplace</a>
              <a href="#pricing">Pricing</a>
            </nav>
            <nav>
              <strong>Workspace</strong>
              <a href="/business/apply">List your business</a>
              <a href="/business/status">Application status</a>
              <a href="/business/login">Business login</a>
            </nav>
            <nav>
              <strong>Explore</strong>
              <a href="/">Customer home</a>
              <a href="/explore">Find services</a>
              <a href="#faq">FAQs</a>
            </nav>
          </div>
          <div className="bh-bottom">
            © {new Date().getFullYear()} Turno
            <a href="#top">
              Back to top <ArrowUp size={16} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

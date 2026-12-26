'use client';
import { useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Dumbbell,
  Plus,
  Scissors,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import './LandingEnd.css';

const examples = [
  {
    name: 'Salon',
    icon: Scissors,
    copy: 'Coordinate stylists, chairs and walk-ins alongside online bookings.',
    rows: [
      ['Hair styling', 'Mira · Chair 2'],
      ['Haircut', 'Dev · Chair 1'],
      ['Hair colour', 'Mira · Chair 2'],
    ],
  },
  {
    name: 'Clinic',
    icon: Stethoscope,
    copy: 'Manage doctor schedules, patient appointments and the live reception queue.',
    rows: [
      ['Consultation', 'Dr Rao · Room 1'],
      ['Follow-up', 'Dr Sen · Room 2'],
      ['Eye exam', 'Dr Shah · Room 3'],
    ],
  },
  {
    name: 'Gym',
    icon: Dumbbell,
    copy: 'Plan group classes, assign trainers and manage memberships and QR check-ins.',
    rows: [
      ['Yoga', 'Asha · Studio A'],
      ['Personal training', 'Ravi · Gym floor'],
      ['Cycling', 'Tara · Studio B'],
    ],
  },
];
export function BusinessInvite() {
  const [active, select] = useState(0);
  const example = examples[active];
  return (
    <section
      id="for-business"
      aria-labelledby="business-title"
      className="tr-wrap tr-reveal le-invite"
    >
      <div className="le-pitch">
        <small>Turno for business</small>
        <h2 id="business-title">
          Your day,
          <br />
          on schedule.
        </h2>
        <p>{example.copy}</p>
        <div
          className="le-switch"
          role="group"
          aria-label="Preview a business schedule"
        >
          {examples.map(({ name, icon: Icon }, i) => (
            <button
              key={name}
              aria-pressed={i === active}
              onClick={() => select(i)}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </div>
        <a className="tr-blue" href="/business">
          Explore Turno for business <ArrowRight size={18} />
        </a>
      </div>
      <div className="le-plan">
        <div className="le-plan-head">
          <span>
            <CalendarDays size={20} />
            Today’s schedule
          </span>
          <b>Preview</b>
        </div>
        <div key={example.name} className="le-plan-items" aria-live="polite">
          {example.rows.map(([title, detail], i) => (
            <div key={title} className="le-slot">
              <time>{['09:00', '10:30', '11:30'][i]}</time>
              <div>
                <span>
                  <strong>{title}</strong>
                  <span>{detail}</span>
                </span>
                <b>{['Completed', 'In progress', 'Booked'][i]}</b>
              </div>
            </div>
          ))}
        </div>
        <div className="le-saved">
          <Check size={17} /> Schedule updated
        </div>
      </div>
    </section>
  );
}

const answers = [
  [
    'Do I need an account to browse?',
    'You can explore businesses and compare services without signing in. Sign in when you’re ready to book.',
    'Explore services',
    '/explore',
  ],
  [
    'How do I reschedule or cancel a booking?',
    'Open your account and select an upcoming appointment. The available changes depend on the business’s cancellation policy and how soon your appointment starts.',
    'My bookings',
    '/account',
  ],
  [
    'How do I track my turn?',
    'Scan the QR code from reception or open your queue link. Your pass shows the current token, how many people are ahead and your estimated wait. It updates every 10 seconds.',
    'Track my turn',
    '/queue',
  ],
  [
    'What if I lose my queue pass?',
    'Open the queue page and enter the phone number you used at reception. Verify the code sent to your phone to recover your active pass.',
    'Recover my queue pass',
    '/queue',
  ],
  [
    'Where can I find my gym QR code?',
    'Sign in to the account linked to your gym membership. Open your active membership and select Show check-in QR. If the code expires, refresh it before scanning.',
    'Open my account',
    '/account',
  ],
  [
    'How do I list my business on Turno?',
    'Verify your email, complete the application and attach your registration document. You can track the review and respond to requests for corrections from the application status page.',
    'Start an application',
    '/business/apply',
  ],
];
export function GoodToKnow({ account }: { account: () => void }) {
  const [search, change] = useState(''),
    [expanded, expand] = useState('');
  const results = answers.filter((a) =>
    search
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) => a.slice(0, 3).join(' ').toLowerCase().includes(word)),
  );
  return (
    <section
      id="faq"
      className="tr-wrap tr-reveal le-faq"
      aria-labelledby="faq-title"
    >
      <div className="le-intro">
        <small>Frequently asked questions</small>
        <h2 id="faq-title">Good to know.</h2>
        <div className="le-search">
          <Search size={19} />
          <input
            aria-label="Search questions"
            placeholder="Search questions"
            value={search}
            onChange={(e) => change(e.target.value)}
          />
          {search && (
            <button aria-label="Clear search" onClick={() => change('')}>
              <X size={18} />
            </button>
          )}
        </div>
      </div>
      <div className="le-answers">
        {results.map((item) => {
          const [question, answer, label, url] = item;
          const open = expanded === question,
            id = 'faq-answer-' + answers.indexOf(item);
          return (
            <div key={question} className="le-question">
              <h3>
                <button
                  aria-expanded={open}
                  aria-controls={id}
                  onClick={() => expand(open ? '' : question)}
                >
                  {question}
                  <Plus size={19} />
                </button>
              </h3>
              <div id={id} className="le-answer" aria-hidden={!open}>
                <div>
                  <p>{answer}</p>
                  {url === '/account' ? (
                    <button tabIndex={open ? 0 : -1} onClick={account}>
                      {label}
                      <ChevronRight size={16} />
                    </button>
                  ) : (
                    <a tabIndex={open ? 0 : -1} href={url}>
                      {label}
                      <ChevronRight size={16} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {!results.length && (
          <div className="le-none">
            <p role="status">
              No matching questions. Try “booking”, “queue” or “gym”.
            </p>
            <button onClick={() => change('')}>Show all questions</button>
          </div>
        )}
      </div>
    </section>
  );
}
const groups: [string, ...[string, string][]][] = [
  [
    'Discover',
    ['All services', '/explore'],
    ['Salons & beauty', '/explore?category=salon'],
    ['Clinics & hospitals', '/explore?category=hospital'],
    ['Gyms & fitness', '/explore?category=gym'],
  ],
  [
    'For customers',
    ['My account', '/account'],
    ['Track my turn', '/queue'],
    ['Account preview', '#benefits'],
    ['FAQs', '#faq'],
  ],
  [
    'For businesses',
    ['Business overview', '/business'],
    ['List your business', '/business/apply'],
    ['Application status', '/business/status'],
    ['Business login', '/business/login'],
  ],
];
export function LandingFooter({ account }: { account: () => void }) {
  return (
    <footer className="le-footer">
      <div className="tr-wrap">
        <div className="le-columns">
          <div>
            <a href="/" aria-label="Turno home" className="tr-brand">
              <i />
              turno
            </a>
            <p>Book a visit. Follow your turn.</p>
            <a className="le-directory" href="/explore">
              Find a place <ArrowUpRight size={17} />
            </a>
          </div>
          {groups.map(([title, ...links]) => (
            <nav key={title} aria-label={title}>
              <strong>{title}</strong>
              {links.map(([name, url]) =>
                url === '/account' ? (
                  <button key={name} onClick={account}>
                    {name}
                  </button>
                ) : (
                  <a key={name} href={url}>
                    {name}
                  </a>
                ),
              )}
            </nav>
          ))}
        </div>
        <div className="le-bottom">
          <span>© {new Date().getFullYear()} Turno</span>
          <a href="#top">
            Back to top <ArrowUp size={16} />
          </a>
        </div>
      </div>
    </footer>
  );
}

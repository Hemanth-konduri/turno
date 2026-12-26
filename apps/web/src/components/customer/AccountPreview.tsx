'use client';
import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  ArrowLeft,
  BatteryFull,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  CreditCard,
  History,
  MapPin,
  Pause,
  Play,
  QrCode,
  Signal,
  Wifi,
} from 'lucide-react';
import './AccountPreview.css';

const screens = [
  {
    name: 'Appointments',
    icon: CalendarDays,
    detail:
      'Check your next visit and change the time when the business allows it.',
  },
  {
    name: 'Visit history',
    icon: History,
    detail: 'Open a past appointment to see the service, date and amount.',
  },
  {
    name: 'Memberships',
    icon: CreditCard,
    detail: 'Check your gym plan, home branch and membership dates.',
  },
  {
    name: 'QR passes',
    icon: QrCode,
    detail: 'Show your temporary QR pass at reception to check in.',
  },
];
const visits = [
  ['Hair styling', 'Muse Hair Studio', '12 Jun', '₹850', 'salon'],
  ['Consultation', 'Oak Family Clinic', '05 Jun', '₹500', 'hospital'],
  ['Personal training', 'Pulse Fitness', '28 May', '₹650', 'gym'],
];
function Appointment({ stop }: { stop: () => void }) {
  const [editing, edit] = useState(false),
    [time, setTime] = useState('10:30 am');
  return (
    <div className="ap-paper">
      <div className="ap-photo">
        <span>
          <Check size={13} />
          Confirmed
        </span>
      </div>
      <div className="ap-body">
        <strong>Hair styling</strong>
        <span className="ap-muted">Muse Hair Studio</span>
        <div className="ap-info">
          <CalendarDays />
          Tue, 23 Jun · {time}
        </div>
        {!editing && (
          <div className="ap-info">
            <MapPin />
            Indiranagar, Bengaluru
          </div>
        )}
        {editing ? (
          <div className="ap-times">
            {['10:30 am', '1:00 pm', '4:15 pm'].map((slot) => (
              <button
                key={slot}
                aria-pressed={slot === time}
                onClick={() => {
                  setTime(slot);
                  edit(false);
                }}
              >
                {slot}
              </button>
            ))}
          </div>
        ) : null}
        <button
          className="ap-action"
          onClick={() => {
            stop();
            edit(!editing);
          }}
        >
          {editing ? 'Keep current time' : 'Reschedule'}
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
function Visits({ stop }: { stop: () => void }) {
  const [picked, pick] = useState(0);
  return (
    <div className="ap-visits">
      {visits.map(([name, business, date, fee, kind], i) => (
        <div className="ap-paper" key={name}>
          <button
            aria-expanded={picked === i}
            onClick={() => {
              stop();
              pick(picked === i ? -1 : i);
            }}
          >
            <i className={'ap-thumb ' + kind} />
            <span>
              <strong>{name}</strong>
              <span className="ap-muted">
                {date} · {business}
              </span>
            </span>
            <ChevronRight size={16} />
          </button>
          {i === picked && (
            <div className="ap-receipt">
              <Check size={14} />
              Completed <b>{fee}</b>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
function Membership({ go }: { go: (i: number) => void }) {
  return (
    <>
      <div className="ap-plan">
        <span>Pulse Fitness</span>
        <strong>All access</strong>
        <span>Monthly membership</span>
        <b>
          <Check size={13} />
          Active
        </b>
      </div>
      <div className="ap-body ap-paper">
        <div className="ap-info">
          <MapPin />
          Koramangala
        </div>
        <div className="ap-info">
          <CalendarDays />1 Jun – 30 Jun
        </div>
        <button className="ap-action" onClick={() => go(3)}>
          <QrCode />
          Show QR pass
        </button>
      </div>
    </>
  );
}
function Pass({ go }: { go: (i: number) => void }) {
  return (
    <div className="ap-paper ap-pass">
      <strong>Pulse Fitness</strong>
      <span className="ap-muted">Member check-in</span>
      <QRCodeSVG
        size={140}
        value="TURNO-DEMO-ONLY-NOT-A-MEMBERSHIP"
        title="Sample QR code, not valid for entry"
      />
      <span className="ap-info">
        <Clock3 />
        Demo only · Not valid for entry
      </span>
      <button className="ap-action" onClick={() => go(2)}>
        Hide pass
      </button>
    </div>
  );
}
export function AccountPreview({
  signedIn,
  login,
}: {
  signedIn: boolean;
  login: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [index, set] = useState(0),
    [visible, see] = useState(false),
    [playing, play] = useState(false);
  const screen = screens[index];
  function go(i: number) {
    play(false);
    set((i + screens.length) % screens.length);
  }
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const preference = () => play(!motion.matches);
    preference();
    motion.addEventListener('change', preference);
    let showing = false;
    const sync = () => see(showing && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        showing = entry.intersectionRatio >= 0.45;
        sync();
      },
      { threshold: [0, 0.45] },
    );
    observer.observe(panel.current!);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', preference);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  useEffect(() => {
    if (!visible || !playing) return;
    const timer = setTimeout(() => set((n) => (n + 1) % screens.length), 5000);
    return () => clearTimeout(timer);
  }, [index, visible, playing]);
  return (
    <section
      id="benefits"
      className="tr-wrap tr-reveal ap"
      aria-labelledby="ap-title"
    >
      <div className="ap-intro">
        <small>Your account</small>
        <h2 id="ap-title">
          Every visit, <br />
          in one place.
        </h2>
      </div>
      <div
        className="ap-menu"
        role="group"
        aria-label="Choose an account preview"
      >
        {screens.map(({ name, icon: Icon, detail }, i) => (
          <button key={name} aria-pressed={index === i} onClick={() => go(i)}>
            <i>
              <Icon size={22} />
            </i>
            <span>
              <strong>{name}</strong>
              {index === i && <span>{detail}</span>}
            </span>
            <ChevronRight size={20} />
          </button>
        ))}
      </div>
      <div className="ap-stage" ref={panel}>
        <div
          className="ap-device"
          role="group"
          aria-label="Interactive sample account"
          onFocus={() => play(false)}
        >
          <div className="ap-status">
            9:41
            <i />
            <Signal size={13} />
            <Wifi size={14} />
            <BatteryFull size={17} />
          </div>
          <div className="ap-bar">
            <span className="tr-brand">
              <i />
              turno
            </span>
            <span>Preview</span>
          </div>
          <div key={index} className="ap-screen">
            <h3>{screen.name}</h3>
            {index === 0 ? (
              <Appointment stop={() => play(false)} />
            ) : index === 1 ? (
              <Visits stop={() => play(false)} />
            ) : index === 2 ? (
              <Membership go={go} />
            ) : (
              <Pass go={go} />
            )}
          </div>
          <div className="ap-dock">
            {screens.map(({ name, icon: Icon }, i) => (
              <button
                key={name}
                aria-label={'Preview ' + name}
                aria-pressed={index === i}
                onClick={() => go(i)}
              >
                <Icon size={19} />
              </button>
            ))}
          </div>
        </div>
        <div className="ap-controls">
          <button aria-label="Previous screen" onClick={() => go(index - 1)}>
            <ArrowLeft size={17} />
          </button>
          <button onClick={() => play(!playing)}>
            {playing ? <Pause size={15} /> : <Play size={15} />}{' '}
            {playing ? 'Pause' : 'Play'} preview
          </button>
          <button aria-label="Next screen" onClick={() => go(index + 1)}>
            <ArrowRight size={17} />
          </button>
        </div>
      </div>
      <div className="ap-link">
        {signedIn ? (
          <a className="tr-blue" href="/account">
            Open my account <ArrowRight size={18} />
          </a>
        ) : (
          <button className="tr-blue" onClick={login}>
            Open my account <ArrowRight size={18} />
          </button>
        )}
      </div>
    </section>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Check,
  Clock3,
  ListOrdered,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  SkipForward,
  Users,
} from 'lucide-react';
import './QueuePreview.css';

const tokens = ['A21', 'A22', 'A23', 'A24'];
const last = tokens.length - 1;
const interval = 3600;

export function QueuePreview() {
  const panel = useRef<HTMLDivElement>(null);
  const [index, advance] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, pause] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [manual, playManually] = useState(false);
  const ahead = last - index;
  const called = index === last;
  const playing = !paused && !called && (!reduced || manual);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    function motion() {
      setReduced(media.matches);
      playManually(false);
    }
    motion();
    media.addEventListener('change', motion);
    let onScreen = false;
    function sync() {
      setVisible(onScreen && !document.hidden);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.intersectionRatio >= 0.45;
        sync();
      },
      { threshold: [0, 0.45] },
    );
    observer.observe(panel.current!);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = window.setTimeout(
      () => advance((n) => Math.min(n + 1, last)),
      interval,
    );
    return () => window.clearTimeout(timer);
  }, [playing, visible, index]);

  function toggle() {
    if (playing) {
      pause(true);
      return;
    }
    if (called) advance(0);
    playManually(true);
    pause(false);
  }
  const Control = called ? RotateCcw : playing ? Pause : Play;
  const Status = called ? BellRing : index === last - 1 ? Clock3 : ListOrdered;
  const status = called
    ? 'It’s your turn!'
    : ahead === 1
      ? 'You’re next'
      : 'Waiting in line';
  return (
    <section
      className="tr-wrap tr-reveal queue-preview"
      aria-labelledby="queue-heading"
    >
      <div className="qp-copy">
        <div className="qp-label">
          <span />
          Live queues
        </div>
        <h2 id="queue-heading">
          Know when it’s <br />
          your turn.
        </h2>
        <p>
          Follow your place in line from your phone. Your queue pass updates
          automatically every 10 seconds.
        </p>
        <ul>
          <li>
            <QrCode />
            Scan the QR code or open your queue link.
          </li>
          <li>
            <Users />
            See who’s being served and how long you might wait.
          </li>
          <li>
            <BellRing />
            Head to the desk when your pass says it’s your turn.
          </li>
        </ul>
        <a href="/queue" className="tr-blue">
          Track my turn <ArrowRight size={18} />
        </a>
      </div>
      <div
        ref={panel}
        className="qp-panel"
        role="group"
        aria-label="Animated queue example"
      >
        <div className="qp-pass" data-called={called}>
          <div className="qp-top">
            <span>
              <ListOrdered size={18} />
              Queue pass
            </span>
            <span>Demo · Sped up</span>
          </div>
          <div className="qp-token">
            Your token<strong>A24</strong>
          </div>
          <ol className="qp-line" aria-label="Queue progress">
            {tokens.map((token, i) => (
              <li
                key={token}
                aria-current={index === i ? 'step' : undefined}
                data-state={
                  i < index ? 'done' : i === index ? 'current' : 'waiting'
                }
              >
                <span>
                  {i < index ? <Check size={16} strokeWidth={3} /> : null}
                </span>
                {token}
                {i === last ? ' · You' : ''}
              </li>
            ))}
          </ol>
          <div className="qp-stats">
            <div>
              Now serving<strong key={index}>{tokens[index]}</strong>
            </div>
            <div>
              Ahead of you<strong key={index}>{ahead}</strong>
            </div>
            <div>
              Est. wait<strong key={index}>{ahead * 5} min</strong>
            </div>
          </div>
          <div className="qp-update" role="status" aria-atomic="true">
            <Status key={index} size={23} />
            <div>
              <strong>{status}</strong>
              <span>
                {called
                  ? 'Please proceed to the desk.'
                  : ahead === 1
                    ? 'Stay close to the desk.'
                    : ahead + ' people ahead of you.'}
              </span>
            </div>
          </div>
        </div>
        <div className="qp-controls">
          <button onClick={toggle}>
            <Control size={16} />
            {called ? 'Replay demo' : playing ? 'Pause demo' : 'Play demo'}
          </button>
          <button
            disabled={called}
            onClick={() => {
              pause(true);
              advance((n) => Math.min(n + 1, last));
            }}
          >
            Next step <SkipForward size={15} />
          </button>
        </div>
      </div>
    </section>
  );
}

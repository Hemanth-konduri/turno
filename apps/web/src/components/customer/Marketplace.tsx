'use client';
import { useState, useEffect } from 'react';
import { Heart, ArrowLeft } from 'lucide-react';
import { portal } from '@/lib/portal-client';
import './Marketplace.css';

export const categories = {
  salon: 'Salons & beauty',
  hospital: 'Clinics',
  gym: 'Gyms & fitness',
};
export type Category = keyof typeof categories;
export function Photo({
  category,
  url,
}: {
  category: Category;
  url?: string | null;
}) {
  const fallback =
    '/images/' +
    { salon: 'salon.webp', hospital: 'hero-doctor.jpg', gym: 'hero-gym.jpg' }[
      category
    ];
  return (
    <img
      src={url || fallback}
      alt=""
      loading="lazy"
      onError={(e) => {
        if (!e.currentTarget.src.endsWith(fallback))
          e.currentTarget.src = fallback;
      }}
    />
  );
}
export function MarketHeader({
  signed,
  origin = '',
  login = '/login?next=/explore',
  store = false,
}: {
  signed: boolean;
  origin?: string;
  login?: string;
  store?: boolean;
}) {
  return (
    <header className="mk-head mk-wrap">
      <a className="mk-brand" href={origin + (signed ? '/account' : '/')}>
        <i />
        turno
      </a>
      <nav>
        {store && (
          <a href={origin + '/explore'}>
            <ArrowLeft size={16} />
            Explore
          </a>
        )}
        <a href={origin + '/explore?view=saved'}>
          <Heart size={17} />
          Saved
        </a>
        <a className="mk-btn" href={signed ? '/account' : login}>
          {signed ? 'My account' : 'Log in'}
        </a>
      </nav>
    </header>
  );
}
export function useSaved(signed: boolean) {
  const [ids, set] = useState<string[]>([]),
    [pending, busy] = useState(''),
    [error, fail] = useState(''),
    [ready, done] = useState(!signed);
  useEffect(() => {
    if (!signed) return;
    let active = true;
    function read() {
      portal<string[]>('customer', 'me/favourites')
        .then((data) => {
          if (active) {
            set(data);
            done(true);
            fail('');
          }
        })
        .catch(() => {
          if (active) fail('Could not load saved places. Refresh to retry.');
        });
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) read();
    }
    read();
    window.addEventListener('pageshow', restore);
    return () => {
      active = false;
      window.removeEventListener('pageshow', restore);
    };
  }, [signed]);
  async function toggle(id: string) {
    if (!signed) {
      location.assign(
        '/login?next=' +
          encodeURIComponent(location.pathname + location.search),
      );
      return;
    }
    if (!ready || pending) return;
    busy(id);
    fail('');
    const saved = !ids.includes(id);
    try {
      await portal(
        'customer',
        'me/favourites',
        { businessId: id, saved },
        'PUT',
      );
      set(saved ? [id, ...ids] : ids.filter((v) => v !== id));
    } catch {
      fail('Could not update your saved places. Please try again.');
    } finally {
      busy('');
    }
  }
  return { ids, pending, error, ready, toggle };
}
export function Save({
  model,
  id,
  name,
}: {
  model: ReturnType<typeof useSaved>;
  id: string;
  name: string;
}) {
  const saved = model.ids.includes(id);
  return (
    <button
      type="button"
      className="mk-heart"
      aria-label={(saved ? 'Remove from saved: ' : 'Save ') + name}
      aria-pressed={saved}
      disabled={!model.ready || !!model.pending}
      onClick={() => model.toggle(id)}
    >
      <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}

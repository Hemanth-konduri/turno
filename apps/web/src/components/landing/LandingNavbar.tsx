'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { ensureGsapRegistered, ScrollTrigger } from '@/lib/gsap';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';

type NavTheme = 'cream' | 'petal' | 'midnight' | 'forest';

const THEME_STYLES: Record<
  NavTheme,
  {
    bg: string;
    text: string;
    ctaBg: string;
    ctaText: string;
    border: string;
  }
> = {
  cream: {
    bg: 'bg-[#f7f3ea]/95',
    text: 'text-[#3f409e]',
    ctaBg: 'bg-[#3f409e]',
    ctaText: 'text-white',
    border: 'border-[#3f409e]/15',
  },
  petal: {
    bg: 'bg-[#f8e2e5]/95',
    text: 'text-[#3f409e]',
    ctaBg: 'bg-[#3f409e]',
    ctaText: 'text-white',
    border: 'border-[#3f409e]/15',
  },
  midnight: {
    bg: 'bg-[#23214f]/95',
    text: 'text-white',
    ctaBg: 'bg-white',
    ctaText: 'text-[#3f409e]',
    border: 'border-white/15',
  },
  forest: {
    bg: 'bg-[#0d302b]/95',
    text: 'text-white',
    ctaBg: 'bg-white',
    ctaText: 'text-[#123a33]',
    border: 'border-white/15',
  },
};

export function LandingNavbar({business=false}:{business?:boolean}) {
  const { scrollTo } = useSmoothScroll();
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState<NavTheme>('cream');
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    ensureGsapRegistered();

    const updateFromScroll = () => {
      const y = window.scrollY;
      const heroThreshold = window.innerHeight * 1.1;
      setVisible(y > heroThreshold);

      const probeY = 88;
      const themedEls = Array.from(
        document.querySelectorAll<HTMLElement>('[data-nav-theme]'),
      );
      let resolved: NavTheme = 'cream';
      for (const el of themedEls) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > probeY) {
          resolved = (el.getAttribute('data-nav-theme') as NavTheme) || 'cream';
        }
      }
      setTheme(resolved);
    };

    const st = ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: updateFromScroll,
    });
    updateFromScroll();

    return () => {
      st.kill();
    };
  }, []);

  const currentStyle = THEME_STYLES[theme];

  const handleLink = (href: string) => {
    setDrawerOpen(false);
    scrollTo(href);
  };

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[90] focus:rounded-full focus:bg-[#23214f] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-soft"
      >
        Skip to main content
      </a>

      {/* Floating Sticky Pill Header matching site-header */}
      <header
        aria-hidden={!visible}
        className={`fixed top-3.5 left-[var(--page-gutter)] right-[var(--page-gutter)] z-50 flex justify-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible
            ? 'translate-y-0 pointer-events-auto'
            : '-translate-y-[calc(100%+28px)] pointer-events-none'
        }`}
      >
        <div
          className={`w-full max-w-[1720px] rounded-full border backdrop-blur-md shadow-soft transition-colors duration-300 px-5 sm:px-7 lg:px-10 py-3 flex items-center justify-between gap-4 ${currentStyle.bg} ${currentStyle.text} ${currentStyle.border}`}
        >
          {/* Logo Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('#top')}
            className="inline-flex items-baseline gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current rounded-full px-1"
          >
            <span className="font-serif-display text-2xl sm:text-[1.7rem] font-medium tracking-tight leading-none">
              turno
            </span>
            <span className="font-script text-lg sm:text-xl opacity-90 leading-none">
              queue
            </span>
          </button>

          {/* Center Nav Links */}
          <nav
            aria-label="Floating navigation"
            className="hidden md:flex items-center gap-7 text-[15px] font-medium"
          >
            <button
              type="button"
              onClick={() => handleLink('#services')}
              className="opacity-90 hover:opacity-100 hover:scale-[1.06] transition-all cursor-pointer"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleLink('#about')}
              className="opacity-90 hover:opacity-100 hover:scale-[1.06] transition-all cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleLink('#reviews')}
              className="opacity-90 hover:opacity-100 hover:scale-[1.06] transition-all cursor-pointer"
            >
              Stories
            </button>
            {!business && (
              <Link
                href="/explore"
                className="opacity-90 hover:opacity-100 hover:scale-[1.06] transition-all"
              >
                Explore
              </Link>
            )}
            <Link
              href={business?"/business/login":"/login"}
              className="opacity-90 hover:opacity-100 hover:scale-[1.06] transition-all"
            >
              Log in
            </Link>
          </nav>

          {/* Right Handwritten Pill CTA + Mobile Hamburger */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleLink('#contact')}
              className={`hidden md:inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 font-hand text-xl sm:text-2xl leading-none hand-filter-soft transition-transform duration-200 hover:scale-105 cursor-pointer ${currentStyle.ctaBg} ${currentStyle.ctaText}`}
            >
              <span>Get in touch</span>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4 stroke-[2.2]" />
            </button>

            <button
              type="button"
              aria-label={drawerOpen ? 'Close navigation drawer' : 'Open navigation drawer'}
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
              className={`md:hidden flex h-11 w-11 items-center justify-center rounded-full border ${currentStyle.border} cursor-pointer`}
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Fullscreen Midnight Menu Drawer on Mobile */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
          className="fixed inset-0 z-[60] bg-[#23214f] text-white flex flex-col justify-between p-6 sm:p-10"
          style={{
            backgroundImage:
              'radial-gradient(circle at 75% 20%, rgba(106,82,196,0.45), transparent 55%)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-serif-display text-3xl font-medium">
              turno <span className="font-script text-xl">queue</span>
            </span>
            <button
              type="button"
              aria-label="Close mobile menu"
              onClick={() => setDrawerOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <nav className="flex flex-col gap-5 text-4xl font-serif-display">
            <button
              type="button"
              onClick={() => handleLink('#services')}
              className="text-left hover:text-[#f4bdb8] transition-colors"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleLink('#about')}
              className="text-left hover:text-[#f4bdb8] transition-colors"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleLink('#reviews')}
              className="text-left hover:text-[#f4bdb8] transition-colors"
            >
              Stories
            </button>
            <button
              type="button"
              onClick={() => handleLink('#contact')}
              className="text-left hover:text-[#f4bdb8] transition-colors"
            >
              Contact
            </button>
            {!business && (
              <Link
                href="/explore"
                onClick={() => setDrawerOpen(false)}
                className="text-left hover:text-[#f4bdb8] transition-colors"
              >
                Explore businesses
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-3 pt-4 border-t border-white/15">
            <Link
              href={business?"/business/login":"/login"}
              onClick={() => setDrawerOpen(false)}
              className="flex-1 text-center rounded-full border border-white/25 py-3 text-sm font-medium"
            >
              Log in
            </Link>
            <Link
              href={business?"/business/apply":"/signup"}
              onClick={() => setDrawerOpen(false)}
              className="flex-1 text-center rounded-full bg-white text-[#23214f] py-3 text-sm font-semibold"
            >
              {business?"Apply for an account":"Create account"}
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

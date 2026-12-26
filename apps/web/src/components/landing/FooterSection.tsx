'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, X } from 'lucide-react';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';

type LegalDoc = 'terms' | 'privacy' | null;

export function FooterSection({business=false}:{business?:boolean}) {
  const { scrollTo } = useSmoothScroll();
  const [openDoc, setOpenDoc] = useState<LegalDoc>(null);

  return (
    <footer
      data-nav-theme="cream"
      className="bg-[#f7f3ea] px-[var(--page-gutter)] pb-[var(--page-gutter)] pt-2"
    >
      {/* Rounded Indigo Canyon Footer Card */}
      <div className="relative rounded-[28px] sm:rounded-[36px] bg-[#3f409e] text-white overflow-hidden shadow-soft min-h-[430px] sm:min-h-[520px] px-6 sm:px-12 lg:px-14 py-8 sm:py-11 flex flex-col justify-between">
        {/* Red-Rock & Sky Canyon SVG Artwork Backdrop */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 520"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id="footerSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3f409e" />
              <stop offset="55%" stopColor="#5849b4" />
              <stop offset="100%" stopColor="#2f2f80" />
            </linearGradient>
          </defs>
          <rect width="1440" height="520" fill="url(#footerSky)" />
          <path
            d="M0,360 L190,265 L410,330 L640,225 L920,315 L1180,240 L1440,305 L1440,520 L0,520 Z"
            fill="#a5445c"
            fillOpacity="0.45"
          />
          <path
            d="M0,415 Q340,340 720,405 T1440,375 L1440,520 L0,520 Z"
            fill="#23214f"
            fillOpacity="0.72"
          />
        </svg>

        {/* Top Centered Navigation */}
        <nav
          aria-label="Footer navigation"
          className="relative z-10 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-sm sm:text-base font-medium text-white/90"
        >
          <button
            type="button"
            onClick={() => scrollTo('#services')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => scrollTo('#about')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            About us
          </button>
          <button
            type="button"
            onClick={() => scrollTo('#reviews')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Stories
          </button>
          <button
            type="button"
            onClick={() => scrollTo('#contact')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Contact
          </button>
          <Link href={business?"/business/login":"/login"} className="hover:text-white transition-colors">
            Log in
          </Link>
        </nav>

        {/* Center Massive Display Wordmark */}
        <div className="relative z-10 my-8 sm:my-10 text-center select-none overflow-hidden">
          <div className="font-serif-display font-medium text-white text-[clamp(84px,21vw,300px)] leading-[0.8] tracking-[-0.03em]">
            turno
          </div>
        </div>

        {/* Bottom Legal + Auth CTAs */}
        <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-white/80">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setOpenDoc('terms')}
              className="hover:text-white transition-colors cursor-pointer underline-offset-4 hover:underline"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setOpenDoc('privacy')}
              className="hover:text-white transition-colors cursor-pointer underline-offset-4 hover:underline"
            >
              Privacy Policy
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={business?"/business/apply":"/signup"}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/25 transition-colors"
            >
              <span>Create Account</span>
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Cream Meta Row */}
      <div className="mt-5 px-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm text-[#1d1b3a]/60">
        <span>© {new Date().getFullYear()} Turno Platform. All rights reserved.</span>
        <span>Built with Next.js · NestJS · Supabase OTP · Razorpay</span>
      </div>

      {/* Accessible Legal Modal */}
      {openDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-dialog-title"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1d1b3a]/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg rounded-[24px] bg-[#f7f3ea] text-[#1d1b3a] p-6 sm:p-8 shadow-soft border border-black/10">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-black/10">
              <h3
                id="legal-dialog-title"
                className="font-serif-display text-3xl font-medium"
              >
                {openDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
              </h3>
              <button
                type="button"
                aria-label="Close legal notice"
                onClick={() => setOpenDoc(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-black/10 text-[#1d1b3a] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#474568]">
              {openDoc === 'terms'
                ? 'Turno provides multi-tenant appointment scheduling, live QR queue orchestration, and payment reconciliation software for verified clinics, salons, and fitness businesses.'
                : 'Turno processes authentication via salted scrypt credentials and Supabase 6-digit OTPs. Row-level tenant isolation enforces strict separation across business records.'}
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setOpenDoc(null)}
                className="rounded-full bg-[#3f409e] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}

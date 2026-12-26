import { AboutSection } from '@/components/landing/AboutSection';
import { AudienceSwitch } from '@/components/landing/AudienceSwitch';
import { CursorBadge } from '@/components/landing/CursorBadge';
import { FooterSection } from '@/components/landing/FooterSection';
import { GroveSection } from '@/components/landing/GroveSection';
import { HandDrawnFilters } from '@/components/landing/HandDrawnFilters';
import { HeroSection } from '@/components/landing/HeroSection';
import { JourneyStackSection } from '@/components/landing/JourneyStackSection';
import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { NeedsHorizontalSection } from '@/components/landing/NeedsHorizontalSection';
import { PhoneFlowSection } from '@/components/landing/PhoneFlowSection';
import { QueueTicker } from '@/components/landing/QueueTicker';
import type { LandingContent } from '@/components/landing/landing-content';

export function LandingPageView({ content }: { content: LandingContent }) {
  return (
    <div className="min-h-dvh flex flex-col bg-[#f7f3ea] text-[#1d1b3a]">
      <HandDrawnFilters />
      <CursorBadge />
      <LandingNavbar business={content.audience==='business'} />
      <AudienceSwitch audience={content.audience} />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <HeroSection content={content.hero} showBookingSearch={content.audience === 'customer'} />
        <NeedsHorizontalSection content={content.needs} />
        <QueueTicker audience={content.audience} />
        <PhoneFlowSection content={content.flow} />
        <JourneyStackSection content={content.stack} />
        <GroveSection business={content.audience==='business'} />
        <AboutSection />
      </main>
      <FooterSection business={content.audience==='business'} />
    </div>
  );
}

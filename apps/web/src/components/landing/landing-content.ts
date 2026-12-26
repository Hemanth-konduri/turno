export type Audience = 'customer' | 'business';

export interface NeedCard {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  bg: string;
  tilt: string;
  offsetY: string;
  image: string;
  alt: string;
}

export interface StackItem {
  num: string;
  title: string;
  description: string;
  bg: string;
  ink: string;
}

export interface FlowStep {
  label: string;
  title: string;
  body: string;
  big: string;
  sub: string;
  chips: string[];
}

export interface LandingContent {
  audience: Audience;
  hero: { phrases: string[]; word: string; intro: string; cta: string; ctaHref: string };
  needs: { eyebrow: string; title: string; cards: NeedCard[] };
  flow: { eyebrow: string; title: string; steps: FlowStep[] };
  stack: { top: string; bottom: string; badge: string; items: StackItem[] };
}

/* ---------- Customers: people who book, wait and pay ---------- */
export const CUSTOMER: LandingContent = {
  audience: 'customer',
  hero: {
    phrases: ['what you book', 'how you wait', 'every visit', 'your time'],
    word: 'matters.',
    intro:
      'Book an exact slot or join a live QR queue at clinics, salons and gyms near you. See your turn move from anywhere, and skip the crowded waiting room.',
    cta: 'Find a place',
    ctaHref: '/signup',
  },
  needs: {
    eyebrow: 'what is it that',
    title: 'you need?',
    cards: [
      { id: 'doctor', eyebrow: 'BOOK A', title: 'DOCTOR', subtitle: 'Pick an exact slot, or scan a QR to track your live turn', bg: '#4a52b5', tilt: '-1deg', offsetY: '1.5vh', image: '/images/hero-doctor.jpg', alt: 'Patient at a clinic consultation' },
      { id: 'walkin', eyebrow: 'JOIN A', title: 'WALK-IN QUEUE', subtitle: 'Scan, verify with a code and watch your number move', bg: '#a5445c', tilt: '0.8deg', offsetY: '-2vh', image: '/images/phone-specialist.jpg', alt: 'Checking queue status on a phone' },
      { id: 'salon', eyebrow: 'RESERVE A', title: 'SALON CHAIR', subtitle: 'Choose your stylist and service, then arrive right on time', bg: '#3962a4', tilt: '-0.6deg', offsetY: '2.5vh', image: '/images/hero-doctor.jpg', alt: 'Salon guest scheduling' },
      { id: 'gym', eyebrow: 'BOOK A', title: 'GYM SESSION', subtitle: 'Training slots and check-ins without the front-desk line', bg: '#9e4d97', tilt: '1.2deg', offsetY: '-0.5vh', image: '/images/hero-gym.jpg', alt: 'Fitness session booking' },
    ],
  },
  flow: {
    eyebrow: 'how it feels',
    title: 'Four taps. No waiting room.',
    steps: [
      { label: 'Scan', title: 'Scan the QR at the door', body: 'Or pick a slot online beforehand. No app to install and no phone holds.', big: '#24', sub: 'You are in the queue', chips: ['QR check-in', 'No app needed'] },
      { label: 'Verify', title: 'Confirm with a 6-digit code', body: 'A quick one-time code keeps your place yours and keeps queues honest.', big: '482 910', sub: 'Verified in seconds', chips: ['One-time code', 'Takes 5 seconds'] },
      { label: 'Wait', title: 'Watch your turn move', body: 'Your position and wait time update live. Grab a coffee and come back when it is close.', big: '3 ahead', sub: 'About 9 minutes', chips: ['Live updates', 'Alert when near'] },
      { label: 'Pay', title: 'Pay and walk out', body: 'Settle online when you are done. Your receipt arrives instantly.', big: '₹ 600', sub: 'Paid with UPI', chips: ['UPI and cards', 'Instant receipt'] },
    ],
  },
  stack: {
    top: 'show up with',
    bottom: 'calm.',
    badge: 'find a slot',
    items: [
      { num: '01', title: 'Patients', description: 'Skip phone holds and crowded reception rooms. Lock an exact slot or join the live queue from your phone.', bg: '#4a52b5', ink: '#ffffff' },
      { num: '02', title: 'Salon guests', description: 'Pick your stylist, see real availability and get offered an earlier opening if someone cancels.', bg: '#f8e2e5', ink: '#5849b4' },
      { num: '03', title: 'Gym members', description: 'Reserve training sessions, check in with a scan and keep your recurring plans in one place.', bg: '#9e4d97', ink: '#ffffff' },
      { num: '04', title: 'Families', description: 'Book for parents, kids or friends in one flow, and get a reminder before every visit.', bg: '#f5cbd4', ink: '#5849b4' },
    ],
  },
};

/* ---------- Businesses: clinics, salons, gyms ---------- */
export const BUSINESS: LandingContent = {
  audience: 'business',
  hero: {
    phrases: ['your chairs', 'your queue', 'your front desk', 'your day'],
    word: 'flows.',
    intro:
      'Replace chaotic waiting rooms with calm slot scheduling, live QR queues, OTP check-ins and reconciled payments for your clinic, salon or gym.',
    cta: 'Apply for a business account',
    ctaHref: '/business/apply',
  },
  needs: {
    eyebrow: 'what is it that',
    title: 'you run?',
    cards: [
      { id: 'clinic', eyebrow: 'HELP FOR', title: 'MY CLINIC', subtitle: 'Doctors, OPD walk-ins and verified arrivals in one view', bg: '#4a52b5', tilt: '-1deg', offsetY: '1.5vh', image: '/images/hero-doctor.jpg', alt: 'Clinic consultation' },
      { id: 'salon', eyebrow: 'HELP WITH', title: 'MY SALON', subtitle: 'Fill empty chairs from the waitlist when plans change', bg: '#a5445c', tilt: '0.8deg', offsetY: '-2vh', image: '/images/phone-specialist.jpg', alt: 'Salon scheduling' },
      { id: 'gym', eyebrow: 'HELP LEADING', title: 'MY GYM', subtitle: 'Members, trainers and sessions without spreadsheets', bg: '#3962a4', tilt: '-0.6deg', offsetY: '2.5vh', image: '/images/hero-gym.jpg', alt: 'Fitness coach schedule' },
      { id: 'money', eyebrow: 'HELP WITH', title: 'MY PAYMENTS', subtitle: 'Every payment matched to its booking, automatically', bg: '#9e4d97', tilt: '1.2deg', offsetY: '-0.5vh', image: '/images/hero-doctor.jpg', alt: 'Payment reconciliation' },
    ],
  },
  flow: {
    eyebrow: 'how it runs',
    title: 'Set it up once. Run the day calmly.',
    steps: [
      { label: 'Set up', title: 'Add services, staff and hours', body: 'Define slots and walk-in rules per doctor, stylist or trainer, across every branch.', big: '12 slots', sub: 'Today, Dr. Rao', chips: ['Per-staff hours', 'Multi-branch'] },
      { label: 'Check in', title: 'Walk-ins join by QR', body: 'Print one poster. Guests scan, verify with a code and appear in your queue.', big: '#24', sub: 'Verified by code', chips: ['QR poster', 'OTP check-in'] },
      { label: 'Run', title: 'Slots and queue in one view', body: 'Booked visits and walk-ins share one timeline, and cancellations offer the gap to the next guest.', big: '5 waiting', sub: 'Next booked: 10:40', chips: ['Booked + walk-in', 'Auto-fill gaps'] },
      { label: 'Get paid', title: 'Payments reconcile themselves', body: 'Every payment is matched to its booking, with a clean daily summary for your team.', big: '₹ 48,200', sub: 'Settled today', chips: ['Razorpay', 'Daily report'] },
    ],
  },
  stack: {
    top: 'run with',
    bottom: 'control.',
    badge: 'book a demo',
    items: [
      { num: '01', title: 'Clinics & doctors', description: 'Unify pre-booked consultations with walk-ins. Verify patients with one-time codes and keep rooms on schedule.', bg: '#4a52b5', ink: '#ffffff' },
      { num: '02', title: 'Salons & studios', description: 'Match stylist availability, service length and chair turnover. Offer last-minute gaps to waiting guests.', bg: '#f8e2e5', ink: '#5849b4' },
      { num: '03', title: 'Gyms & coaches', description: 'Orchestrate assessments, recovery sessions and recurring check-ins with reconciled payments.', bg: '#9e4d97', ink: '#ffffff' },
      { num: '04', title: 'Multi-branch groups', description: 'One dashboard for every location, with tenant-level separation of staff, records and payouts.', bg: '#f5cbd4', ink: '#5849b4' },
    ],
  },
};

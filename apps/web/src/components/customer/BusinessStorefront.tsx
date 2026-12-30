'use client';
import { RazorpayPayment } from './RazorpayPayment';
import { MarketHeader, Photo, Save, useSaved } from './Marketplace';

import { useEffect, useMemo, useState, useRef } from 'react';
import Link from 'next/link';
import { rememberPlace } from './recent-places';
import type {
  AppointmentDto,
  AvailableSlotDto,
  BusinessPublicProfileDto,
  CouponValidationResult,
  PaymentOrderDto,
} from '@turno/shared';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Dumbbell,
  Mail,
  MapPin,
  Phone,
  Plus,
  Scissors,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Tag,
  Users,
} from 'lucide-react';
import { portal } from '@/lib/portal-client';
import {
  type CustomerDependent,
  type CustomerSessionUser,
  formatIstDateTime,
  formatIstTimeOnly,
  formatMoney,
  todayIstInput,
} from './types';

const CATEGORY_LABEL: Record<
  BusinessPublicProfileDto['categoryCode'],
  { label: string; icon: typeof Stethoscope }
> = {
  hospital: { label: 'Clinic', icon: Stethoscope },
  salon: { label: 'Salon', icon: Scissors },
  gym: { label: 'Fitness', icon: Dumbbell },
};

function buildUpcomingDays(count = 14) {
  const start = todayIstInput();
  const [y, m, d] = start.split('-').map(Number);
  const items: Array<{
    iso: string;
    dayShort: string;
    dateNum: string;
    monthShort: string;
  }> = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    items.push({
      iso: dt.toISOString().slice(0, 10),
      dayShort: dt.toLocaleDateString('en-US', {
        weekday: 'short',
        timeZone: 'UTC',
      }),
      dateNum: dt.toLocaleDateString('en-US', {
        day: '2-digit',
        timeZone: 'UTC',
      }),
      monthShort: dt.toLocaleDateString('en-US', {
        month: 'short',
        timeZone: 'UTC',
      }),
    });
  }
  return items;
}

export function BusinessStorefront({
  business,
  user,
  dependents,
  loginOrigin = '',
  customHostMode = false,
}: {
  business: BusinessPublicProfileDto;
  user: CustomerSessionUser | null;
  dependents: CustomerDependent[];
  loginOrigin?: string;
  customHostMode?: boolean;
}) {
  useEffect(() => {
    if (!customHostMode) rememberPlace(business.id);
  }, [business.id, customHostMode]);
  const savedPlaces = useSaved(!!user);
  const upcomingDays = useMemo(() => buildUpcomingDays(14), []);

  const [branchId, setBranchId] = useState<string>(
    business.branches[0]?.id ?? '',
  );
  const servicesAt = (id: string) =>
    business.services.filter(
      (s) => !s.branchIds?.length || s.branchIds.includes(id),
    );
  const localServices = servicesAt(branchId);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    localServices.slice(0, 1).map((s) => s.id),
  );
  const [providerId, setProviderId] = useState<string>('');
  const [resourceId, setResourceId] = useState<string>('');
  const [date, setDate] = useState<string>(
    upcomingDays[0]?.iso ?? todayIstInput(),
  );
  const [slots, setSlots] = useState<AvailableSlotDto[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlotDto | null>(
    null,
  );

  const preferred = useRef({ time: '', slot: '' });
  const [preferenceNotice, setPreferenceNotice] = useState('');
  useEffect(() => {
    // Only restore non-personal selections. Slots are always fetched again.
    try {
      const params = new URLSearchParams(location.search);
      const draft =
        params.get('resume') === '1'
          ? JSON.parse(
              sessionStorage.getItem('turno-book:' + business.slug) || 'null',
            )
          : null;
      const pref = JSON.parse(
        sessionStorage.getItem('turno-preference') || 'null',
      );
      const requested =
        params.get('branch') && params.get('service')
          ? {
              day: params.get('date'),
              branch: params.get('branch'),
              services: params.get('service')?.split(',') || [],
              provider: params.get('provider') || '',
              time: params.get('time'),
            }
          : null;
      const saved =
        draft?.until > Date.now()
          ? draft
          : (requested ?? (pref?.until > Date.now() ? pref : null));
      if (!saved) return;
      if (
        saved.branch &&
        business.branches.some((b) => b.id === saved.branch)
      ) {
        const services = servicesAt(saved.branch).filter((v) =>
          saved.services.includes(v.id),
        );
        if (services.length) {
          setBranchId(saved.branch);
          setSelectedServiceIds(services.map((v) => v.id));
          setProviderId(saved.provider);
          setResourceId(
            (business.resources ?? []).some(
              (r) => r.id === saved.resource && r.branchId === saved.branch,
            )
              ? saved.resource
              : '',
          );
        }
      }
      if (saved.day && !upcomingDays.some((d) => d.iso === saved.day)) {
        setPreferenceNotice(
          'Your date is outside the booking window. Choose another day.',
        );
        return;
      }
      if (saved.day) setDate(saved.day);
      preferred.current = { time: saved.time || '', slot: saved.slot || '' };
    } catch {
      /* Storage is optional. */
    }
  }, [business.slug]);
  useEffect(() => {
    if (user || customHostMode) return;
    try {
      sessionStorage.setItem(
        'turno-book:' + business.slug,
        JSON.stringify({
          branch: branchId,
          services: selectedServiceIds,
          provider: providerId,
          resource: resourceId,
          day: date,
          slot: selectedSlot?.startsAt,
          until: Date.now() + 1800000,
        }),
      );
    } catch {
      /* Continue without persistent preferences. */
    }
  }, [
    user,
    customHostMode,
    business.slug,
    branchId,
    selectedServiceIds,
    providerId,
    resourceId,
    date,
    selectedSlot,
  ]);

  const [dependentId, setDependentId] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [intakeValues, setIntakeValues] = useState<Record<string, unknown>>({});
  const [paymentMethod, setPaymentMethod] = useState<
    'online' | 'pay_at_location'
  >('online');

  const [couponInput, setCouponInput] = useState('');
  const [couponResult, setCouponResult] =
    useState<CouponValidationResult | null>(null);
  const [couponError, setCouponError] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);

  const attempt = useRef({ key: '', signature: '' });
  const [availabilityVersion, refreshSlots] = useState(0);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<AppointmentDto | null>(null);
  const [pendingOrder, setPendingOrder] = useState<PaymentOrderDto | null>(
    null,
  );
  const [paymentDone, setPaymentDone] = useState(false);

  const [membershipBusyId, setMembershipBusyId] = useState<string | null>(null);
  const [membershipOrder, setMembershipOrder] = useState<{
    planName: string;
    order: PaymentOrderDto;
    paid: boolean;
  } | null>(null);

  useEffect(() => {
    if (confirmedAppointment)
      document
        .getElementById('booking-checkout-form')
        ?.scrollIntoView({ block: 'start' });
  }, [confirmedAppointment]);
  const allowMultiService = business.categoryCode === 'salon';

  const selectedServices = useMemo(
    () => business.services.filter((s) => selectedServiceIds.includes(s.id)),
    [business.services, selectedServiceIds],
  );

  const eligibleProviders = useMemo(() => {
    return business.providers.filter((p) => {
      if (
        branchId &&
        p.branchIds.length > 0 &&
        !p.branchIds.includes(branchId)
      ) {
        return false;
      }
      if (
        business.providerServices &&
        business.providerServices.length > 0 &&
        selectedServiceIds.length > 0
      ) {
        const providerSkills = business.providerServices
          .filter((ps) => ps.providerId === p.id)
          .map((ps) => ps.serviceId);
        if (providerSkills.length > 0) {
          return selectedServiceIds.every((id) => providerSkills.includes(id));
        }
      }
      return true;
    });
  }, [
    business.providers,
    business.providerServices,
    branchId,
    selectedServiceIds,
  ]);

  useEffect(() => {
    if (!eligibleProviders.some((p) => p.id === providerId)) {
      setProviderId(eligibleProviders[0]?.id ?? '');
    }
  }, [eligibleProviders, providerId]);

  const branchResources = useMemo(
    () =>
      (business.resources ?? []).filter(
        (r) => !branchId || r.branchId === branchId,
      ),
    [business.resources, branchId],
  );

  const activeBranch =
    business.branches.find((b) => b.id === branchId) ??
    business.branches[0] ??
    null;

  const activeProvider =
    eligibleProviders.find((p) => p.id === providerId) ?? null;

  const { subtotalMinor, totalMinutes, canPayAtLocation } = useMemo(() => {
    let sum = 0;
    let mins = 0;
    let payLoc = selectedServices.length > 0;
    for (const svc of selectedServices) {
      const override = business.providerServices?.find(
        (ps) => ps.providerId === providerId && ps.serviceId === svc.id,
      );
      sum += override?.priceOverrideMinor ?? svc.priceMinor;
      mins += override?.durationOverrideMinutes ?? svc.durationMinutes;
      if (svc.requiresOnlinePayment || !svc.allowPayAtLocation) {
        payLoc = false;
      }
    }
    return {
      subtotalMinor: sum,
      totalMinutes: mins,
      canPayAtLocation: payLoc,
    };
  }, [selectedServices, business.providerServices, providerId]);

  useEffect(() => {
    if (!canPayAtLocation && paymentMethod === 'pay_at_location') {
      setPaymentMethod('online');
    }
  }, [canPayAtLocation, paymentMethod]);

  useEffect(() => {
    setCouponResult(null);
    setCouponError('');
  }, [subtotalMinor]);

  useEffect(() => {
    if (!providerId || !branchId || selectedServiceIds.length === 0 || !date) {
      setSelectedSlot(null);
      setSlotsLoading(false);
      setSlots([]);
      return;
    }
    let cancelled = false;
    if (!preferred.current.slot && !preferred.current.time)
      setPreferenceNotice((old) => (old.includes('booking window') ? old : ''));
    setSlots([]);
    setSlotsLoading(true);
    setSelectedSlot(null);
    setBookingError('');

    const qs = new URLSearchParams({
      branchId,
      date,
    });
    if (selectedServiceIds.length === 1) {
      qs.set('serviceId', selectedServiceIds[0]);
    } else {
      qs.set('serviceIds', selectedServiceIds.join(','));
    }
    if (resourceId) qs.set('resourceId', resourceId);

    portal<AvailableSlotDto[] | { slots?: AvailableSlotDto[] }>(
      'customer',
      `marketplace/providers/${providerId}/slots?${qs.toString()}`,
    )
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : (res.slots ?? []);
        const available = list.filter(
          (s) => s.available && Date.parse(s.startsAt) > Date.now(),
        );
        setSlots(available);
        const { time, slot } = preferred.current;
        if (slot || time) {
          const match = available.find((s) =>
            slot
              ? s.startsAt === slot
              : new Date(s.startsAt).toLocaleTimeString('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Asia/Kolkata',
                }) === time,
          );
          if (match) setSelectedSlot(match);
          setPreferenceNotice(
            match
              ? 'Your preferred time is selected.'
              : 'That time is unavailable. Choose another slot.',
          );
          preferred.current = { time: '', slot: '' };
        }
      })
      .catch((err) => {
        if (!cancelled) setBookingError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    providerId,
    branchId,
    selectedServiceIds,
    resourceId,
    date,
    availabilityVersion,
  ]);

  const groupedSlots = useMemo(() => {
    const groups: {
      morning: AvailableSlotDto[];
      afternoon: AvailableSlotDto[];
      evening: AvailableSlotDto[];
    } = { morning: [], afternoon: [], evening: [] };
    for (const s of slots) {
      const hourStr = (s.localTime || formatIstTimeOnly(s.startsAt)).split(
        ':',
      )[0];
      const hr = Number(hourStr);
      if (hr < 12) groups.morning.push(s);
      else if (hr < 17) groups.afternoon.push(s);
      else groups.evening.push(s);
    }
    return groups;
  }, [slots]);

  function toggleService(id: string) {
    if (allowMultiService) {
      setSelectedServiceIds((prev) =>
        prev.includes(id)
          ? prev.length > 1
            ? prev.filter((x) => x !== id)
            : prev
          : [...prev, id],
      );
    } else {
      setSelectedServiceIds([id]);
    }
  }

  async function applyCoupon() {
    if (!couponInput.trim() || subtotalMinor <= 0) return;
    setCouponBusy(true);
    setCouponError('');
    try {
      const res = await portal<CouponValidationResult>(
        'customer',
        `marketplace/businesses/${business.slug}/coupons/validate`,
        {
          code: couponInput.trim(),
          subtotalMinor,
          appliesTo: 'appointment',
        },
        'POST',
      );
      setCouponResult(res);
    } catch (err) {
      setCouponResult(null);
      setCouponError((err as Error).message);
    } finally {
      setCouponBusy(false);
    }
  }

  async function submitBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!user) { window.location.assign(loginHref); return; }
    if (bookingBusy || confirmedAppointment) return;
    if (
      slotsLoading ||
      !selectedSlot ||
      !slots.some((s) => s.startsAt === selectedSlot.startsAt) ||
      Date.parse(selectedSlot.startsAt) <= Date.now() ||
      !providerId ||
      !branchId ||
      selectedServiceIds.length === 0
    ) {
      setBookingError(
        'Select a service, specialist, and available time slot first.',
      );
      return;
    }
    setBookingBusy(true);
    setBookingError('');
    try {
      const signature = JSON.stringify([
        business.id,
        branchId,
        providerId,
        selectedServiceIds,
        resourceId,
        selectedSlot.startsAt,
        paymentMethod,
        dependentId,
        reason,
        intakeValues,
      ]);
      if (attempt.current.signature !== signature)
        attempt.current = { signature, key: crypto.randomUUID() };
      const appt = await portal<AppointmentDto>(
        'customer',
        'appointments',
        {
          idempotencyKey: attempt.current.key,
          businessId: business.id,
          branchId,
          providerId,
          ...(selectedServiceIds.length === 1
            ? { serviceId: selectedServiceIds[0] }
            : { serviceIds: selectedServiceIds }),
          resourceId: resourceId || undefined,
          startsAt: selectedSlot.startsAt,
          paymentMethod:
            subtotalMinor === 0 ? 'pay_at_location' : paymentMethod,
          dependentId: dependentId || undefined,
          reason: reason.trim() || undefined,
          intake:
            Object.keys(intakeValues).length > 0 ? intakeValues : undefined,
        },
        'POST',
      );
      setConfirmedAppointment(appt);

      if (subtotalMinor > 0 && paymentMethod === 'online') {
        const order = await portal<PaymentOrderDto>(
          'customer',
          'payments/orders/appointment',
          {
            appointmentId: appt.id,
            couponCode: couponResult?.valid ? couponResult.code : undefined,
          },
          'POST',
        );
        setPendingOrder(order);
        if (order.status === 'paid') {
          setPaymentDone(true);
        }
      } else {
        setPaymentDone(true);
      }
    } catch (err) {
      setBookingError((err as Error).message);
    } finally {
      setBookingBusy(false);
    }
  }

  async function completeMockPayment(orderId: string, isMembership = false) {
    setBookingBusy(true);
    setBookingError('');
    try {
      await portal(
        'customer',
        `payments/orders/${orderId}/simulate-capture`,
        {},
        'POST',
      );
      if (isMembership) {
        setMembershipOrder((m) => (m ? { ...m, paid: true } : m));
      } else {
        setPaymentDone(true);
      }
    } catch (err) {
      setBookingError((err as Error).message);
    } finally {
      setBookingBusy(false);
    }
  }

  async function joinMembership(planId: string, planName: string) {
    if (!user) return;
    setMembershipBusyId(planId);
    setBookingError('');
    try {
      const membership = await portal<{ id: string }>(
        'customer',
        'memberships/purchase',
        {
          businessId: business.id,
          homeBranchId: branchId || undefined,
          planId,
        },
        'POST',
      );
      const order = await portal<PaymentOrderDto>(
        'customer',
        'payments/orders/membership',
        {
          membershipId: membership.id,
          couponCode: couponResult?.valid ? couponResult.code : undefined,
        },
        'POST',
      );
      setMembershipOrder({
        planName,
        order,
        paid: order.status === 'paid',
      });
    } catch (err) {
      setBookingError((err as Error).message);
    } finally {
      setMembershipBusyId(null);
    }
  }

  const finalAmountMinor =
    paymentMethod === 'online' && couponResult?.valid
      ? couponResult.finalAmountMinor
      : subtotalMinor;
  const canBook =
    localServices.length > 0 &&
    business.branches.length > 0 &&
    business.providers.length > 0;
  const hasPlans =
    business.categoryCode === 'gym' && !!business.membershipPlans?.length;
  const cat = CATEGORY_LABEL[business.categoryCode];
  const CatIcon = cat.icon;

  const authNext = encodeURIComponent(`/book/${business.slug}?resume=1`);
  const loginHref = `${loginOrigin}/login?next=${authNext}`;
  const signupHref = `${loginOrigin}/signup?next=${authNext}`;

  return (
    <div className="mk mk-store">
      <MarketHeader
        signed={!!user}
        origin={loginOrigin}
        login={loginHref}
        store
      />
      <section className="mk-wrap mk-profile">
        <div className="mk-cover">
          <Photo category={business.categoryCode} url={business.coverUrl} />
          {!customHostMode && (
            <Save model={savedPlaces} id={business.id} name={business.name} />
          )}
        </div>
        <div className="mk-detail">
          <small>
            <CatIcon size={16} />
            {cat.label}
          </small>
          <h1>{business.name}</h1>
          <div className="mk-meta">
            {business.ratingCount > 0 && (
              <a href="#reviews">
                <Star size={17} fill="#ffb83f" stroke="none" />
                {Number(business.ratingAvg).toFixed(1)} ({business.ratingCount}{' '}
                reviews)
              </a>
            )}
            {activeBranch && (
              <a
                href={
                  'https://www.google.com/maps/search/?api=1&query=' +
                  encodeURIComponent(
                    [
                      business.name,
                      activeBranch.addressLine1,
                      activeBranch.city,
                    ].join(', '),
                  )
                }
                target="_blank"
                rel="noreferrer"
              >
                <MapPin size={17} />
                {activeBranch.addressLine1}, {activeBranch.city}
              </a>
            )}
          </div>
          <p>{business.tagline || business.description}</p>
          {savedPlaces.error && <p role="alert">{savedPlaces.error}</p>}
          <div className="mk-meta">
            <a
              className="mk-btn"
              href={
                canBook || business.branches.length > 1
                  ? (user ? '#booking-checkout-form' : loginHref)
                  : hasPlans
                    ? '#plans'
                    : '#about'
              }
            >
              {canBook
                ? (user ? 'Book a visit' : 'Log in to book')
                : business.branches.length > 1
                  ? 'Choose a branch'
                  : hasPlans
                    ? 'View memberships'
                    : 'Contact details'}{' '}
              <ArrowRight size={17} />
            </a>
            {activeBranch && (
              <a
                href={
                  loginOrigin +
                  '/waiting-room/' +
                  business.slug +
                  '/' +
                  activeBranch.slug
                }
              >
                <Clock size={16} />
                Waiting room
              </a>
            )}
          </div>
        </div>
      </section>
      <nav className="mk-wrap mk-jump" aria-label="Business sections">
        {!confirmedAppointment && (
          <>
            <a href="#services">Services</a>
            {canBook && (
              <>
                {' '}
                <a href="#team">Team</a>
                <a href="#times">Availability</a>
              </>
            )}
          </>
        )}
        {business.categoryCode === 'gym' && (
          <a
            href={
              user
                ? '/account#classes/' + business.slug
                : '/login?next=' +
                  encodeURIComponent('/account#classes/' + business.slug)
            }
          >
            Classes
          </a>
        )}
        {business.categoryCode === 'gym' &&
          !!business.membershipPlans?.length && (
            <a href="#plans">Memberships</a>
          )}
        <a href="#reviews">Reviews</a>
        <a href="#about">About</a>
      </nav>
      <main className="mk-wrap py-8">
        <form
          id="booking-checkout-form"
          onSubmit={submitBooking}
          className={
            canBook
              ? 'grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.9fr)]'
              : 'block max-w-3xl'
          }
        >
          {/* Left Flow */}
          <div className="min-w-0 space-y-6">
            {confirmedAppointment ? (
              <section
                role="status"
                className="space-y-5 rounded-2xl border border-[#dbe8f1] bg-white p-7 shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2
                    className="h-6 w-6 text-emerald-600"
                    aria-hidden="true"
                  />
                  <h2 className="text-2xl font-bold tracking-tight">
                    {paymentDone
                      ? 'Booking confirmed'
                      : 'Slot held — complete payment'}
                  </h2>
                </div>

                <dl className="grid gap-3 rounded-xl bg-[#eef8ff] p-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#536d7e]">
                      Venue &amp; branch
                    </dt>
                    <dd className="font-semibold">
                      {business.name} · {activeBranch?.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#536d7e]">Date &amp; time</dt>
                    <dd className="font-mono font-semibold">
                      {formatIstDateTime(confirmedAppointment.startsAt)} IST
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#536d7e]">Status</dt>
                    <dd className="font-semibold capitalize text-emerald-700">
                      {paymentDone ? 'scheduled' : confirmedAppointment.status}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#536d7e]">Amount</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatMoney(
                        pendingOrder?.amountMinor ??
                          confirmedAppointment.priceMinor,
                        confirmedAppointment.currency,
                      )}
                    </dd>
                  </div>
                </dl>

                {!pendingOrder && bookingError && (
                  <p role="alert">
                    {bookingError} Open your booking details to check the
                    reservation before trying again.
                  </p>
                )}
                {!paymentDone && pendingOrder && (
                  <div className="space-y-3 rounded-xl border border-[#00649c]/25 bg-[#00649c]/5 p-5">
                    <div className="flex items-center gap-2 font-semibold text-[#09283b]">
                      <CreditCard
                        className="h-4 w-4 text-[#00649c]"
                        aria-hidden="true"
                      />
                      <span>
                        {pendingOrder.mockMode
                          ? 'Simulated Razorpay Checkout (Dev Mode)'
                          : 'Complete Razorpay Payment'}
                      </span>
                    </div>
                    <p className="text-xs text-[#436175]">
                      Total due:{' '}
                      <strong className="tabular-nums text-[#09283b]">
                        {formatMoney(
                          pendingOrder.amountMinor,
                          pendingOrder.currency,
                        )}
                      </strong>
                    </p>
                    {bookingError && (
                      <p role="alert" className="text-xs text-rose-700">
                        {bookingError}
                      </p>
                    )}
                    {pendingOrder.mockMode ? (
                      <button
                        type="button"
                        disabled={bookingBusy}
                        onClick={() => completeMockPayment(pendingOrder.id)}
                        className="min-h-11 rounded-full bg-[#00649c] px-6 text-sm font-semibold text-white hover:bg-[#88364F] disabled:opacity-50"
                      >
                        {bookingBusy ? 'Processing…' : 'Complete test payment'}
                      </button>
                    ) : (
                      <RazorpayPayment key={pendingOrder.id} order={pendingOrder} onPaid={() => setPaymentDone(true)} />
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`${loginOrigin}/account#appointments/${confirmedAppointment.id}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#005e96] px-6 text-xs font-semibold text-white hover:bg-[#004b79]"
                  >
                    View booking details
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      attempt.current = { key: '', signature: '' };
                      refreshSlots((v) => v + 1);
                      setConfirmedAppointment(null);
                      setPendingOrder(null);
                      setPaymentDone(false);
                      setSelectedSlot(null);
                    }}
                    className="min-h-11 rounded-full border border-[#dbe8f1] px-5 text-xs font-semibold hover:bg-[#eef8ff]"
                  >
                    Book another appointment
                  </button>
                </div>
              </section>
            ) : (
              <>
                {/* 1. Location */}
                {business.branches.length > 1 && (
                  <section className="space-y-3">
                    <h2 className="text-xl font-bold tracking-tight">
                      Choose a branch
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {business.branches.map((br) => {
                        const selected = br.id === branchId;
                        return (
                          <button
                            key={br.id}
                            type="button"
                            onClick={() => {
                              setBranchId(br.id);
                              setSelectedServiceIds(
                                servicesAt(br.id)
                                  .slice(0, 1)
                                  .map((s) => s.id),
                              );
                              setProviderId('');
                              setResourceId('');
                            }}
                            className={`rounded-2xl border p-4 text-left transition ${
                              selected
                                ? 'border-[#09283b] bg-[#eef8ff] ring-1 ring-[#09283b]'
                                : 'border-[#dbe8f1] bg-white hover:border-[#09283b]/40'
                            }`}
                          >
                            <p className="font-semibold">{br.name}</p>
                            <p className="mt-1 text-xs text-[#536d7e]">
                              {br.addressLine1}, {br.city}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                {/* 2. Turno-Style Service Menu */}
                <section id="services" className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-xl font-bold tracking-tight">
                      Services
                    </h2>
                    {allowMultiService && (
                      <span className="text-xs font-medium text-[#536d7e]">
                        Select multiple services
                      </span>
                    )}
                  </div>

                  {localServices.length === 0 ? (
                    <p className="rounded-2xl border border-[#dbe8f1] bg-[#eef8ff] p-5 text-sm text-[#536d7e]">
                      This branch has no services available online. Contact the
                      business for details.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#dbe8f1] overflow-hidden rounded-2xl border border-[#dbe8f1] bg-white">
                      {localServices.map((svc) => {
                        const checked = selectedServiceIds.includes(svc.id);
                        return (
                          <div
                            key={svc.id}
                            onClick={() => toggleService(svc.id)}
                            className={`flex cursor-pointer items-center justify-between gap-4 p-4 transition sm:p-5 ${
                              checked ? 'bg-[#eef8ff]' : 'hover:bg-[#f5fbff]'
                            }`}
                          >
                            <div className="space-y-1">
                              <p className="font-semibold text-[#09283b]">
                                {svc.name}
                              </p>
                              <p className="font-mono text-xs text-[#536d7e]">
                                {svc.durationMinutes} min
                              </p>
                              {svc.description && (
                                <p className="max-w-lg text-xs text-[#536d7e]">
                                  {svc.description}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-4">
                              <span className="text-sm font-semibold tabular-nums text-[#09283b]">
                                {formatMoney(svc.priceMinor, svc.currency)}
                              </span>
                              <button
                                type="button"
                                aria-label={svc.name}
                                aria-pressed={checked}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleService(svc.id);
                                }}
                                className={`inline-flex min-h-11 min-w-[44px] items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition ${
                                  checked
                                    ? 'border-[#09283b] bg-[#005e96] text-white'
                                    : 'border-[#dbe8f1] bg-white text-[#09283b] hover:border-[#09283b]'
                                }`}
                              >
                                {checked ? (
                                  <Check
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Plus
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
                {!canBook && localServices.length > 0 && (
                  <p>
                    Online booking is unavailable at this branch. Contact the
                    business for availability.
                  </p>
                )}
                {canBook && (
                  <>
                    <section id="team" className="space-y-3">
                      <h2 className="text-xl font-bold tracking-tight">
                        {business.categoryCode === 'hospital'
                          ? 'Choose a doctor'
                          : business.categoryCode === 'salon'
                            ? 'Choose a stylist'
                            : 'Choose a trainer'}
                      </h2>
                      {eligibleProviders.length === 0 ? (
                        <p className="rounded-2xl border border-[#dbe8f1] bg-[#eef8ff] p-5 text-sm text-[#536d7e]">
                          No specialists available for the selected
                          branch/service.
                        </p>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                          {eligibleProviders.map((p) => {
                            const selected = p.id === providerId;
                            const initials = p.displayName
                              .split(' ')
                              .map((w) => w[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase();
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setProviderId(p.id)}
                                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                                  selected
                                    ? 'border-[#09283b] bg-[#eef8ff] ring-1 ring-[#09283b]'
                                    : 'border-[#dbe8f1] bg-white hover:border-[#09283b]/40'
                                }`}
                              >
                                <div
                                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                    selected
                                      ? 'bg-[#005e96] text-white'
                                      : 'bg-[#eef8ff] text-[#09283b]'
                                  }`}
                                >
                                  {initials}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#09283b]">
                                    {p.displayName}
                                  </p>
                                  <p className="truncate text-xs capitalize text-[#536d7e]">
                                    {p.specialization || p.providerType}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* 4. Turno Horizontal Date Scroller & Grouped Time Slots */}
                    <section id="times" className="space-y-4">
                      <h2 className="text-xl font-bold tracking-tight">
                        Choose a date and time
                      </h2>

                      {preferenceNotice && (
                        <p role="status">{preferenceNotice}</p>
                      )}
                      <div
                        aria-label="Available dates"
                        tabIndex={0}
                        className="flex gap-2 overflow-x-auto pb-2"
                      >
                        {upcomingDays.map((d) => {
                          const active = d.iso === date;
                          return (
                            <button
                              key={d.iso}
                              type="button"
                              onClick={() => {
                                setPreferenceNotice('');
                                setDate(d.iso);
                              }}
                              className={`flex min-h-[72px] min-w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 transition ${
                                active
                                  ? 'border-[#00649c] bg-[#00649c] text-white'
                                  : 'border-[#dbe8f1] bg-white text-[#09283b] hover:border-[#09283b]/40'
                              }`}
                            >
                              <span className="text-[11px] font-medium opacity-80">
                                {d.dayShort}
                              </span>
                              <span className="mt-0.5 text-lg font-bold tabular-nums">
                                {d.dateNum}
                              </span>
                              <span className="text-[10px] uppercase opacity-75">
                                {d.monthShort}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {branchResources.length > 0 && (
                        <label className="block max-w-xs text-xs font-semibold text-[#234558]">
                          Room / Chair (optional)
                          <select
                            value={resourceId}
                            onChange={(e) => setResourceId(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-[#D9CBC6] bg-white px-3 text-sm"
                          >
                            <option value="">Any available</option>
                            {branchResources.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} ({r.resourceType})
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      {slotsLoading ? (
                        <p className="text-sm text-[#536d7e]">
                          Checking availability…
                        </p>
                      ) : slots.length === 0 ? (
                        <p className="rounded-2xl border border-[#dbe8f1] bg-[#eef8ff] p-5 text-sm text-[#536d7e]">
                          No available times on {date}. Choose another day
                          above.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {(
                            [
                              ['Morning', groupedSlots.morning],
                              ['Afternoon', groupedSlots.afternoon],
                              ['Evening', groupedSlots.evening],
                            ] as const
                          ).map(
                            ([period, list]) =>
                              list.length > 0 && (
                                <div key={period} className="space-y-2">
                                  <p className="text-xs font-semibold uppercase tracking-wider text-[#536d7e]">
                                    {period}
                                  </p>
                                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                                    {list.map((slot) => {
                                      const chosen =
                                        selectedSlot?.startsAt ===
                                        slot.startsAt;
                                      return (
                                        <button
                                          key={slot.startsAt}
                                          type="button"
                                          onClick={() => {
                                            setPreferenceNotice('');
                                            setSelectedSlot(slot);
                                          }}
                                          className={`min-h-11 rounded-xl border px-2 text-xs font-semibold tabular-nums transition ${
                                            chosen
                                              ? 'border-[#00649c] bg-[#00649c] text-white'
                                              : 'border-[#dbe8f1] bg-white text-[#09283b] hover:border-[#09283b]'
                                          }`}
                                        >
                                          {slot.localTime ||
                                            formatIstTimeOnly(slot.startsAt)}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ),
                          )}
                        </div>
                      )}
                    </section>

                    {/* 5. Attendee & Intake Details (when signed in) */}
                    {user && (
                      <section className="space-y-4 rounded-2xl border border-[#dbe8f1] bg-[#eef8ff] p-5">
                        <h2 className="text-base font-bold">
                          Attendee &amp; visit notes
                        </h2>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-semibold text-[#234558]">
                            Booking for
                            <div className="relative mt-1">
                              <Users
                                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536d7e]"
                                aria-hidden="true"
                              />
                              <select
                                value={dependentId}
                                onChange={(e) => setDependentId(e.target.value)}
                                className="min-h-11 w-full rounded-xl border border-[#D9CBC6] bg-white pl-9 pr-3 text-sm"
                              >
                                <option value="">
                                  Myself ({user.fullName})
                                </option>
                                {dependents.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.full_name}
                                    {d.relationship
                                      ? ` (${d.relationship})`
                                      : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </label>

                          <label className="block text-xs font-semibold text-[#234558]">
                            Note for venue (optional)
                            <input
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                              placeholder="Symptoms, preferences…"
                              className="mt-1 min-h-11 w-full rounded-xl border border-[#D9CBC6] bg-white px-3 text-sm"
                            />
                          </label>
                        </div>

                        {business.intakeFields.length > 0 && (
                          <div className="grid gap-3 pt-1 sm:grid-cols-2">
                            {business.intakeFields.map((fld) => (
                              <label
                                key={fld.key}
                                className="block text-xs font-semibold text-[#234558]"
                              >
                                {fld.label}
                                {fld.required ? ' *' : ''}
                                {fld.type === 'select' ? (
                                  <select
                                    required={fld.required}
                                    value={String(intakeValues[fld.key] ?? '')}
                                    onChange={(e) =>
                                      setIntakeValues((v) => ({
                                        ...v,
                                        [fld.key]: e.target.value,
                                      }))
                                    }
                                    className="mt-1 min-h-11 w-full rounded-xl border border-[#D9CBC6] bg-white px-3 text-sm"
                                  >
                                    <option value="">Select…</option>
                                    {(fld.options ?? []).map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type={
                                      fld.type === 'number' ? 'number' : 'text'
                                    }
                                    required={fld.required}
                                    value={String(intakeValues[fld.key] ?? '')}
                                    onChange={(e) =>
                                      setIntakeValues((v) => ({
                                        ...v,
                                        [fld.key]: e.target.value,
                                      }))
                                    }
                                    className="mt-1 min-h-11 w-full rounded-xl border border-[#D9CBC6] bg-white px-3 text-sm"
                                  />
                                )}
                              </label>
                            ))}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}{' '}
              </>
            )}

            {/* Gym Memberships */}
            {business.categoryCode === 'gym' &&
              (business.membershipPlans?.length ?? 0) > 0 && (
                <section id="plans" className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Sparkles
                      className="h-4 w-4 text-[#00649c]"
                      aria-hidden="true"
                    />
                    <h2 className="text-xl font-bold tracking-tight">
                      Membership plans
                    </h2>
                  </div>

                  {membershipOrder && (
                    <div
                      role="status"
                      className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"
                    >
                      <p className="font-semibold">
                        {membershipOrder.paid
                          ? `${membershipOrder.planName} active!`
                          : `Order created for ${membershipOrder.planName}`}
                      </p>
                      {!membershipOrder.paid &&
                        membershipOrder.order.mockMode && (
                          <button
                            type="button"
                            onClick={() =>
                              completeMockPayment(
                                membershipOrder.order.id,
                                true,
                              )
                            }
                            className="min-h-11 rounded-full bg-[#00649c] px-4 font-semibold text-white"
                          >
                            Complete test payment (
                            {formatMoney(membershipOrder.order.amountMinor)})
                          </button>
                        )}
                      {!membershipOrder.paid && !membershipOrder.order.mockMode && (
                        <RazorpayPayment key={membershipOrder.order.id} order={membershipOrder.order}
                          onPaid={() => setMembershipOrder((current) => current ? { ...current, paid: true } : current)} />
                      )}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    {business.membershipPlans!.map((plan) => (
                      <div
                        key={plan.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#dbe8f1] bg-white p-5"
                      >
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-semibold text-[#09283b]">
                              {plan.name}
                            </h3>
                            <span className="font-bold tabular-nums text-[#09283b]">
                              {formatMoney(plan.priceMinor, plan.currency)} /{' '}
                              {plan.durationCount} {plan.durationUnit}
                            </span>
                          </div>
                          {plan.description && (
                            <p className="mt-1.5 text-xs text-[#536d7e]">
                              {plan.description}
                            </p>
                          )}
                        </div>
                        {user ? (
                          <button
                            type="button"
                            disabled={membershipBusyId === plan.id}
                            onClick={() => joinMembership(plan.id, plan.name)}
                            className="mt-4 min-h-11 w-full rounded-full bg-[#005e96] px-4 text-xs font-semibold text-white hover:bg-[#00649c] disabled:opacity-50"
                          >
                            {membershipBusyId === plan.id
                              ? 'Starting…'
                              : 'Join plan'}
                          </button>
                        ) : (
                          <Link
                            href={loginHref}
                            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#dbe8f1] text-xs font-semibold"
                          >
                            Sign in to join
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {/* Reviews */}
            <section id="reviews" className="space-y-4">
              <h2 className="text-xl font-bold tracking-tight">
                Reviews ({business.reviews.length})
              </h2>
              {business.reviews.length === 0 ? (
                <p className="rounded-2xl border border-[#dbe8f1] bg-[#eef8ff] p-5 text-sm text-[#536d7e]">
                  No reviews yet.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {business.reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-2xl border border-[#dbe8f1] bg-white p-4 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {rev.customerName}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums">
                          <Star
                            className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]"
                            aria-hidden="true"
                          />
                          {rev.rating}.0
                        </span>
                      </div>
                      {rev.comment && (
                        <p className="mt-2 text-xs leading-relaxed text-[#436175]">
                          {rev.comment}
                        </p>
                      )}
                      {rev.businessResponse && (
                        <p className="mt-2 rounded-lg bg-[#eef8ff] p-2.5 text-xs text-[#234558]">
                          <strong>Venue reply:</strong> {rev.businessResponse}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section id="about" className="space-y-4">
              <h2>About {business.name}</h2>
              {business.description && <p>{business.description}</p>}
              <div className="mk-meta">
                {business.contactPhone && (
                  <a href={'tel:' + business.contactPhone}>
                    <Phone size={17} />
                    {business.contactPhone}
                  </a>
                )}
                {business.contactEmail && (
                  <a href={'mailto:' + business.contactEmail}>
                    <Mail size={17} />
                    {business.contactEmail}
                  </a>
                )}
              </div>
              {business.branches.map((b) => (
                <p key={b.id}>
                  <strong>{b.name}</strong> · {b.addressLine1}, {b.city}
                </p>
              ))}
            </section>
          </div>

          {/* Right Sticky Turno Cart / Checkout Sidebar */}
          {canBook && (
            <aside className="space-y-5">
              <div className="lg:sticky lg:top-24 space-y-5 rounded-2xl border border-[#dbe8f1] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.05)]">
                <div className="border-b border-[#dbe8f1] pb-4">
                  <p className="text-base font-bold text-[#09283b]">
                    {business.name}
                  </p>
                  {activeBranch && (
                    <p className="mt-0.5 text-xs text-[#536d7e]">
                      {activeBranch.name} · {activeBranch.city}
                    </p>
                  )}
                </div>

                {/* Selected Items */}
                <div className="space-y-2.5 text-sm">
                  {selectedServices.length === 0 ? (
                    <p className="text-xs text-[#536d7e]">
                      No services added yet
                    </p>
                  ) : (
                    selectedServices.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-start justify-between gap-2"
                      >
                        <div>
                          <p className="font-medium text-[#09283b]">{s.name}</p>
                          <p className="text-xs text-[#536d7e]">
                            {s.durationMinutes} min
                            {activeProvider
                              ? ` with ${activeProvider.displayName}`
                              : ''}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {formatMoney(s.priceMinor, s.currency)}
                        </span>
                      </div>
                    ))
                  )}

                  {selectedSlot && (
                    <div className="flex justify-between border-t border-[#eef8ff] pt-2.5 text-xs">
                      <span className="text-[#536d7e]">Appointment</span>
                      <span className="font-mono font-semibold text-[#00649c]">
                        {date} · {selectedSlot.localTime} IST
                      </span>
                    </div>
                  )}
                </div>

                {/* Coupon */}
                {user &&
                  !confirmedAppointment &&
                  paymentMethod === 'online' &&
                  subtotalMinor > 0 && (
                    <div className="space-y-2 border-t border-[#dbe8f1] pt-4">
                      <div className="flex gap-2">
                        <label className="relative flex-1">
                          <Tag
                            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#536d7e]"
                            aria-hidden="true"
                          />
                          <input
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value)}
                            placeholder="Promo code"
                            aria-label="Promo coupon code"
                            className="min-h-11 w-full rounded-xl border border-[#D9CBC6] pl-8 pr-2.5 text-xs uppercase"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={couponBusy || !couponInput.trim()}
                          onClick={applyCoupon}
                          className="min-h-11 rounded-xl border border-[#dbe8f1] px-3.5 text-xs font-semibold hover:bg-[#eef8ff] disabled:opacity-50"
                        >
                          Apply
                        </button>
                      </div>
                      {couponError && (
                        <p role="alert" className="text-xs text-rose-700">
                          {couponError}
                        </p>
                      )}
                      {paymentMethod === 'online' && couponResult?.valid && (
                        <p
                          role="status"
                          className="text-xs font-medium text-emerald-700"
                        >
                          {couponResult.code} applied (-
                          {formatMoney(couponResult.discountMinor)})
                        </p>
                      )}
                    </div>
                  )}

                {/* Totals */}
                <div className="space-y-2 border-t border-[#dbe8f1] pt-4">
                  <div className="flex justify-between text-xs text-[#536d7e]">
                    <span>Total duration</span>
                    <span className="font-mono">{totalMinutes} min</span>
                  </div>
                  {paymentMethod === 'online' && couponResult?.valid && (
                    <div className="flex justify-between text-xs text-emerald-700">
                      <span>Discount</span>
                      <span className="tabular-nums">
                        -{formatMoney(couponResult.discountMinor)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-[#09283b]">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {formatMoney(finalAmountMinor)}
                    </span>
                  </div>
                </div>

                {/* Payment Method + Submit CTA */}
                {!confirmedAppointment && (
                  <>
                    {!user ? (
                      <div className="space-y-2.5 border-t border-[#dbe8f1] pt-4">
                        <Link
                          href={loginHref}
                          className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#005e96] px-5 text-sm font-semibold text-white transition hover:bg-[#00649c]"
                        >
                          Log in to book
                        </Link>
                        <Link
                          href={signupHref}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#dbe8f1] px-5 text-xs font-semibold text-[#09283b] hover:bg-[#eef8ff]"
                        >
                          Create free account
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-3 border-t border-[#dbe8f1] pt-4">
                        {subtotalMinor > 0 && (
                          <div className="grid gap-2">
                            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#dbe8f1] px-3 text-xs font-medium">
                              <input
                                type="radio"
                                name="paymentMethod"
                                checked={paymentMethod === 'online'}
                                onChange={() => setPaymentMethod('online')}
                                className="accent-[#00649c]"
                              />
                              Pay online (Razorpay)
                            </label>
                            {canPayAtLocation && (
                              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#dbe8f1] px-3 text-xs font-medium">
                                <input
                                  type="radio"
                                  name="paymentMethod"
                                  checked={paymentMethod === 'pay_at_location'}
                                  onChange={() =>
                                    setPaymentMethod('pay_at_location')
                                  }
                                  className="accent-[#00649c]"
                                />
                                Pay at venue
                              </label>
                            )}
                          </div>
                        )}

                        {bookingError && (
                          <p role="alert" className="text-xs text-rose-700">
                            {bookingError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={
                            bookingBusy || slotsLoading || !selectedSlot
                          }
                          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#005e96] px-6 text-sm font-semibold text-white transition hover:bg-[#00649c] disabled:opacity-40"
                        >
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          {bookingBusy
                            ? 'Reserving…'
                            : selectedSlot
                              ? `Confirm · ${formatMoney(finalAmountMinor)}`
                              : 'Select a time slot'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </aside>
          )}
        </form>
      </main>
    </div>
  );
}

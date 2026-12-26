export const PERMISSIONS = {
  BUSINESS_MANAGE: 'business.manage',
  BRANCH_MANAGE: 'branch.manage',
  STAFF_MANAGE: 'staff.manage',
  SERVICE_MANAGE: 'service.manage',
  SCHEDULE_MANAGE: 'schedule.manage',
  SCHEDULE_MANAGE_OWN: 'schedule.manage_own',
  APPOINTMENT_READ: 'appointment.read',
  APPOINTMENT_MANAGE: 'appointment.manage',
  APPOINTMENT_READ_OWN: 'appointment.read_own',
  CUSTOMER_READ: 'customer.read',
  CUSTOMER_SENSITIVE_READ: 'customer.sensitive_read',
  QUEUE_READ: 'queue.read',
  QUEUE_MANAGE: 'queue.manage',
  QUEUE_OVERRIDE: 'queue.override',
  MEMBERSHIP_MANAGE: 'membership.manage',
  MEMBERSHIP_CHECKIN: 'membership.checkin',
  CLASS_MANAGE: 'class.manage',
  FINANCE_READ: 'finance.read',
  FINANCE_REFUND: 'finance.refund',
  REPORT_READ: 'report.read',
  COUPON_MANAGE: 'coupon.manage',
  REVIEW_RESPOND: 'review.respond',
  AUDIT_READ: 'audit.read',
  SETTINGS_MANAGE: 'settings.manage',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export type BusinessCategoryCode = 'hospital' | 'salon' | 'gym';

export type BusinessStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'suspended';

export type AppointmentStatus =
  | 'held'
  | 'scheduled'
  | 'checked_in'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'expired'
  | 'rescheduled';

export type AppointmentPaymentStatus =
  | 'unpaid'
  | 'pending'
  | 'paid'
  | 'pay_at_location'
  | 'refunded'
  | 'partially_refunded';

export type QueueSessionStatus = 'scheduled' | 'open' | 'paused' | 'closed';

export type QueueEntryType = 'walk_in' | 'appointment_checkin';

export type QueuePriority = 'normal' | 'priority' | 'emergency';

export const PRIORITY_RANK_MAP: Record<QueuePriority, number> = {
  emergency: 0,
  priority: 1,
  normal: 2,
};

export type QueueEntryStatus =
  | 'waiting'
  | 'called'
  | 'in_service'
  | 'completed'
  | 'skipped'
  | 'no_show'
  | 'left'
  | 'cancelled';

export type WaitlistPolicy = 'auto_allocate' | 'offer_and_accept';

export type SalonWorkflowMode = 'appointment_only' | 'queue_only' | 'mixed';

export type ResourceType = 'room' | 'chair' | 'equipment' | 'other';

export type CouponDiscountType = 'percent' | 'fixed';

export function calculateCouponDiscount(params: {
  subtotalMinor: number;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountMinor?: number | null;
  minOrderMinor?: number;
}): { discountMinor: number; finalAmountMinor: number } {
  const minOrder = params.minOrderMinor ?? 0;
  if (params.subtotalMinor <= 0 || params.subtotalMinor < minOrder) {
    return { discountMinor: 0, finalAmountMinor: params.subtotalMinor };
  }

  let discount =
    params.discountType === 'percent'
      ? Math.floor((params.subtotalMinor * params.discountValue) / 100)
      : params.discountValue;

  if (
    params.maxDiscountMinor !== undefined &&
    params.maxDiscountMinor !== null &&
    discount > params.maxDiscountMinor
  ) {
    discount = params.maxDiscountMinor;
  }

  discount = Math.max(0, Math.min(discount, params.subtotalMinor));
  return {
    discountMinor: discount,
    finalAmountMinor: params.subtotalMinor - discount,
  };
}

export type QueueOfferStatus =
  | 'offered'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'withdrawn';

export type MembershipDurationUnit = 'day' | 'month' | 'year';

export type MembershipAccessScope = 'all_facilities' | 'selected_facilities';

export type MembershipBranchScope = 'single_branch' | 'all_branches';

export type MembershipStartRule =
  | 'on_purchase'
  | 'on_first_checkin'
  | 'chosen_date';

export type MembershipStatus =
  | 'pending_payment'
  | 'active'
  | 'frozen'
  | 'expired'
  | 'cancelled';

export type CheckinResult =
  | 'granted'
  | 'expired'
  | 'frozen'
  | 'wrong_branch'
  | 'no_facility_access'
  | 'invalid_code'
  | 'replayed'
  | 'suspended';

export function calculateMembershipEndDate(
  startsOn: string, // YYYY-MM-DD
  unit: MembershipDurationUnit,
  count: number,
): string {
  const [y, m, d] = startsOn.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (unit === 'day') {
    dt.setUTCDate(dt.getUTCDate() + count - 1);
  } else if (unit === 'month') {
    dt.setUTCMonth(dt.getUTCMonth() + count);
    dt.setUTCDate(dt.getUTCDate() - 1);
  } else {
    dt.setUTCFullYear(dt.getUTCFullYear() + count);
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return dt.toISOString().slice(0, 10);
}

export type PaymentOrderStatus =
  | 'created'
  | 'attempted'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'refunded'
  | 'partially_refunded';

export type DomainKind = 'platform_subdomain' | 'custom';
export type DomainSslStatus = 'pending' | 'active' | 'failed';
export type SupportTicketStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type SupportTicketPriority = 'low' | 'normal' | 'high' | 'urgent';

export function checkPlanLimit(
  currentCount: number,
  limitValue: unknown,
): { allowed: boolean; limit: number | null } {
  if (typeof limitValue !== 'number' || !Number.isFinite(limitValue) || limitValue < 0) {
    return { allowed: true, limit: null }; // unlimited (e.g. Enterprise)
  }
  return { allowed: currentCount < limitValue, limit: limitValue };
}

export function hasPlanFeature(
  features: Record<string, unknown> | undefined | null,
  key: string,
): boolean {
  if (!features) return false;
  return Boolean(features[key]);
}

export function calculateCommissionMinor(
  grossMinor: number,
  commissionBps: number,
): { commissionMinor: number; netMinor: number } {
  if (grossMinor <= 0 || commissionBps <= 0) {
    return { commissionMinor: 0, netMinor: Math.max(0, grossMinor) };
  }
  const commissionMinor = Math.round((grossMinor * commissionBps) / 10_000);
  return {
    commissionMinor,
    netMinor: grossMinor - commissionMinor,
  };
}

export function extractSubdomainSlug(
  hostHeader: string,
  baseDomain = 'turno.local',
): string | null {
  const cleanHost = hostHeader.split(':')[0].trim().toLowerCase();
  const suffix = `.${baseDomain.toLowerCase()}`;
  if (!cleanHost.endsWith(suffix)) return null;
  const sub = cleanHost.slice(0, cleanHost.length - suffix.length);
  if (!sub || sub === 'www' || sub === 'app' || sub === 'api' || sub.includes('.')) {
    return null;
  }
  return sub;
}

export function formatMoneyMinor(minorUnits: number, currency = 'INR'): string {
  const amount = minorUnits / 100;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

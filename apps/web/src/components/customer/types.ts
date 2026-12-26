export type CustomerTabId =
  'overview' | 'appointments' | 'family' | 'preferences' | 'support';

export interface CustomerSessionUser {
  fullName: string;
  email: string;
  verified: boolean;
  scope: 'customer' | 'business' | 'admin';
  businessId: string | null;
}

export interface CustomerAppointment {
  service_ids: string[];
  resource_id: string | null;
  window_minutes: number;
  attendee: string | null;
  review_rating: number | null;
  rescheduled_from_id: string | null;
  events: { name: string; at: string }[];
  address_line1: string;
  city: string;
  id: string;
  business_id: string;
  branch_id: string;
  provider_id: string;
  service_id: string;
  business_name: string;
  business_slug: string;
  branch_name: string;
  provider_name: string;
  service_name: string;
  status: string;
  starts_at: string;
  ends_at: string;
  price_minor: number;
  currency: string;
  payment_status: string;
  reason: string | null;
  created_at: string;
}

export interface CustomerQueueEntry {
  queue_session_id: string;
  now_serving: string | null;
  session_status: string;
  delay_minutes: number;
  id: string;
  token_label: string;
  status: string;
  priority: string;
  joined_at: string;
  business_name: string;
  business_slug: string;
  branch_name: string;
  provider_name: string | null;
  patients_ahead: number | null;
  est_wait_minutes: number | null;
}

export interface CustomerMembership {
  plan_id: string;
  home_branch_id: string;
  price: number;
  currency: string;
  renewable: boolean;
  duration_unit: string;
  duration_count: number;
  today: string;
  freeze_days: number;
  freeze_count: number;
  scope: string;
  renewed: boolean;
  trainers: string[];
  freezes: { starts: string; ends: string; status: string }[];
  id: string;
  business_id: string;
  business_name: string;
  business_slug: string;
  home_branch_name: string | null;
  plan_name: string | null;
  status: string;
  starts_on: string;
  ends_on: string;
  total_frozen_days: number;
  created_at: string;
}

export interface CustomerClassBooking {
  class_session_id: string;
  session_status: string;
  trainer: string | null;
  id: string;
  status: string;
  waitlist_position: number | null;
  booked_at: string;
  title: string;
  starts_at: string;
  ends_at: string;
  business_name: string;
  branch_name: string;
}

export interface CustomerPaymentOrder {
  id: string;
  business_id: string;
  business_name: string;
  purpose: string;
  amount_minor: number;
  currency: string;
  status: string;
  paid_at: string | null;
  created_at: string;
}

export interface CustomerDependent {
  id: string;
  full_name: string;
  relationship: string | null;
  date_of_birth: string | null;
  gender: string | null;
}

export interface CustomerNotification {
  business_name?: string | null;
  related_id?: string | null;
  related_type?: string | null;
  id: string;
  channel: string;
  event_type: string;
  payload: Record<string, unknown> | null;
  status: string;
  created_at: string;
}

export interface NotificationPreference {
  channel: string;
  event_type: string;
  enabled: boolean;
}

export interface CustomerAccountSummary {
  profile: { phone: string | null; language: string; joined: string };
  attendance: {
    id: string;
    checked_in_at: string;
    checked_out_at: string | null;
    method: string;
    business_name: string;
    branch_name: string;
    facility_name: string | null;
  }[];
  appointments: CustomerAppointment[];
  queues: CustomerQueueEntry[];
  memberships: CustomerMembership[];
  classBookings: CustomerClassBooking[];
  payments: CustomerPaymentOrder[];
  dependents: CustomerDependent[];
  notifications: CustomerNotification[];
}

export interface CustomerSupportTicket {
  id: string;
  businessId: string | null;
  raisedBy: string;
  category: string;
  subject: string;
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface CustomerSupportThread {
  ticket: {
    id: string;
    category: string;
    subject: string;
    status: string;
    priority: string;
    created_at: string;
  };
  messages: Array<{
    id: string;
    author_id: string;
    author_name: string;
    body: string;
    created_at: string;
  }>;
}

export interface ProviderSlotOption {
  startsAt: string;
  endsAt: string;
  available?: boolean;
  label?: string;
}

export function formatMoney(minor: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
}

export function formatIstDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

export function formatIstTimeOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

export function todayIstInput(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

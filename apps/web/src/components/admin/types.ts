export type AdminSectionId =
  | 'overview'
  | 'directory'
  | 'operations'
  | 'subscriptions'
  | 'announcements'
  | 'audit'
  | 'businesses'
  | 'plans'
  | 'finance'
  | 'support'
  | 'moderation'
  | 'settings';

export interface AdminUserProfile {
  fullName: string;
  email: string;
  verified: boolean;
  scope: 'customer' | 'business' | 'admin';
  businessId: string | null;
}

export interface OverviewStats {
  totalBusinesses: number;
  approvedBusinesses: number;
  pendingBusinesses: number;
  totalCustomers: number;
  totalAppointments: number;
  activeQueues: number;
  paidRevenueMinor: number;
}

export interface VerificationDocRow {
  id: string;
  docType: string;
  reviewedAt?: string;
  rejectionReason?: string;
  expiresOn?: string;
  createdAt?: string;
  storagePath: string;
  status: string;
  notes?: string | null;
}

export interface BranchSummary {
  address_line1?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
}

export interface ApplicationRow {
  id: string;
  name: string;
  slug: string;
  categoryCode: 'hospital' | 'salon' | 'gym';
  status: 'draft' | 'pending_review' | 'approved' | 'rejected' | 'suspended';
  contactEmail: string | null;
  mobileVerified?: boolean;
  teamSize?: string | null;
  assistedOnboarding?: boolean;
  detailsRequested?: boolean;
  published?: boolean;
  contactPhone: string | null;
  legalName: string;
  description: string;
  branch?: BranchSummary | null;
  ownerName: string;
  ownerEmail: string | null;
  metrics: {
    branches: number;
    customers: number;
    appointments: number;
    queues: number;
    waiting: number;
  };
  subscription: { plan: string; status: string; end: string | null } | null;
  createdAt: string;
  documents: VerificationDocRow[];
}

export interface DecisionResult {
  id: string;
  slug: string;
  status: string;
  email: string;
  website: string;
  staffUrl: string;
  activationUrl?: string;
  delivery?: 'sent' | 'manual';
}

export interface PlanRow {
  code: string;
  name: string;
  price_minor: number;
  currency: string;
  billing_interval: string;
  limits: Record<string, number>;
  features: Record<string, unknown>;
  commission_bps: number;
  is_active: boolean;
}

export interface ReconciliationRow {
  businessId: string;
  businessName: string;
  planCode: string;
  commissionBps: number;
  paidOrders: number;
  grossMinor: number;
  refundedMinor: number;
  platformCommissionMinor: number;
  businessNetPayoutMinor: number;
}

export interface ReconciliationSummary {
  windowDays: number;
  totals: {
    grossMinor: number;
    refundedMinor: number;
    platformCommissionMinor: number;
  };
  businesses: ReconciliationRow[];
}

export interface SupportTicketRow {
  id: string;
  business_id: string | null;
  business_name: string | null;
  raised_by: string;
  raised_by_name: string;
  category: string;
  subject: string;
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface SupportTicketMessage {
  id: string;
  author_id: string;
  author_name: string;
  body: string;
  created_at: string;
}

export interface SupportTicketThread {
  ticket: SupportTicketRow;
  messages: SupportTicketMessage[];
}

export interface ReviewRow {
  id: string;
  business_id: string;
  business_name: string;
  customer_name: string;
  rating: number;
  comment: string | null;
  business_response: string | null;
  status: 'published' | 'hidden';
  created_at: string;
}

export interface PlatformSettingRow {
  key: string;
  value: unknown;
  updated_at: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'businesses' | 'customers';
  publishedAt: string;
  publishedBy?: string;
}

export interface AuditLogRow {
  id: string;
  business_id: string | null;
  actor_user_id: string | null;
  actor_kind: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  reason: string | null;
  created_at: string;
}

export function formatInrMinor(minor: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
}

export function formatIst(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

export function isFreshAuthError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.message.toLowerCase().includes('sign in with your passkey again');
}

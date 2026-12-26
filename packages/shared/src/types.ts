import type {
  AppointmentPaymentStatus,
  AppointmentStatus,
  BusinessCategoryCode,
  BusinessStatus,
  CheckinResult,
  DomainKind,
  DomainSslStatus,
  MembershipAccessScope,
  MembershipBranchScope,
  MembershipDurationUnit,
  MembershipStartRule,
  MembershipStatus,
  PaymentOrderStatus,
  PermissionCode,
  QueueEntryStatus,
  QueueEntryType,
  QueueOfferStatus,
  QueuePriority,
  QueueSessionStatus,
  ResourceType,
  SalonWorkflowMode,
  SupportTicketPriority,
  SupportTicketStatus,
  WaitlistPolicy,
} from './constants';

export interface UserSummary {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  avatarUrl: string | null;
  platformRole: 'super_admin' | 'support' | 'finance' | null;
}

export interface MemberRoleContext {
  businessId: string;
  businessSlug: string;
  businessName: string;
  categoryCode: BusinessCategoryCode;
  memberId: string;
  roleCodes: string[];
  permissions: PermissionCode[];
  branchIds: string[]; // empty = all branches
  providerId: string | null;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  authProvider?: 'supabase' | 'local';
  user: UserSummary;
  memberships: MemberRoleContext[];
}

export interface BusinessSettings {
  waitlistPolicy?: WaitlistPolicy;
  waitlistOfferExpiryMinutes?: number;
  holdDurationMinutes?: number;
  cancellationWindowMinutes?: number;
  allowFamilyBookings?: boolean;
  allowGuestQueueWithoutAccount?: boolean;
  workflowMode?: SalonWorkflowMode;
  [key: string]: unknown;
}

export interface BusinessCardDto {
  id: string;
  categoryCode: BusinessCategoryCode;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  newRank?: number | null;
  trendingRank?: number | null;
  cities: string[];
  minConsultationFeeMinor: number | null;
  specializations: string[];
}

export interface BranchDto {
  id: string;
  businessId: string;
  name: string;
  slug: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  timezone: string;
  phone: string | null;
  operatingHours: Record<string, Array<[string, string]>>;
  status: 'active' | 'inactive';
}

export interface DepartmentDto {
  id: string;
  businessId: string;
  branchId: string;
  name: string;
  description: string | null;
}

export interface ProviderDto {
  id: string;
  businessId: string;
  displayName: string;
  providerType: 'doctor' | 'stylist' | 'beautician' | 'trainer' | 'other';
  specialization: string | null;
  qualifications: string[];
  experienceYears: number | null;
  bio: string | null;
  photoUrl: string | null;
  consultationFeeMinor: number | null;
  ratingAvg: number;
  ratingCount: number;
  branchIds: string[];
  departmentNames: string[];
}

export interface ServiceCategoryDto {
  id: string;
  businessId: string;
  name: string;
  sortOrder: number;
}

export interface ResourceDto {
  id: string;
  businessId: string;
  branchId: string;
  name: string;
  resourceType: ResourceType;
  isActive: boolean;
}

export interface ProviderServiceSkillDto {
  providerId: string;
  serviceId: string;
  priceOverrideMinor: number | null;
  durationOverrideMinutes: number | null;
}

export interface ServiceDto {
  branchIds?: string[];
  id: string;
  businessId: string;
  categoryId?: string | null;
  categoryName?: string | null;
  kind: 'consultation' | 'salon_service' | 'pt_session' | 'class' | 'other';
  name: string;
  description: string | null;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  priceMinor: number;
  currency: string;
  requiresOnlinePayment: boolean;
  allowPayAtLocation: boolean;
}

export interface FormFieldSchema {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'checkbox' | 'number';
  required?: boolean;
  options?: string[];
}

export interface BusinessPublicProfileDto {
  id: string;
  categoryCode: BusinessCategoryCode;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  brand: Record<string, unknown>;
  contactEmail: string | null;
  contactPhone: string | null;
  settings: BusinessSettings;
  ratingAvg: number;
  ratingCount: number;
  branches: BranchDto[];
  departments: DepartmentDto[];
  providers: ProviderDto[];
  serviceCategories?: ServiceCategoryDto[];
  services: ServiceDto[];
  resources?: ResourceDto[];
  providerServices?: ProviderServiceSkillDto[];
  intakeFields: FormFieldSchema[];
  reviews: Array<{
    id: string;
    rating: number;
    comment: string | null;
    customerName: string;
    businessResponse: string | null;
    createdAt: string;
  }>;
  membershipPlans?: Array<{
    id: string;
    name: string;
    description: string | null;
    durationUnit: 'day' | 'month' | 'year';
    durationCount: number;
    priceMinor: number;
    currency: string;
    benefits: string[];
  }>;
}

export interface AvailableSlotDto {
  startsAt: string; // ISO UTC
  endsAt: string;   // ISO UTC
  localTime: string; // HH:mm in branch timezone
  available: boolean;
  reservedForWalkIn?: boolean;
}

export interface AppointmentDto {
  id: string;
  businessId: string;
  businessName?: string;
  businessSlug?: string;
  branchId: string;
  branchName?: string;
  providerId: string;
  providerName?: string;
  serviceId: string;
  serviceName?: string;
  resourceId?: string | null;
  services?: Array<{
    serviceId: string;
    name: string;
    durationMinutes: number;
    priceMinor: number;
    position: number;
  }>;
  customerName: string;
  customerPhone: string | null;
  source: 'online' | 'reception' | 'phone' | 'waitlist';
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  reason?: string | null;
  intake?: Record<string, unknown>;
  priceMinor: number;
  currency: string;
  paymentStatus: AppointmentPaymentStatus;
  paymentOrderId: string | null;
  holdExpiresAt: string | null;
  createdAt: string;
}

export interface QueueSessionDto {
  id: string;
  businessId: string;
  branchId: string;
  branchName?: string;
  departmentId: string | null;
  departmentName?: string | null;
  providerId: string | null;
  providerName?: string | null;
  sessionDate: string;
  status: QueueSessionStatus;
  tokenPrefix: string;
  lastTokenNumber: number;
  avgServiceMinutes: number;
  walkinCapacity: number | null;
  nowServingEntryId: string | null;
  nowServingTokenLabel: string | null;
  delayMinutes: number;
}

export interface QueueEntryDto {
  id: string;
  businessId: string;
  queueSessionId: string;
  tokenNumber: number;
  tokenLabel: string;
  customerName: string;
  customerPhone: string | null;
  appointmentId: string | null;
  entryType: QueueEntryType;
  priority: QueuePriority;
  priorityRank: number;
  status: QueueEntryStatus;
  patientsAhead: number | null;
  estWaitMinutes: number | null;
  joinedAt: string;
  calledAt: string | null;
  serviceStartedAt: string | null;
  completedAt: string | null;
  notes: string | null;
}

export interface QueueOfferDto {
  id: string;
  queueSessionId: string;
  releasedAppointmentId: string;
  slotStartsAt: string;
  slotEndsAt: string;
  policy: WaitlistPolicy;
  status: QueueOfferStatus;
  expiresAt: string;
}

export interface PublicQueueTrackerDto {
  tokenLabel: string;
  status: QueueEntryStatus;
  priority: QueuePriority;
  patientsAhead: number | null;
  estWaitMinutes: number | null;
  nowServingTokenLabel: string | null;
  sessionStatus: QueueSessionStatus;
  delayMinutes: number;
  businessName: string;
  businessSlug: string;
  branchName: string;
  departmentName: string | null;
  providerName: string | null;
  joinedAt: string;
  activeOffer: QueueOfferDto | null;
}

export interface QueueSocketUpdatePayload {
  queueSessionId: string;
  reason: string;
  nowServingTokenLabel: string | null;
  delayMinutes: number;
  sessionStatus: QueueSessionStatus;
  timestamp: string;
}

export interface PaymentOrderDto {
  id: string;
  businessId: string;
  purpose: 'appointment' | 'membership' | 'class' | 'platform_subscription' | 'other';
  referenceType: string | null;
  referenceId: string | null;
  amountMinor: number;
  currency: string;
  provider: string;
  providerOrderId: string | null;
  status: PaymentOrderStatus;
  razorpayKeyId?: string | null;
  mockMode?: boolean;
  createdAt: string;
}

export interface CouponDto {
  id: string;
  businessId: string | null;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountMinor: number | null;
  minOrderMinor: number;
  appliesTo: string[];
  maxRedemptions: number | null;
  perUserLimit: number;
  redeemedCount: number;
  validFrom: string;
  validUntil: string | null;
  isActive: boolean;
}

export interface CouponValidationResult {
  valid: boolean;
  couponId: string;
  code: string;
  subtotalMinor: number;
  discountMinor: number;
  finalAmountMinor: number;
}

export interface FacilityDto {
  id: string;
  businessId: string;
  branchId: string;
  name: string;
  kind: string | null;
  capacity: number | null;
  isActive: boolean;
}

export interface MembershipPlanDto {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  durationUnit: MembershipDurationUnit;
  durationCount: number;
  priceMinor: number;
  currency: string;
  accessScope: MembershipAccessScope;
  branchScope: MembershipBranchScope;
  startRule: MembershipStartRule;
  maxFreezeDays: number;
  maxFreezeCount: number;
  graceDays: number;
  benefits: string[];
  facilityIds: string[];
  isActive: boolean;
}

export interface MembershipDto {
  id: string;
  businessId: string;
  businessName?: string;
  homeBranchId: string | null;
  homeBranchName?: string | null;
  customerName: string;
  planId: string;
  planName: string;
  status: MembershipStatus;
  startsOn: string | null;
  endsOn: string | null;
  totalFrozenDays: number;
  paymentOrderId: string | null;
  activatedAt: string | null;
  createdAt: string;
}

export interface CheckinScanResponse {
  result: CheckinResult;
  granted: boolean;
  attendanceId?: string;
  membershipId?: string | null;
  memberName?: string | null;
  planName?: string | null;
  detail?: string;
}

export interface ClassSessionDto {
  id: string;
  businessId: string;
  branchId: string;
  branchName?: string;
  facilityId: string | null;
  facilityName?: string | null;
  trainerProviderId: string | null;
  trainerName?: string | null;
  title: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  waitlistCapacity: number;
  bookedCount: number;
  waitlistedCount: number;
  status: 'scheduled' | 'cancelled' | 'completed';
}

export interface BusinessDomainDto {
  id: string;
  businessId: string;
  host: string;
  kind: DomainKind;
  isPrimary: boolean;
  verificationToken: string | null;
  verifiedAt: string | null;
  sslStatus: DomainSslStatus;
  createdAt: string;
}

export interface PlatformPlanDto {
  code: string;
  name: string;
  priceMinor: number;
  currency: string;
  billingInterval: 'month' | 'year';
  limits: Record<string, number>;
  features: Record<string, unknown>;
  commissionBps: number;
  isActive: boolean;
}

export interface SupportTicketDto {
  id: string;
  businessId: string | null;
  businessName?: string | null;
  raisedBy: string;
  raisedByName?: string;
  category: string;
  subject: string;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface AdminBusinessApplicationDto {
  metrics: { branches:number; customers:number; appointments:number; queues:number; waiting:number };
  subscription: { plan:string; status:string; end:string|null }|null;
  ownerEmail:string|null;
  id: string;
  name: string;
  slug: string;
  categoryCode: BusinessCategoryCode;
  status: BusinessStatus;
  contactEmail: string | null;
  contactPhone: string | null;
  ownerName: string;
  createdAt: string;
  documents: Array<{
    id: string;
    docType: string;
    storagePath: string;
    status: string;
  }>;
}

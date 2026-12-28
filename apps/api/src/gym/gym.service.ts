import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import {
  calculateMembershipEndDate,
  type CheckinResult,
  type CheckinScanResponse,
  type ClassSessionDto,
  type MembershipAccessScope,
  type MembershipBranchScope,
  type MembershipDto,
  type MembershipDurationUnit,
  type MembershipStartRule,
  type MembershipStatus,
} from '@turno/shared';
import { scheduleDate } from '../scheduling/shift-management';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import { RbacService } from '../rbac/rbac.service';
import {
  decryptMembershipSecret,
  encryptMembershipSecret,
  generateMembershipSecretHex,
  parseQrPass,
  signMembershipQrPass,
  verifyQrPassSignature,
} from './gym.crypto';

interface PlanSnapshot {
  id: string;
  name: string;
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
  chosenStartDate?: string | null;
}

@Injectable()
export class GymService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
  ) {}

  // ------------------------------------------------------------------
  // Facilities & Membership Catalogue
  // ------------------------------------------------------------------
  async listFacilities(userId: string, businessId: string, branchId?: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT f.id, f.business_id, f.branch_id, br.name AS branch_name,
                f.name, f.kind, f.capacity, f.is_active
         FROM facilities f
         JOIN business_branches br ON br.id = f.branch_id
         WHERE f.business_id = $1
           AND ($2::uuid IS NULL OR f.branch_id = $2)
         ORDER BY f.name ASC`,
        [businessId, branchId ?? null],
      );
      return res.rows;
    });
  }

  async createFacility(
    userId: string,
    businessId: string,
    input: { branchId: string; name: string; kind?: string; capacity?: number },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO facilities (business_id, branch_id, name, kind, capacity)
         VALUES ($1,$2,$3,$4,$5)
         RETURNING id, business_id, branch_id, name, kind, capacity, is_active`,
        [
          businessId,
          input.branchId,
          input.name.trim(),
          input.kind ?? null,
          input.capacity ?? null,
        ],
      );
      return res.rows[0];
    });
  }

  async listMembershipPlans(userId: string, businessId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT mp.*,
                COALESCE(
                  (SELECT array_agg(mpf.facility_id) FROM membership_plan_facilities mpf WHERE mpf.plan_id = mp.id),
                  '{}'
                ) AS facility_ids
         FROM membership_plans mp
         WHERE mp.business_id = $1
         ORDER BY mp.sort_order ASC, mp.price_minor ASC`,
        [businessId],
      );
      return res.rows;
    });
  }

  async createMembershipPlan(
    userId: string,
    businessId: string,
    input: {
      name: string;
      description?: string;
      durationUnit: MembershipDurationUnit;
      durationCount: number;
      priceMinor: number;
      currency?: string;
      accessScope?: MembershipAccessScope;
      branchScope?: MembershipBranchScope;
      startRule?: MembershipStartRule;
      maxFreezeDays?: number;
      maxFreezeCount?: number;
      graceDays?: number;
      benefits?: string[];
      facilityIds?: string[];
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO membership_plans (
           business_id, name, description, duration_unit, duration_count,
           price_minor, currency, access_scope, branch_scope, start_rule,
           max_freeze_days, max_freeze_count, grace_days, benefits
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
         RETURNING id`,
        [
          businessId,
          input.name.trim(),
          input.description ?? null,
          input.durationUnit,
          input.durationCount,
          input.priceMinor,
          input.currency ?? 'INR',
          input.accessScope ?? 'all_facilities',
          input.branchScope ?? 'single_branch',
          input.startRule ?? 'on_purchase',
          input.maxFreezeDays ?? 0,
          input.maxFreezeCount ?? 0,
          input.graceDays ?? 0,
          JSON.stringify(input.benefits ?? []),
        ],
      );
      const planId = res.rows[0].id;

      if (input.facilityIds && input.facilityIds.length > 0) {
        for (const facId of input.facilityIds) {
          await client.query(
            `INSERT INTO membership_plan_facilities (plan_id, facility_id, business_id)
             VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
            [planId, facId, businessId],
          );
        }
      }

      return { id: planId };
    });
  }

  // ------------------------------------------------------------------
  // Customer Membership Purchase, Activation & Renewal
  // ------------------------------------------------------------------
  async purchaseMembership(
    userId: string,
    input: {
      businessId: string;
      homeBranchId?: string;
      planId: string;
      chosenStartDate?: string;
      renewedFromId?: string;
    },
  ): Promise<MembershipDto> {
    return this.db.withUserTransaction(userId, async (client) => {
      const bizRes = await client.query<{ status: string }>(
        `SELECT status FROM businesses WHERE id = $1 AND settings->>'websitePublished' IS DISTINCT FROM 'false'`,
        [input.businessId],
      );
      if (!bizRes.rows[0] || bizRes.rows[0].status !== 'approved') {
        throw new NotFoundException('Gym is not available for membership purchase.');
      }

      if(input.renewedFromId){
        const prior = (await client.query(`SELECT greatest(m.ends_on+1,(now() AT TIME ZONE br.timezone)::date)::text AS start
          FROM memberships m JOIN business_branches br ON br.id=m.home_branch_id
          WHERE m.id=$1 AND m.customer_user_id=$2 AND m.business_id=$3 AND m.plan_id=$4 AND m.home_branch_id=$5
          AND br.status='active' AND m.status IN ('active','expired') FOR UPDATE OF m`,
          [input.renewedFromId,userId,input.businessId,input.planId,input.homeBranchId])).rows[0];
        if(!prior || (await client.query(`SELECT 1 FROM memberships WHERE renewed_from_id=$1 AND status<>'cancelled'
          UNION ALL SELECT 1 FROM membership_freezes WHERE membership_id=$1 AND status IN ('active','scheduled')`,[input.renewedFromId])).rowCount)
          throw new ConflictException('Membership is unavailable for renewal.');
        input={...input,chosenStartDate:prior.start};
      }
      const planRes = await client.query<{
        id: string;
        name: string;
        duration_unit: MembershipDurationUnit;
        duration_count: number;
        price_minor: string;
        currency: string;
        access_scope: MembershipAccessScope;
        branch_scope: MembershipBranchScope;
        start_rule: MembershipStartRule;
        max_freeze_days: number;
        max_freeze_count: number;
        grace_days: number;
      }>(
        `SELECT id, name, duration_unit, duration_count, price_minor::text, currency,
                access_scope, branch_scope, start_rule, max_freeze_days, max_freeze_count, grace_days
         FROM membership_plans
         WHERE id = $1 AND business_id = $2 AND is_active = true`,
        [input.planId, input.businessId],
      );
      const plan = planRes.rows[0];
      if (!plan) {
        throw new NotFoundException('Membership plan not found.');
      }

      if (
        plan.start_rule === 'chosen_date' &&
        (!input.chosenStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.chosenStartDate))
      ) {
        throw new BadRequestException(
          'chosenStartDate (YYYY-MM-DD) is required for this plan.',
        );
      }

      const usrRes = await client.query<{
        full_name: string;
        phone: string | null;
        email: string | null;
      }>(`SELECT full_name, phone, email FROM users WHERE id = $1`, [userId]);
      const usr = usrRes.rows[0];
      if (!usr) {
        throw new NotFoundException('User not found.');
      }

      const bcRes = await client.query<{ id: string }>(
        `INSERT INTO business_customers (business_id, user_id, full_name, phone, email, last_seen_at)
         VALUES ($1,$2,$3,$4,$5,now())
         ON CONFLICT (business_id, user_id) WHERE user_id IS NOT NULL
         DO UPDATE SET last_seen_at = now()
         RETURNING id`,
        [input.businessId, userId, usr.full_name, usr.phone, usr.email],
      );

      let homeBranchId = input.homeBranchId ?? null;
      if (!homeBranchId) {
        const brRes = await client.query<{ id: string }>(
          `SELECT id FROM business_branches WHERE business_id = $1 AND status = 'active' ORDER BY created_at ASC LIMIT 1`,
          [input.businessId],
        );
        homeBranchId = brRes.rows[0]?.id ?? null;
      }

      const snapshot: PlanSnapshot = {
        id: plan.id,
        name: plan.name,
        durationUnit: plan.duration_unit,
        durationCount: plan.duration_count,
        priceMinor: Number(plan.price_minor),
        currency: plan.currency,
        accessScope: plan.access_scope,
        branchScope: plan.branch_scope,
        startRule: input.renewedFromId ? 'chosen_date' : plan.start_rule,
        maxFreezeDays: plan.max_freeze_days,
        maxFreezeCount: plan.max_freeze_count,
        graceDays: plan.grace_days,
        chosenStartDate: input.chosenStartDate ?? null,
      };

      const mRes = await client.query<{ id: string }>(
        `INSERT INTO memberships (
           business_id, home_branch_id, business_customer_id, customer_user_id,
           plan_id, plan_snapshot, status, renewed_from_id
         ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,'pending_payment',$7)
         RETURNING id`,
        [
          input.businessId,
          homeBranchId,
          bcRes.rows[0].id,
          userId,
          plan.id,
          JSON.stringify(snapshot),
          input.renewedFromId ?? null,
        ],
      );

      return this.fetchMembershipDto(client, mRes.rows[0].id);
    });
  }

  /**
   * Called strictly by verified webhook / payment reconciliation, never by frontend redirect.
   */
  async activateMembershipOnPayment(
    client: PoolClient,
    membershipId: string,
    paymentOrderId: string,
    deskStart?: string,
  ): Promise<void> {
    const mRes = await client.query<{
      id: string;
      business_id: string;
      customer_user_id: string | null;
      status: MembershipStatus;
      plan_snapshot: PlanSnapshot;
    }>(
      `SELECT id, business_id, customer_user_id, status, plan_snapshot
       FROM memberships WHERE id = $1 FOR UPDATE`,
      [membershipId],
    );
    const m = mRes.rows[0];
    if (!m || m.status !== 'pending_payment') {
      return;
    }

    const snap = m.plan_snapshot;
    const todayIso = new Date().toISOString().slice(0, 10);
    const startsOn = deskStart ?? (
      snap.startRule === 'chosen_date' && snap.chosenStartDate
        ? snap.chosenStartDate
        : todayIso);
    const endsOn = calculateMembershipEndDate(
      startsOn,
      snap.durationUnit,
      snap.durationCount,
    );

    await client.query(
      `UPDATE memberships
       SET status = 'active',
           starts_on = $2::date,
           ends_on = $3::date,
           payment_order_id = $4,
           activated_at = now()
       WHERE id = $1`,
      [m.id, startsOn, endsOn, paymentOrderId],
    );

    // Create rotating QR credential if none active
    const credExists = await client.query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM membership_credentials WHERE membership_id = $1 AND revoked_at IS NULL
       ) AS exists`,
      [m.id],
    );
    if (!credExists.rows[0]?.exists) {
      const cfg = loadConfig();
      const rawSecret = generateMembershipSecretHex();
      const encrypted = encryptMembershipSecret(rawSecret, cfg.jwtSecret);
      await client.query(
        `INSERT INTO membership_credentials (business_id, membership_id, secret_encrypted, version)
         VALUES ($1,$2,$3,1)`,
        [m.business_id, m.id, encrypted],
      );
    }

    await client.query(
      `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
       VALUES ($1,'membership',$2,'membership.activated',$3::jsonb)`,
      [
        m.business_id,
        m.id,
        JSON.stringify({
          customerUserId: m.customer_user_id,
          startsOn,
          endsOn,
          planName: snap.name,
        }),
      ],
    );
  }

  // ------------------------------------------------------------------
  // Digital Membership Card & Short-Lived Signed QR Pass
  // ------------------------------------------------------------------
  async getMembershipQrPass(userId: string, membershipId: string, desk?: {business:string;branch:string}) {
    const cfg = loadConfig();
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        customer_user_id: string | null;
        status: MembershipStatus;
        starts_on: string | null;
        ends_on: string | null;
        plan_snapshot: PlanSnapshot;
        secret_encrypted: Buffer | null;
        version: number | null;
        eligible_today: boolean;
      }>(
        `SELECT m.id, m.business_id, m.customer_user_id, m.status,
                m.starts_on::text, m.ends_on::text, m.plan_snapshot,
                mc.secret_encrypted, mc.version,
                EXISTS(SELECT 1 FROM business_branches br WHERE br.id=m.home_branch_id
                  AND (now() AT TIME ZONE br.timezone)::date BETWEEN m.starts_on AND m.ends_on
                  AND NOT EXISTS(SELECT 1 FROM membership_freezes f WHERE f.membership_id=m.id AND f.status IN ('active','scheduled')
                    AND (now() AT TIME ZONE br.timezone)::date BETWEEN f.starts_on AND f.ends_on)) AS eligible_today
         FROM memberships m
         LEFT JOIN membership_credentials mc
           ON mc.membership_id = m.id AND mc.revoked_at IS NULL
         WHERE m.id = $1 AND ($2::uuid IS NULL OR (m.business_id=$2 AND m.home_branch_id=$3))`,
        [membershipId,desk?.business,desk?.branch],
      );
      const row = res.rows[0];
      if(desk && !await this.rbac.hasPermissions(userId,desk.business,desk.branch,['membership.manage'],client))
        throw new ForbiddenException();
      if (!row || (!desk && row.customer_user_id !== userId)) {
        throw new NotFoundException('Membership not found.');
      }
      if (row.status !== 'active') {
        throw new ConflictException(
          `QR check-in pass is unavailable while membership is "${row.status}".`,
        );
      }
      if (!row.eligible_today) {
        throw new ConflictException('QR check-in pass is unavailable outside the active membership dates or during a freeze.');
      }
      if (!row.secret_encrypted || !row.version) {
        throw new ConflictException('No active QR credential for this membership.');
      }

      const rawSecret = decryptMembershipSecret(
        row.secret_encrypted,
        cfg.jwtSecret,
      );
      const qrPayload = signMembershipQrPass(row.id, row.version, rawSecret);

      return {
        membershipId: row.id,
        planName: row.plan_snapshot.name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
        qrPayload,
        expiresInSeconds: 120,
      };
    });
  }

  async rotateCredential(
    userId: string,
    businessId: string,
    membershipId: string,
  ) {
    const cfg = loadConfig();
    return this.db.withUserTransaction(userId, async (client) => {
      const prevRes = await client.query<{ version: number }>(
        `UPDATE membership_credentials
         SET revoked_at = now()
         WHERE membership_id = $1 AND business_id = $2 AND revoked_at IS NULL
         RETURNING version`,
        [membershipId, businessId],
      );
      const nextVersion = (prevRes.rows[0]?.version ?? 0) + 1;
      const rawSecret = generateMembershipSecretHex();
      const encrypted = encryptMembershipSecret(rawSecret, cfg.jwtSecret);

      await client.query(
        `INSERT INTO membership_credentials (business_id, membership_id, secret_encrypted, version)
         VALUES ($1,$2,$3,$4)`,
        [businessId, membershipId, encrypted, nextVersion],
      );
      return { membershipId, version: nextVersion };
    });
  }

  // ------------------------------------------------------------------
  // QR & Manual Check-In / Check-Out Verification
  // ------------------------------------------------------------------
  async scanMembershipQr(
    staffUserId: string,
    businessId: string,
    input: { branchId: string; facilityId?: string; qrPayload: string },
  ): Promise<CheckinScanResponse> {
    await this.rbac.assertPermissions(staffUserId, businessId, input.branchId, [
      'membership.checkin',
    ]);

    const parsed = parseQrPass(input.qrPayload);
    if (!parsed) {
      await this.recordAttemptStandalone(businessId, input.branchId, null, 'invalid_code', 'Malformed QR pass', staffUserId);
      return { result: 'invalid_code', granted: false, detail: 'Malformed QR pass.' };
    }

    const cfg = loadConfig();

    return this.db.withUserTransaction(staffUserId, async (client) => {
      const mRes = await client.query<{
        id: string;
        business_id: string;
        home_branch_id: string | null;
        plan_id: string;
        plan_snapshot: PlanSnapshot;
        status: MembershipStatus;
        starts_on: string | null;
        ends_on: string | null;
        customer_name: string;
        secret_encrypted: Buffer | null;
        cred_version: number | null;
      }>(
        `SELECT m.id, m.business_id, m.home_branch_id, m.plan_id, m.plan_snapshot,
                m.status, m.starts_on::text, m.ends_on::text,
                bc.full_name AS customer_name,
                mc.secret_encrypted, mc.version AS cred_version
         FROM memberships m
         JOIN business_customers bc ON bc.id = m.business_customer_id
         LEFT JOIN membership_credentials mc
           ON mc.membership_id = m.id AND mc.revoked_at IS NULL
         WHERE m.id = $1 AND m.business_id = $2
         FOR UPDATE OF m`,
        [parsed.membershipId, businessId],
      );
      const m = mRes.rows[0];
      if (!m || !m.secret_encrypted || m.cred_version !== parsed.version) {
        await this.recordAttempt(client, businessId, input.branchId, parsed.membershipId, 'invalid_code', 'Credential mismatch or missing', staffUserId);
        return { result: 'invalid_code', granted: false, detail: 'Invalid or rotated QR credential.' };
      }

      const rawSecret = decryptMembershipSecret(m.secret_encrypted, cfg.jwtSecret);
      const sigCheck = verifyQrPassSignature(parsed, rawSecret);
      if (!sigCheck.valid) {
        const resCode: CheckinResult =
          sigCheck.reason === 'expired' ? 'invalid_code' : 'invalid_code';
        await this.recordAttempt(
          client,
          businessId,
          input.branchId,
          m.id,
          resCode,
          sigCheck.reason === 'expired' ? 'Short-lived QR code expired' : 'Invalid HMAC signature',
          staffUserId,
        );
        return {
          result: resCode,
          granted: false,
          membershipId: m.id,
          detail:
            sigCheck.reason === 'expired'
              ? 'QR code expired. Please refresh digital pass.'
              : 'Invalid QR signature.',
        };
      }

      // Replay protection: reject duplicate nonce
      const replayKey = `nonce:${parsed.nonce}:${parsed.iatSec}`;
      const replayRes = await client.query<{ exists: boolean }>(
        `SELECT EXISTS(
           SELECT 1 FROM checkin_attempts
           WHERE membership_id = $1 AND detail = $2 AND result = 'granted'
         ) AS exists`,
        [m.id, replayKey],
      );
      if (replayRes.rows[0]?.exists) {
        await this.recordAttempt(client, businessId, input.branchId, m.id, 'replayed', replayKey, staffUserId);
        return {
          result: 'replayed',
          granted: false,
          membershipId: m.id,
          detail: 'QR pass already used. Refresh for a new code.',
        };
      }

      const branch = (await client.query(`SELECT (now() AT TIME ZONE timezone)::date::text AS today FROM business_branches
        WHERE business_id=$1 AND id=$2 AND status='active' AND ($3::uuid IS NULL OR EXISTS(
          SELECT 1 FROM facilities WHERE id=$3 AND branch_id=$2 AND is_active))`,[businessId,input.branchId,input.facilityId])).rows[0];
      if (!branch) throw new BadRequestException('Branch or facility unavailable.');
      const todayIso:string = branch.today;
      if (m.starts_on && todayIso < m.starts_on) {
        await this.recordAttempt(client,businessId,input.branchId,m.id,'suspended','Term has not started',staffUserId);
        return {result:'suspended',granted:false,detail:'Membership starts on '+m.starts_on+'.'};
      }
      if ((await client.query("SELECT 1 FROM attendance_records WHERE membership_id=$1 AND checked_out_at IS NULL",[m.id])).rowCount) {
        await this.recordAttempt(client,businessId,input.branchId,m.id,'replayed','Already checked in',staffUserId);
        return {result:'replayed',granted:false,detail:'Already checked in. Check out before returning.'};
      }
      if ((await client.query(`SELECT 1 FROM membership_freezes WHERE membership_id=$1
          AND status='scheduled' AND $2::date BETWEEN starts_on AND ends_on`,[m.id,todayIso])).rowCount) m.status='frozen';
      // Membership status checks
      if (m.status === 'frozen') {
        await this.recordAttempt(client, businessId, input.branchId, m.id, 'frozen', 'Membership is frozen', staffUserId);
        return { result: 'frozen', granted: false, membershipId: m.id, memberName: m.customer_name, detail: 'Membership is currently frozen.' };
      }
      if (m.status === 'expired') {
        await this.recordAttempt(client, businessId, input.branchId, m.id, 'expired', 'Membership expired', staffUserId);
        return { result: 'expired', granted: false, membershipId: m.id, memberName: m.customer_name, detail: 'Membership has expired.' };
      }
      if (m.status !== 'active') {
        await this.recordAttempt(client, businessId, input.branchId, m.id, 'suspended', `Status is ${m.status}`, staffUserId);
        return { result: 'suspended', granted: false, membershipId: m.id, memberName: m.customer_name, detail: `Membership is ${m.status}.` };
      }

      // Validity period + grace days check
      if (m.ends_on) {
        const graceDays = m.plan_snapshot.graceDays ?? 0;
        const endPlusGrace = new Date(`${m.ends_on}T00:00:00Z`);
        endPlusGrace.setUTCDate(endPlusGrace.getUTCDate() + graceDays);
        if (todayIso > endPlusGrace.toISOString().slice(0, 10)) {
          await client.query(`UPDATE memberships SET status = 'expired' WHERE id = $1`, [m.id]);
          await this.recordAttempt(client, businessId, input.branchId, m.id, 'expired', 'Past validity period', staffUserId);
          return { result: 'expired', granted: false, membershipId: m.id, memberName: m.customer_name, detail: 'Membership validity period has ended.' };
        }
      }

      // Branch permission check
      if (
        m.plan_snapshot.branchScope === 'single_branch' &&
        m.home_branch_id &&
        m.home_branch_id !== input.branchId
      ) {
        await this.recordAttempt(client, businessId, input.branchId, m.id, 'wrong_branch', 'Single-branch plan used at another branch', staffUserId);
        return { result: 'wrong_branch', granted: false, membershipId: m.id, memberName: m.customer_name, detail: 'Membership is restricted to its home branch.' };
      }

      if (!input.facilityId && m.plan_snapshot.accessScope==='selected_facilities') {
        await this.recordAttempt(client,businessId,input.branchId,m.id,'no_facility_access','Select a facility',staffUserId);
        return {result:'no_facility_access',granted:false,detail:'Select a facility for this plan.'};
      }
      // Facility access check
      if (
        input.facilityId &&
        m.plan_snapshot.accessScope === 'selected_facilities'
      ) {
        const facOk = await client.query<{ exists: boolean }>(
          `SELECT EXISTS(
             SELECT 1 FROM membership_plan_facilities
             WHERE plan_id = $1 AND facility_id = $2 AND business_id = $3
           ) AS exists`,
          [m.plan_id, input.facilityId, businessId],
        );
        if (!facOk.rows[0]?.exists) {
          await this.recordAttempt(client, businessId, input.branchId, m.id, 'no_facility_access', `Facility ${input.facilityId} not included`, staffUserId);
          return { result: 'no_facility_access', granted: false, membershipId: m.id, memberName: m.customer_name, detail: 'Plan does not include access to this facility.' };
        }
      }

      // Handle on_first_checkin start_rule shift on very first scan
      if (m.plan_snapshot.startRule === 'on_first_checkin') {
        const priorAtt = await client.query<{ exists: boolean }>(
          `SELECT EXISTS(SELECT 1 FROM attendance_records WHERE membership_id = $1) AS exists`,
          [m.id],
        );
        if (!priorAtt.rows[0]?.exists) {
          const newEnd = calculateMembershipEndDate(
            todayIso,
            m.plan_snapshot.durationUnit,
            m.plan_snapshot.durationCount,
          );
          await client.query(
            `UPDATE memberships SET starts_on = $2::date, ends_on = $3::date WHERE id = $1`,
            [m.id, todayIso, newEnd],
          );
        }
      }

      const attRes = await client.query<{ id: string }>(
        `INSERT INTO attendance_records (business_id, branch_id, membership_id, facility_id, method, scanned_by)
         VALUES ($1,$2,$3,$4,'qr',$5)
         RETURNING id`,
        [businessId, input.branchId, m.id, input.facilityId ?? null, staffUserId],
      );

      await this.recordAttempt(client, businessId, input.branchId, m.id, 'granted', replayKey, staffUserId);

      return {
        result: 'granted',
        granted: true,
        attendanceId: attRes.rows[0].id,
        membershipId: m.id,
        memberName: m.customer_name,
        planName: m.plan_snapshot.name,
      };
    });
  }

  async checkoutAttendance(
    userId: string,
    businessId: string,
    attendanceId: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `UPDATE attendance_records
         SET checked_out_at = COALESCE(checked_out_at, now())
         WHERE id = $1 AND business_id = $2
         RETURNING id, checked_in_at, checked_out_at`,
        [attendanceId, businessId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Attendance record not found.');
      }
      return res.rows[0];
    });
  }

  // ------------------------------------------------------------------
  // Membership Freeze / Pause
  // ------------------------------------------------------------------
  async requestFreeze(
    userId: string,
    membershipId: string,
    input: { startsOn: string; endsOn: string; reason?: string },
    desk?: {business:string;branch:string},
  ) {
    scheduleDate(input.startsOn);scheduleDate(input.endsOn);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.endsOn) ||
      input.endsOn < input.startsOn
    ) {
      throw new BadRequestException('Invalid freeze date range.');
    }

    const daysRequested =
      Math.round(
        (new Date(`${input.endsOn}T00:00:00Z`).getTime() -
          new Date(`${input.startsOn}T00:00:00Z`).getTime()) /
          86_400_000,
      ) + 1;

    return this.db.withUserTransaction(userId, async (client) => {
      const mRes = await client.query<{
        id: string;
        business_id: string;
        customer_user_id: string | null;
        status: MembershipStatus;
        total_frozen_days: number;
        plan_snapshot: PlanSnapshot;
      }>(
        `SELECT id, business_id, customer_user_id, status, total_frozen_days, plan_snapshot
         FROM memberships WHERE id = $1 FOR UPDATE`,
        [membershipId],
      );
      const m = mRes.rows[0];
      if (!m) {
        throw new NotFoundException('Membership not found.');
      }

      const term=(await client.query(`SELECT m.home_branch_id,m.starts_on::text,m.ends_on::text,(now() AT TIME ZONE br.timezone)::date::text AS today,
        EXISTS(SELECT 1 FROM memberships n WHERE n.renewed_from_id=m.id AND n.status!='cancelled') AS renewed
        FROM memberships m JOIN business_branches br ON br.id=m.home_branch_id WHERE m.id=$1`,[m.id])).rows[0];
      if(!term || (desk && (desk.business!==m.business_id || desk.branch!==term.home_branch_id))) throw new NotFoundException('Membership unavailable.');
      if ((desk || m.customer_user_id!==userId) && !await this.rbac.hasPermissions(userId,m.business_id,term.home_branch_id,['membership.manage'],client)) throw new ForbiddenException();
      if (term.renewed || input.startsOn<term.today || input.startsOn<term.starts_on || input.endsOn>term.ends_on)
        throw new ConflictException('Freeze dates must be within an unrenewed membership and cannot be in the past.');
      if ((await client.query("SELECT 1 FROM membership_freezes WHERE membership_id=$1 AND status IN ('active','scheduled')",[m.id])).rowCount)
        throw new ConflictException('Finish or cancel the existing freeze first.');

      if (m.status !== 'active') {
        throw new ConflictException(
          `Only active memberships can be frozen (current: ${m.status}).`,
        );
      }

      const freezeCountRes = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM membership_freezes
         WHERE membership_id = $1 AND status <> 'cancelled'`,
        [m.id],
      );
      const usedCount = Number(freezeCountRes.rows[0]?.cnt ?? 0);
      if (usedCount >= m.plan_snapshot.maxFreezeCount) {
        throw new BadRequestException(
          `Freeze limit reached (${m.plan_snapshot.maxFreezeCount} freezes allowed).`,
        );
      }
      if (
        m.total_frozen_days + daysRequested >
        m.plan_snapshot.maxFreezeDays
      ) {
        throw new BadRequestException(
          `Exceeds remaining freeze days (max ${m.plan_snapshot.maxFreezeDays} days).`,
        );
      }

      const todayIso = term.today;
      const immediate = input.startsOn <= todayIso;

      const fRes = await client.query<{ id: string; status: string }>(
        `INSERT INTO membership_freezes (
           business_id, membership_id, starts_on, ends_on, status, reason, approved_by
         ) VALUES ($1,$2,$3::date,$4::date,$5,$6,$7)
         RETURNING id, status`,
        [
          m.business_id,
          m.id,
          input.startsOn,
          input.endsOn,
          immediate ? 'active' : 'scheduled',
          input.reason ?? null,
          userId,
        ],
      );

      if (immediate) {
        await client.query(
          `UPDATE memberships SET status = 'frozen' WHERE id = $1`,
          [m.id],
        );
      }

      return {
        freezeId: fRes.rows[0].id,
        status: fRes.rows[0].status,
        daysRequested,
      };
    });
  }

  // ------------------------------------------------------------------
  // Trainers, Group Classes & Waitlists
  // ------------------------------------------------------------------
  async assignTrainer(
    userId: string,
    businessId: string,
    membershipId: string,
    providerId: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `INSERT INTO trainer_assignments (business_id, membership_id, provider_id, is_active)
         VALUES ($1,$2,$3,true)
         ON CONFLICT (membership_id, provider_id) WHERE is_active
         DO NOTHING
         RETURNING id, membership_id, provider_id`,
        [businessId, membershipId, providerId],
      );
      return res.rows[0] ?? { membership_id: membershipId, provider_id: providerId };
    });
  }

  async listPublicClasses(slug: string, branchId?: string): Promise<ClassSessionDto[]> {
    return this.db.withServiceTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        business_id: string;
        branch_id: string;
        branch_name: string;
        facility_id: string | null;
        facility_name: string | null;
        trainer_provider_id: string | null;
        trainer_name: string | null;
        title: string;
        starts_at: string;
        ends_at: string;
        capacity: number;
        waitlist_capacity: number;
        booked_count: number;
        waitlisted_count: number;
        status: 'scheduled' | 'cancelled' | 'completed';
      }>(
        `SELECT cs.id, cs.business_id, cs.branch_id, br.name AS branch_name,
                cs.facility_id, f.name AS facility_name,
                cs.trainer_provider_id, pp.display_name AS trainer_name,
                cs.title, cs.starts_at::text, cs.ends_at::text,
                cs.capacity, cs.waitlist_capacity, cs.status,
                (SELECT count(*)::int FROM class_bookings cb WHERE cb.class_session_id = cs.id AND cb.status IN ('booked','attended','no_show')) AS booked_count,
                (SELECT count(*)::int FROM class_bookings cb WHERE cb.class_session_id = cs.id AND cb.status = 'waitlisted') AS waitlisted_count
         FROM class_sessions cs
         JOIN businesses b ON b.id = cs.business_id
         JOIN business_branches br ON br.id = cs.branch_id
         LEFT JOIN facilities f ON f.id = cs.facility_id
         LEFT JOIN provider_profiles pp ON pp.id = cs.trainer_provider_id
         WHERE b.slug = $1::citext
           AND b.status = 'approved' AND b.settings->>'websitePublished' IS DISTINCT FROM 'false'
           AND cs.status = 'scheduled'
           AND cs.starts_at > now() AND br.status='active'
           AND ($2::uuid IS NULL OR cs.branch_id = $2)
         ORDER BY cs.starts_at ASC
         LIMIT 50`,
        [slug.trim(), branchId ?? null],
      );

      return res.rows.map((r) => ({
        id: r.id,
        businessId: r.business_id,
        branchId: r.branch_id,
        branchName: r.branch_name,
        facilityId: r.facility_id,
        facilityName: r.facility_name,
        trainerProviderId: r.trainer_provider_id,
        trainerName: r.trainer_name,
        title: r.title,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        capacity: r.capacity,
        waitlistCapacity: r.waitlist_capacity,
        bookedCount: r.booked_count,
        waitlistedCount: r.waitlisted_count,
        status: r.status,
      }));
    });
  }

  async createClassSession(
    userId: string,
    businessId: string,
    input: {
      branchId: string;
      facilityId?: string;
      serviceId?: string;
      trainerProviderId?: string;
      title: string;
      startsAt: string;
      endsAt: string;
      capacity: number;
      waitlistCapacity?: number;
    },
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO class_sessions (
           business_id, branch_id, facility_id, service_id, trainer_provider_id,
           title, starts_at, ends_at, capacity, waitlist_capacity
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9,$10)
         RETURNING id`,
        [
          businessId,
          input.branchId,
          input.facilityId ?? null,
          input.serviceId ?? null,
          input.trainerProviderId ?? null,
          input.title.trim(),
          input.startsAt,
          input.endsAt,
          input.capacity,
          input.waitlistCapacity ?? 0,
        ],
      );
      return { id: res.rows[0].id };
    });
  }

  async bookClassSession(
    userId: string,
    classSessionId: string,
    membershipId?: string,
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const csRes = await client.query<{
        id: string;
        business_id: string;
        capacity: number;
        waitlist_capacity: number;
        status: string;
      }>(
        `SELECT id, business_id, capacity, waitlist_capacity, status
         FROM class_sessions WHERE id = $1 AND starts_at>now()
           AND business_id IN (SELECT id FROM businesses WHERE status='approved' AND settings->>'websitePublished' IS DISTINCT FROM 'false')
           AND branch_id IN (SELECT id FROM business_branches WHERE status='active') FOR UPDATE`,
        [classSessionId],
      );
      const cs = csRes.rows[0];
      if (!cs || cs.status !== 'scheduled') {
        throw new NotFoundException('Class session not available.');
      }

      if(membershipId && !(await client.query(`SELECT m.id FROM memberships m JOIN class_sessions cs ON cs.business_id=m.business_id
        JOIN business_branches br ON br.id=cs.branch_id WHERE cs.id=$1 AND m.id=$2 AND m.customer_user_id=$3 AND m.status='active'
        AND (m.home_branch_id=cs.branch_id OR m.plan_snapshot->>'branchScope'<>'single_branch')
        AND (cs.starts_at AT TIME ZONE br.timezone)::date BETWEEN m.starts_on AND m.ends_on
        AND NOT EXISTS(SELECT 1 FROM membership_freezes f WHERE f.membership_id=m.id AND f.status IN ('active','scheduled')
          AND (cs.starts_at AT TIME ZONE br.timezone)::date BETWEEN f.starts_on AND f.ends_on) FOR UPDATE OF m`,[cs.id,membershipId,userId])).rowCount)
        throw new ConflictException('This membership does not cover that class.');
      if((await client.query("SELECT 1 FROM class_bookings WHERE class_session_id=$1 AND customer_user_id=$2 AND status IN ('booked','waitlisted')",[cs.id,userId])).rowCount)
        throw new ConflictException('You already have a place in this class.');
      const counts = await client.query<{
        booked_cnt: string;
        waitlisted_cnt: string;
        max_pos: string | null;
      }>(
        `SELECT
           count(*) FILTER (WHERE status IN ('booked','attended','no_show'))::text AS booked_cnt,
           count(*) FILTER (WHERE status = 'waitlisted')::text AS waitlisted_cnt,
           MAX(waitlist_position)::text AS max_pos
         FROM class_bookings WHERE class_session_id = $1`,
        [cs.id],
      );
      const bookedCnt = Number(counts.rows[0]?.booked_cnt ?? 0);
      const waitlistedCnt = Number(counts.rows[0]?.waitlisted_cnt ?? 0);

      let bookingStatus: 'booked' | 'waitlisted' = 'booked';
      let waitlistPos: number | null = null;
      if (bookedCnt >= cs.capacity) {
        if (waitlistedCnt >= cs.waitlist_capacity) {
          throw new ConflictException('Class and waitlist are both full.');
        }
        bookingStatus = 'waitlisted';
        waitlistPos = Number(counts.rows[0]?.max_pos ?? 0) + 1;
      }

      const usrRes = await client.query<{
        full_name: string;
        phone: string | null;
        email: string | null;
      }>(`SELECT full_name, phone, email FROM users WHERE id = $1`, [userId]);
      const usr = usrRes.rows[0];
      if (!usr) throw new NotFoundException('User not found.');

      const bcRes = await client.query<{ id: string }>(
        `INSERT INTO business_customers (business_id, user_id, full_name, phone, email, last_seen_at)
         VALUES ($1,$2,$3,$4,$5,now())
         ON CONFLICT (business_id, user_id) WHERE user_id IS NOT NULL
         DO UPDATE SET last_seen_at = now()
         RETURNING id`,
        [cs.business_id, userId, usr.full_name, usr.phone, usr.email],
      );

      const bkRes = await client.query<{ id: string }>(
        `INSERT INTO class_bookings (
           business_id, class_session_id, business_customer_id, customer_user_id,
           membership_id, status, waitlist_position
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING id`,
        [
          cs.business_id,
          cs.id,
          bcRes.rows[0].id,
          userId,
          membershipId ?? null,
          bookingStatus,
          waitlistPos,
        ],
      );

      return {
        bookingId: bkRes.rows[0].id,
        status: bookingStatus,
        waitlistPosition: waitlistPos,
      };
    });
  }

  async cancelClassBooking(userId: string, classSessionId: string) {
    return this.db.withUserTransaction(userId, async (client) => {
      if(!(await client.query("SELECT id FROM class_sessions WHERE id=$1 AND status='scheduled' AND starts_at>now() FOR UPDATE",[classSessionId])).rowCount)
        throw new ConflictException('Only upcoming classes can be cancelled.');
      const bkRes = await client.query<{
        id: string;
        business_id: string;
        status: string;
      }>(
        `SELECT id, business_id, status
         FROM class_bookings
         WHERE class_session_id = $1 AND customer_user_id = $2
           AND status IN ('booked','waitlisted')
         FOR UPDATE`,
        [classSessionId, userId],
      );
      const bk = bkRes.rows[0];
      if (!bk) {
        throw new NotFoundException('Active class booking not found.');
      }

      await client.query(
        `UPDATE class_bookings SET status = 'cancelled' WHERE id = $1`,
        [bk.id],
      );

      // Promote next waitlisted member if a confirmed spot opened
      let promotedBookingId: string | null = null;
      if (bk.status === 'booked') {
        const nextWait = await client.query<{
          id: string;
          customer_user_id: string | null;
        }>(
          `SELECT id, customer_user_id
           FROM class_bookings
           WHERE class_session_id = $1 AND status = 'waitlisted'
           ORDER BY waitlist_position ASC, booked_at ASC
           LIMIT 1
           FOR UPDATE SKIP LOCKED`,
          [classSessionId],
        );
        if (nextWait.rows[0]) {
          promotedBookingId = nextWait.rows[0].id;
          await client.query(
            `UPDATE class_bookings SET status = 'booked', waitlist_position = NULL WHERE id = $1`,
            [promotedBookingId],
          );
          await client.query(
            `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
             VALUES ($1,'class_booking',$2,'class.waitlist_promoted',$3::jsonb)`,
            [
              bk.business_id,
              promotedBookingId,
              JSON.stringify({
                customerUserId: nextWait.rows[0].customer_user_id,
                classSessionId,
              }),
            ],
          );
        }
      }

      await client.query(`UPDATE class_bookings cb SET waitlist_position=q.pos FROM
        (SELECT id,row_number() OVER (ORDER BY waitlist_position,booked_at)::int AS pos FROM class_bookings
         WHERE class_session_id=$1 AND status='waitlisted') q WHERE cb.id=q.id`,[classSessionId]);
      return { cancelled: true, promotedBookingId };
    });
  }

  async markClassAttendance(
    userId: string,
    businessId: string,
    classSessionId: string,
    bookingId: string,
    status: 'attended' | 'no_show',
  ) {
    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `UPDATE class_bookings
         SET status = $4
         WHERE id = $1 AND business_id = $2 AND class_session_id = $3
         RETURNING id, status`,
        [bookingId, businessId, classSessionId, status],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Class booking not found.');
      }
      return res.rows[0];
    });
  }

  // ------------------------------------------------------------------
  // Gym Attendance, Peak-Hour & Utilization Report
  // ------------------------------------------------------------------
  async getGymReport(userId: string, businessId: string, days = 30) {
    const windowDays = Math.min(Math.max(days, 1), 365);
    return this.db.withUserTransaction(userId, async (client) => {
      const [membershipCounts, dailyAttendance, peakHours, deniedScans] =
        await Promise.all([
          client.query<{
            active: string;
            frozen: string;
            expired: string;
            pending_payment: string;
          }>(
            `SELECT
               count(*) FILTER (WHERE status = 'active')::text AS active,
               count(*) FILTER (WHERE status = 'frozen')::text AS frozen,
               count(*) FILTER (WHERE status = 'expired')::text AS expired,
               count(*) FILTER (WHERE status = 'pending_payment')::text AS pending_payment
             FROM memberships WHERE business_id = $1`,
            [businessId],
          ),
          client.query<{ day: string; checkins: string }>(
            `SELECT (checked_in_at AT TIME ZONE 'Asia/Kolkata')::date::text AS day,
                    count(*)::text AS checkins
             FROM attendance_records
             WHERE business_id = $1 AND checked_in_at >= now() - make_interval(days => $2)
             GROUP BY 1 ORDER BY 1 DESC`,
            [businessId, windowDays],
          ),
          client.query<{ hour_of_day: number; checkins: string }>(
            `SELECT EXTRACT(HOUR FROM (checked_in_at AT TIME ZONE 'Asia/Kolkata'))::int AS hour_of_day,
                    count(*)::text AS checkins
             FROM attendance_records
             WHERE business_id = $1 AND checked_in_at >= now() - make_interval(days => $2)
             GROUP BY 1 ORDER BY 2::bigint DESC LIMIT 6`,
            [businessId, windowDays],
          ),
          client.query<{ result: string; cnt: string }>(
            `SELECT result, count(*)::text AS cnt
             FROM checkin_attempts
             WHERE business_id = $1 AND result <> 'granted'
               AND scanned_at >= now() - make_interval(days => $2)
             GROUP BY result`,
            [businessId, windowDays],
          ),
        ]);

      const mc = membershipCounts.rows[0];
      return {
        windowDays,
        memberships: {
          active: Number(mc?.active ?? 0),
          frozen: Number(mc?.frozen ?? 0),
          expired: Number(mc?.expired ?? 0),
          pendingPayment: Number(mc?.pending_payment ?? 0),
        },
        dailyAttendance: dailyAttendance.rows.map((r) => ({
          day: r.day,
          checkins: Number(r.checkins),
        })),
        peakHours: peakHours.rows.map((r) => ({
          hourOfDay: r.hour_of_day,
          checkins: Number(r.checkins),
        })),
        deniedScans: deniedScans.rows.map((r) => ({
          result: r.result,
          count: Number(r.cnt),
        })),
      };
    });
  }

  // ------------------------------------------------------------------
  // Scheduled Cron Sync (Freezes & Expiry)
  // ------------------------------------------------------------------
  async syncMembershipLifecycles(): Promise<{
    activatedFreezes: number;
    completedFreezes: number;
    expiredMemberships: number;
  }> {
    return this.db.withServiceTransaction(async (client) => {
      // 1. Activate scheduled freezes starting today or earlier
      const actFreezes = await client.query<{ membership_id: string }>(
        `UPDATE membership_freezes
         SET status = 'active'
         WHERE status = 'scheduled' AND starts_on <= (SELECT (now() AT TIME ZONE br.timezone)::date FROM memberships m
           JOIN business_branches br ON br.id=m.home_branch_id WHERE m.id=membership_freezes.membership_id)
         RETURNING membership_id`,
      );
      if (actFreezes.rows.length > 0) {
        await client.query(
          `UPDATE memberships SET status = 'frozen'
           WHERE id = ANY($1::uuid[]) AND status = 'active'`,
          [actFreezes.rows.map((r) => r.membership_id)],
        );
      }

      // 2. Complete ended freezes & extend ends_on by frozen duration
      const compFreezes = await client.query<{
        id: string;
        membership_id: string;
        frozen_days: number;
      }>(
        `UPDATE membership_freezes
         SET status = 'completed'
         WHERE status = 'active' AND ends_on < (SELECT (now() AT TIME ZONE br.timezone)::date FROM memberships m
           JOIN business_branches br ON br.id=m.home_branch_id WHERE m.id=membership_freezes.membership_id)
         RETURNING id, membership_id, (ends_on - starts_on + 1)::int AS frozen_days`,
      );
      for (const cf of compFreezes.rows) {
        await client.query(
          `UPDATE memberships
           SET status = 'active',
               total_frozen_days = total_frozen_days + $2,
               ends_on = ends_on + $2::int
           WHERE id = $1 AND status = 'frozen'`,
          [cf.membership_id, cf.frozen_days],
        );
      }

      // 3. Expire memberships past ends_on + grace_days
      const expRes = await client.query<{ id: string }>(
        `UPDATE memberships
         SET status = 'expired'
         WHERE status = 'active'
           AND ends_on IS NOT NULL
           AND ends_on + COALESCE((plan_snapshot->>'graceDays')::int, 0) < (SELECT (now() AT TIME ZONE br.timezone)::date
             FROM business_branches br WHERE br.id=memberships.home_branch_id)
         RETURNING id`,
      );

      // 4. Queue expiring reminders (7 days out, idempotent via outbox)
      const soonRes = await client.query<{
        id: string;
        business_id: string;
        customer_user_id: string | null;
        ends_on: string;
      }>(
        `SELECT id, business_id, customer_user_id, ends_on::text
         FROM memberships
         WHERE status = 'active'
           AND ends_on BETWEEN current_date AND current_date + 7`,
      );
      for (const row of soonRes.rows) {
        if (!row.customer_user_id) continue;
        await client.query(
          `INSERT INTO notifications (
             business_id, user_id, channel, event_type, payload,
             related_type, related_id, status, dedupe_key, sent_at
           ) VALUES ($1,$2,'in_app','membership.expiring',$3::jsonb,'membership',$4,'sent',$5,now())
           ON CONFLICT (dedupe_key, channel) WHERE dedupe_key IS NOT NULL DO NOTHING`,
          [
            row.business_id,
            row.customer_user_id,
            JSON.stringify({ endsOn: row.ends_on }),
            row.id,
            `membership.expiring:${row.id}:${row.ends_on}`,
          ],
        );
      }

      return {
        activatedFreezes: actFreezes.rows.length,
        completedFreezes: compFreezes.rows.length,
        expiredMemberships: expRes.rows.length,
      };
    });
  }

  private async fetchMembershipDto(
    client: PoolClient,
    membershipId: string,
  ): Promise<MembershipDto> {
    const res = await client.query<{
      id: string;
      business_id: string;
      business_name: string;
      home_branch_id: string | null;
      home_branch_name: string | null;
      customer_name: string;
      plan_id: string;
      plan_snapshot: PlanSnapshot;
      status: MembershipStatus;
      starts_on: string | null;
      ends_on: string | null;
      total_frozen_days: number;
      payment_order_id: string | null;
      activated_at: string | null;
      created_at: string;
    }>(
      `SELECT m.id, m.business_id, b.name AS business_name,
              m.home_branch_id, br.name AS home_branch_name,
              bc.full_name AS customer_name,
              m.plan_id, m.plan_snapshot, m.status,
              m.starts_on::text, m.ends_on::text, m.total_frozen_days,
              m.payment_order_id, m.activated_at::text, m.created_at::text
       FROM memberships m
       JOIN businesses b ON b.id = m.business_id
       LEFT JOIN business_branches br ON br.id = m.home_branch_id
       JOIN business_customers bc ON bc.id = m.business_customer_id
       WHERE m.id = $1`,
      [membershipId],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      businessId: r.business_id,
      businessName: r.business_name,
      homeBranchId: r.home_branch_id,
      homeBranchName: r.home_branch_name,
      customerName: r.customer_name,
      planId: r.plan_id,
      planName: r.plan_snapshot.name,
      status: r.status,
      startsOn: r.starts_on,
      endsOn: r.ends_on,
      totalFrozenDays: r.total_frozen_days,
      paymentOrderId: r.payment_order_id,
      activatedAt: r.activated_at,
      createdAt: r.created_at,
    };
  }

  private async recordAttempt(
    client: PoolClient,
    businessId: string,
    branchId: string,
    membershipId: string | null,
    result: CheckinResult,
    detail: string,
    scannedBy: string,
  ): Promise<void> {
    await client.query(
      `INSERT INTO checkin_attempts (business_id, branch_id, membership_id, result, detail, scanned_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [businessId, branchId, membershipId, result, detail, scannedBy],
    );
  }

  private async recordAttemptStandalone(
    businessId: string,
    branchId: string,
    membershipId: string | null,
    result: CheckinResult,
    detail: string,
    scannedBy: string,
  ): Promise<void> {
    await this.db.withServiceTransaction((client) =>
      this.recordAttempt(
        client,
        businessId,
        branchId,
        membershipId,
        result,
        detail,
        scannedBy,
      ),
    );
  }
}

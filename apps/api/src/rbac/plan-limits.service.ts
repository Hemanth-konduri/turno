import { ForbiddenException, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { checkPlanLimit, hasPlanFeature } from '@turno/shared';

export interface EffectiveBusinessPlan {
  planCode: string;
  planName: string;
  limits: Record<string, number>;
  features: Record<string, unknown>;
  commissionBps: number;
}

@Injectable()
export class PlanLimitsService {
  async getEffectivePlan(
    client: PoolClient,
    businessId: string,
  ): Promise<EffectiveBusinessPlan> {
    const res = await client.query<{
      plan_code: string;
      plan_name: string;
      limits: Record<string, number>;
      limits_override: Record<string, number>;
      features: Record<string, unknown>;
      commission_bps: number;
    }>(
      `SELECT pp.code AS plan_code, pp.name AS plan_name,
              pp.limits, COALESCE(bs.limits_override, '{}'::jsonb) AS limits_override,
              pp.features, pp.commission_bps
       FROM business_subscriptions bs
       JOIN platform_plans pp ON pp.code = bs.plan_code
       WHERE bs.business_id = $1
         AND bs.status IN ('trialing','active')
         AND (bs.current_period_end > now() OR (bs.current_period_end IS NULL AND pp.price_minor=0))
       LIMIT 1`,
      [businessId],
    );

    if (!res.rows[0]) {
      const freeRes = await client.query<{
        code: string;
        name: string;
        limits: Record<string, number>;
        features: Record<string, unknown>;
        commission_bps: number;
      }>(
        `SELECT code, name, limits, features, commission_bps
         FROM platform_plans WHERE code = 'free' LIMIT 1`,
      );
      const f = freeRes.rows[0];
      return {
        planCode: f?.code ?? 'free',
        planName: f?.name ?? 'Free',
        limits: f?.limits ?? {},
        features: f?.features ?? {},
        commissionBps: f?.commission_bps ?? 0,
      };
    }

    const row = res.rows[0];
    return {
      planCode: row.plan_code,
      planName: row.plan_name,
      limits: { ...(row.limits ?? {}), ...(row.limits_override ?? {}) },
      features: row.features ?? {},
      commissionBps: row.commission_bps,
    };
  }

  async assertWithinLimit(
    client: PoolClient,
    businessId: string,
    metric: 'branches' | 'providers' | 'bookings_per_month',
  ): Promise<void> {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['plan-limit:' + businessId + ':' + metric]);
    const plan = await this.getEffectivePlan(client, businessId);
    const limitVal = plan.limits[metric];
    if (typeof limitVal !== 'number') return;

    let currentCount = 0;
    if (metric === 'branches') {
      const r = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM business_branches WHERE business_id = $1 AND status = 'active'`,
        [businessId],
      );
      currentCount = Number(r.rows[0]?.cnt ?? 0);
    } else if (metric === 'providers') {
      const r = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM provider_profiles WHERE business_id = $1 AND status <> 'inactive'`,
        [businessId],
      );
      currentCount = Number(r.rows[0]?.cnt ?? 0);
    } else if (metric === 'bookings_per_month') {
      const r = await client.query<{ cnt: string }>(
        `SELECT count(*)::text AS cnt FROM appointments
         WHERE business_id = $1
           AND created_at >= date_trunc('month', now())
           AND status NOT IN ('expired')`,
        [businessId],
      );
      currentCount = Number(r.rows[0]?.cnt ?? 0);
    }

    const check = checkPlanLimit(currentCount, limitVal);
    if (!check.allowed) {
      throw new ForbiddenException(
        `Your "${plan.planName}" plan limit for ${metric} (${check.limit}) has been reached. Upgrade your SaaS plan to add more.`,
      );
    }
  }

  async assertFeatureEnabled(
    client: PoolClient,
    businessId: string,
    featureKey: string,
  ): Promise<void> {
    const plan = await this.getEffectivePlan(client, businessId);
    if (!hasPlanFeature(plan.features, featureKey)) {
      throw new ForbiddenException(
        `Feature "${featureKey}" is not included in your "${plan.planName}" SaaS plan.`,
      );
    }
  }
}

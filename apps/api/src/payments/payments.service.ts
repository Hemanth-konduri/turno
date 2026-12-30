import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { PaymentOrderDto, PaymentOrderStatus } from '@turno/shared';
import { loadConfig } from '../config/env';
import { CouponsService } from '../coupons/coupons.service';
import { DatabaseService } from '../database/database.service';
import { GymService } from '../gym/gym.service';
import { RbacService } from '../rbac/rbac.service';
import { verifyRazorpayWebhookSignature } from './razorpay-signature';

interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
}

export interface RazorpayWebhookPayload {
  event: string;
  payload?: {
    payment?: {
      entity?: {
        id: string;
        order_id: string;
        amount: number;
        currency: string;
        method?: string;
        fee?: number;
        status?: string;
        error_code?: string;
      };
    };
  };
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rbac: RbacService,
    private readonly coupons: CouponsService,
    private readonly gym: GymService,
  ) {}

  async platformBilling(userId: string, businessId: string) {
    const config = loadConfig();
    return this.db.withServiceTransaction(async (client) => {
      const owner = await client.query(
        "SELECT 1 FROM businesses WHERE id=$1 AND owner_user_id=$2 AND status='approved' AND deleted_at IS NULL",
        [businessId, userId],
      );
      if (!owner.rowCount) throw new NotFoundException('Business billing is unavailable.');
      const [plans, subscription, orders] = await Promise.all([
        client.query("SELECT code,name,price_minor::int AS price_minor,currency,billing_interval,limits,features FROM platform_plans WHERE is_active ORDER BY price_minor"),
        client.query(`SELECT bs.plan_code, pp.name, bs.current_period_end,
          CASE WHEN bs.current_period_end <= now() THEN 'expired' ELSE bs.status END AS status,
          bs.status IN ('trialing','active') AND (bs.current_period_end > now()
            OR (bs.current_period_end IS NULL AND pp.price_minor=0)) AS entitled
          FROM business_subscriptions bs JOIN platform_plans pp ON pp.code=bs.plan_code
          WHERE bs.business_id=$1 ORDER BY (bs.status IN ('trialing','active','past_due')) DESC,bs.created_at DESC LIMIT 1`, [businessId]),
        client.query(`SELECT po.id, po.amount_minor::int, po.currency,
          CASE WHEN po.status='created' AND po.expires_at <= now() THEN 'expired' ELSE po.status END AS status,
          po.created_at, po.paid_at, inv.invoice_number,
          split_part(po.reference_type, ':', 3) AS plan_code
          FROM payment_orders po LEFT JOIN invoices inv ON inv.payment_order_id=po.id
          WHERE po.business_id=$1 AND po.purpose='platform_subscription' ORDER BY po.created_at DESC LIMIT 30`, [businessId]),
      ]);
      return {
        plans: plans.rows, subscription: subscription.rows[0] ?? null, orders: orders.rows,
        checkoutAvailable: this.platformCheckoutConfigured(config),
      };
    });
  }

  private platformCheckoutConfigured(config: ReturnType<typeof loadConfig>) {
    return Boolean(config.razorpayKeyId && config.razorpayKeySecret &&
      process.env.RAZORPAY_WEBHOOK_SECRET && config.razorpayWebhookSecret !== 'dev-razorpay-webhook-secret');
  }

  async createPlatformOrder(userId: string, businessId: string, planCode: string) {
    const config = loadConfig();
    if (!this.platformCheckoutConfigured(config)) throw new ConflictException('Online subscription checkout is unavailable.');
    if (typeof planCode !== 'string' || !/^[a-z0-9_-]{1,60}$/.test(planCode)) throw new BadRequestException('Choose a valid plan.');
    return this.db.withServiceTransaction(async (client) => {
      const owner = await client.query(
        "SELECT 1 FROM businesses WHERE id=$1 AND owner_user_id=$2 AND status='approved' AND deleted_at IS NULL FOR UPDATE",
        [businessId, userId],
      );
      if (!owner.rowCount) throw new NotFoundException('Business billing is unavailable.');
      const plan = (await client.query<{ price_minor: string; currency: string; billing_interval: string }>(
        'SELECT price_minor::text,currency,billing_interval FROM platform_plans WHERE code=$1 AND is_active AND price_minor>0',
        [planCode],
      )).rows[0];
      if (!plan) throw new NotFoundException('This plan is unavailable for checkout.');
      const reference = 'platform_subscription:' + plan.billing_interval + ':' + planCode;
      const open = (await client.query<{ provider_order_id: string; amount: number; currency: string; reference_type: string }>(
        `SELECT provider_order_id,amount_minor::int AS amount,currency,reference_type FROM payment_orders
         WHERE business_id=$1 AND purpose='platform_subscription' AND status IN ('created','attempted')
           AND expires_at>now() ORDER BY created_at DESC LIMIT 1`,
        [businessId],
      )).rows[0];
      if (open && open.reference_type !== reference) {
        throw new ConflictException('A different checkout is already open. Complete it or wait 15 minutes before choosing another plan.');
      }
      if (open) return { orderId: open.provider_order_id, amount: open.amount, currency: open.currency, keyId: config.razorpayKeyId };
      const amount = Number(plan.price_minor);
      const receipt = 'turno_' + crypto.randomUUID().replaceAll('-', '');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: {
          authorization: 'Basic ' + Buffer.from(config.razorpayKeyId + ':' + config.razorpayKeySecret).toString('base64'),
          'content-type': 'application/json',
        },
        body: JSON.stringify({ amount, currency: plan.currency, receipt }),
      });
      if (!response.ok) throw new ConflictException('Razorpay could not open checkout. Try again.');
      const order: RazorpayOrderResponse = await response.json();
      if (!order.id || order.amount !== amount || order.currency !== plan.currency) {
        throw new ConflictException('Razorpay returned unexpected order details.');
      }
      await client.query(
        `INSERT INTO payment_orders(business_id,customer_user_id,purpose,reference_type,amount_minor,currency,provider,provider_order_id,expires_at)
         VALUES($1,$2,'platform_subscription',$3,$4,$5,'razorpay',$6,now()+interval '15 minutes')`,
        [businessId, userId, reference, amount, plan.currency, order.id],
      );
      return { orderId: order.id, amount, currency: plan.currency, keyId: config.razorpayKeyId };
    });
  }

  async createAppointmentOrder(
    userId: string,
    appointmentId: string,
    idempotencyKey?: string,
    couponCode?: string,
  ): Promise<PaymentOrderDto> {
    const cfg = loadConfig();
    const mockMode = !cfg.razorpayKeyId || !cfg.razorpayKeySecret;

    return this.db.withUserTransaction(userId, async (client) => {
      const apptRes = await client.query<{
        id: string;
        business_id: string;
        customer_user_id: string | null;
        status: string;
        price_minor: string;
        currency: string;
        payment_order_id: string | null;
      }>(
        `SELECT id, business_id, customer_user_id, status, price_minor::text, currency, payment_order_id
         FROM appointments WHERE id = $1 FOR UPDATE`,
        [appointmentId],
      );
      const appt = apptRes.rows[0];
      if (!appt || appt.customer_user_id !== userId) {
        throw new NotFoundException('Appointment not found.');
      }
      if (!['held', 'scheduled'].includes(appt.status)) {
        throw new ConflictException(
          `Cannot pay for an appointment in "${appt.status}" state.`,
        );
      }

      if (appt.payment_order_id) {
        const existingOrder = await client.query<{
          id: string;
          business_id: string;
          purpose: 'appointment';
          reference_type: string | null;
          reference_id: string | null;
          amount_minor: string;
          currency: string;
          provider: string;
          provider_order_id: string | null;
          status: PaymentOrderStatus;
          created_at: string;
        }>(
          `SELECT id, business_id, purpose, reference_type, reference_id,
                  amount_minor::text, currency, provider, provider_order_id, status, created_at::text
           FROM payment_orders WHERE id = $1`,
          [appt.payment_order_id],
        );
        const ord = existingOrder.rows[0];
        if (ord && ['created', 'attempted', 'paid'].includes(ord.status)) {
          return {
            id: ord.id,
            businessId: ord.business_id,
            purpose: ord.purpose,
            referenceType: ord.reference_type,
            referenceId: ord.reference_id,
            amountMinor: Number(ord.amount_minor),
            currency: ord.currency,
            provider: ord.provider,
            providerOrderId: ord.provider_order_id,
            status: ord.status,
            razorpayKeyId: cfg.razorpayKeyId || null,
            mockMode,
            createdAt: ord.created_at,
          };
        }
      }

      const subtotalMinor = Number(appt.price_minor);
      let discountMinor = 0;
      let couponId: string | null = null;
      let amountMinor = subtotalMinor;

      if (couponCode?.trim()) {
        const validated = await this.coupons.validateCouponWithClient(client, {
          businessId: appt.business_id,
          code: couponCode,
          subtotalMinor,
          appliesTo: 'appointment',
          userId,
        });
        couponId = validated.couponId;
        discountMinor = validated.discountMinor;
        amountMinor = validated.finalAmountMinor;
      }

      let providerOrderId = `order_mock_${appointmentId.slice(0, 8)}_${Date.now()}`;

      if (!mockMode) {
        const basicAuth = Buffer.from(
          `${cfg.razorpayKeyId}:${cfg.razorpayKeySecret}`,
        ).toString('base64');
        const resp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountMinor,
            currency: appt.currency,
            receipt: `appt_${appointmentId.slice(0, 12)}`,
            notes: {
              appointmentId,
              businessId: appt.business_id,
            },
          }),
        });
        if (!resp.ok) {
          throw new BadRequestException(
            'Unable to create Razorpay order. Check payment configuration.',
          );
        }
        const rzpOrder = (await resp.json()) as RazorpayOrderResponse;
        providerOrderId = rzpOrder.id;
      }

      const orderRes = await client.query<{
        id: string;
        created_at: string;
      }>(
        `INSERT INTO payment_orders (
           business_id, customer_user_id, purpose, reference_type, reference_id,
           amount_minor, discount_minor, coupon_id, currency, provider, provider_order_id, status, idempotency_key,
           expires_at
         ) VALUES ($1,$2,'appointment','appointment',$3,$4,$5,$6,$7,'razorpay',$8,'created',$9, now() + interval '15 minutes')
         RETURNING id, created_at::text`,
        [
          appt.business_id,
          userId,
          appointmentId,
          amountMinor,
          discountMinor,
          couponId,
          appt.currency,
          providerOrderId,
          idempotencyKey ?? null,
        ],
      );
      const orderId = orderRes.rows[0].id;

      if (couponId) {
        await client.query(
          `INSERT INTO coupon_redemptions (coupon_id, user_id, payment_order_id)
           VALUES ($1,$2,$3)`,
          [couponId, userId, orderId],
        );
        await client.query(
          `UPDATE coupons SET redeemed_count = redeemed_count + 1 WHERE id = $1`,
          [couponId],
        );
      }

      await client.query(
        `UPDATE appointments SET payment_order_id = $2 WHERE id = $1`,
        [appointmentId, orderId],
      );

      return {
        id: orderId,
        businessId: appt.business_id,
        purpose: 'appointment',
        referenceType: 'appointment',
        referenceId: appointmentId,
        amountMinor,
        currency: appt.currency,
        provider: 'razorpay',
        providerOrderId,
        status: 'created',
        razorpayKeyId: cfg.razorpayKeyId || null,
        mockMode,
        createdAt: orderRes.rows[0].created_at,
      };
    });
  }

  async createMembershipOrder(
    userId: string,
    membershipId: string,
    idempotencyKey?: string,
    couponCode?: string,
  ): Promise<PaymentOrderDto> {
    const cfg = loadConfig();
    const mockMode = !cfg.razorpayKeyId || !cfg.razorpayKeySecret;

    return this.db.withUserTransaction(userId, async (client) => {
      const mRes = await client.query<{
        id: string;
        business_id: string;
        customer_user_id: string | null;
        status: string;
        plan_snapshot: { priceMinor: number; currency: string };
        payment_order_id: string | null;
      }>(
        `SELECT id, business_id, customer_user_id, status, plan_snapshot, payment_order_id
         FROM memberships WHERE id = $1 FOR UPDATE`,
        [membershipId],
      );
      const mem = mRes.rows[0];
      if (!mem || mem.customer_user_id !== userId) {
        throw new NotFoundException('Membership not found.');
      }
      if (mem.status !== 'pending_payment') {
        throw new ConflictException(
          `Cannot pay for membership in "${mem.status}" status.`,
        );
      }

      const subtotalMinor = Number(mem.plan_snapshot.priceMinor);
      const currency = mem.plan_snapshot.currency || 'INR';
      let discountMinor = 0;
      let couponId: string | null = null;
      let amountMinor = subtotalMinor;

      if (couponCode?.trim()) {
        const validated = await this.coupons.validateCouponWithClient(client, {
          businessId: mem.business_id,
          code: couponCode,
          subtotalMinor,
          appliesTo: 'membership',
          userId,
        });
        couponId = validated.couponId;
        discountMinor = validated.discountMinor;
        amountMinor = validated.finalAmountMinor;
      }

      let providerOrderId = `order_mem_${membershipId.slice(0, 8)}_${Date.now()}`;
      if (!mockMode) {
        const basicAuth = Buffer.from(
          `${cfg.razorpayKeyId}:${cfg.razorpayKeySecret}`,
        ).toString('base64');
        const resp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountMinor,
            currency,
            receipt: `mem_${membershipId.slice(0, 12)}`,
            notes: { membershipId, businessId: mem.business_id },
          }),
        });
        if (!resp.ok) {
          throw new BadRequestException('Unable to create Razorpay order.');
        }
        const rzpOrder = (await resp.json()) as RazorpayOrderResponse;
        providerOrderId = rzpOrder.id;
      }

      const orderRes = await client.query<{ id: string; created_at: string }>(
        `INSERT INTO payment_orders (
           business_id, customer_user_id, purpose, reference_type, reference_id,
           amount_minor, discount_minor, coupon_id, currency, provider, provider_order_id,
           status, idempotency_key, expires_at
         ) VALUES ($1,$2,'membership','membership',$3,$4,$5,$6,$7,'razorpay',$8,'created',$9, now() + interval '15 minutes')
         RETURNING id, created_at::text`,
        [
          mem.business_id,
          userId,
          membershipId,
          amountMinor,
          discountMinor,
          couponId,
          currency,
          providerOrderId,
          idempotencyKey ?? null,
        ],
      );
      const orderId = orderRes.rows[0].id;

      if (couponId) {
        await client.query(
          `INSERT INTO coupon_redemptions (coupon_id, user_id, payment_order_id) VALUES ($1,$2,$3)`,
          [couponId, userId, orderId],
        );
        await client.query(
          `UPDATE coupons SET redeemed_count = redeemed_count + 1 WHERE id = $1`,
          [couponId],
        );
      }

      await client.query(
        `UPDATE memberships SET payment_order_id = $2 WHERE id = $1`,
        [membershipId, orderId],
      );

      return {
        id: orderId,
        businessId: mem.business_id,
        purpose: 'membership',
        referenceType: 'membership',
        referenceId: membershipId,
        amountMinor,
        currency,
        provider: 'razorpay',
        providerOrderId,
        status: 'created',
        razorpayKeyId: cfg.razorpayKeyId || null,
        mockMode,
        createdAt: orderRes.rows[0].created_at,
      };
    });
  }

  async confirmCustomerPayment(userId: string, orderId: string, paymentId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId) || typeof paymentId !== 'string' || !/^pay_[a-zA-Z0-9]{1,64}$/.test(paymentId)) {
      throw new BadRequestException('Invalid payment reference.');
    }
    const cfg = loadConfig();
    if (!cfg.razorpayKeyId || !cfg.razorpayKeySecret) throw new ConflictException('Online payments are unavailable.');
    const order = await this.db.withUserTransaction(userId, async (client) => (await client.query<{
      provider_order_id: string; amount_minor: string; currency: string; status: string;
    }>("SELECT provider_order_id,amount_minor::text,currency,status FROM payment_orders WHERE id=$1 AND customer_user_id=$2 AND provider='razorpay' AND purpose IN ('appointment','membership')",[orderId,userId])).rows[0]);
    if (!order) throw new NotFoundException('Payment order not found.');
    if (order.status === 'paid') return { status: 'paid' };
    const response = await fetch('https://api.razorpay.com/v1/payments/' + paymentId, {
      headers: { authorization: 'Basic ' + Buffer.from(cfg.razorpayKeyId + ':' + cfg.razorpayKeySecret).toString('base64') },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new ConflictException('Razorpay could not confirm the payment yet.');
    const payment: NonNullable<NonNullable<NonNullable<RazorpayWebhookPayload['payload']>['payment']>['entity']> = await response.json();
    if (payment.id !== paymentId || payment.order_id !== order.provider_order_id ||
        payment.amount !== Number(order.amount_minor) || payment.currency !== order.currency) {
      throw new ConflictException('Payment details do not match this order.');
    }
    if (payment.status !== 'captured') return { status: payment.status === 'failed' ? 'failed' : 'pending' };
    await this.db.withServiceTransaction((client) => this.reconcileCapturedPayment(client,{
      providerOrderId: payment.order_id, providerPaymentId:payment.id, amountMinor:payment.amount,
      currency:payment.currency, method:payment.method ?? 'unknown', feeMinor:payment.fee ?? 0, raw:payment,
    }));
    return this.customerOrderStatus(userId,orderId);
  }

  async customerOrderStatus(userId: string, orderId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new NotFoundException('Payment order not found.');
    return this.db.withUserTransaction(userId, async (client) => {
      const status = (await client.query<{ status: string }>(
        `SELECT CASE WHEN status IN ('created','attempted') AND expires_at <= now()
                      THEN 'expired' ELSE status END AS status
           FROM payment_orders WHERE id=$1 AND customer_user_id=$2 AND purpose IN ('appointment','membership')`,
        [orderId,userId],
      )).rows[0];
      if (!status) throw new NotFoundException('Payment order not found.');
      return status;
    });
  }

  /**
   * Verified Razorpay webhook handler (idempotent source of truth).
   */
  async handleRazorpayWebhook(
    rawBody: string | Buffer | undefined,
    signature: string | undefined,
    eventIdHeader: string | undefined,
    payload: RazorpayWebhookPayload,
  ) {
    const cfg = loadConfig();
    if (!rawBody || !process.env.RAZORPAY_WEBHOOK_SECRET ||
        cfg.razorpayWebhookSecret === 'dev-razorpay-webhook-secret') {
      throw new UnauthorizedException('Razorpay webhook is unavailable.');
    }
    const isValid = verifyRazorpayWebhookSignature(
      rawBody,
      signature,
      cfg.razorpayWebhookSecret,
    );
    if (!isValid) {
      throw new UnauthorizedException('Invalid Razorpay webhook signature.');
    }

    const paymentEntity = payload.payload?.payment?.entity;
    const providerEventId =
      eventIdHeader ||
      `${payload.event}:${paymentEntity?.id ?? 'none'}:${paymentEntity?.order_id ?? 'none'}`;

    return this.db.withServiceTransaction(async (client) => {
      // Idempotent webhook inbox check
      const insertEvent = await client.query<{ id: string }>(
        `INSERT INTO payment_webhook_events (
           provider, provider_event_id, event_type, signature_valid, payload
         ) VALUES ('razorpay', $1, $2, true, $3::jsonb)
         ON CONFLICT (provider, provider_event_id) DO NOTHING
         RETURNING id`,
        [providerEventId, payload.event, JSON.stringify(payload)],
      );

      if (insertEvent.rows.length === 0) {
        return { processed: true, deduplicated: true };
      }

      const webhookRowId = insertEvent.rows[0].id;

      if (
        paymentEntity &&
        (payload.event === 'payment.captured' || payload.event === 'order.paid')
      ) {
        await this.reconcileCapturedPayment(client, {
          providerOrderId: paymentEntity.order_id,
          providerPaymentId: paymentEntity.id,
          amountMinor: paymentEntity.amount,
          currency: paymentEntity.currency,
          method: paymentEntity.method ?? 'upi',
          feeMinor: paymentEntity.fee ?? 0,
          raw: paymentEntity,
        });
      } else if (paymentEntity && payload.event === 'payment.failed') {
        await client.query(
          `UPDATE payment_orders SET status = 'failed' WHERE provider = 'razorpay' AND provider_order_id = $1 AND status <> 'paid'`,
          [paymentEntity.order_id],
        );
      }

      await client.query(
        `UPDATE payment_webhook_events SET processed_at = now() WHERE id = $1`,
        [webhookRowId],
      );

      return { processed: true, deduplicated: false };
    });
  }

  /**
   * Local dev helper (disabled in production or when real Razorpay keys are set):
   * exercises the exact same reconciliation path as a verified Razorpay webhook.
   */
  async devSimulateCapture(userId: string, orderId: string) {
    const cfg = loadConfig();
    if (process.env.NODE_ENV === 'production' || (cfg.razorpayKeyId && cfg.razorpayKeySecret)) {
      throw new ConflictException(
        'Simulated capture is disabled when Razorpay live keys are configured.',
      );
    }

    return this.db.withServiceTransaction(async (client) => {
      const ordRes = await client.query<{
        provider_order_id: string;
        amount_minor: string;
        customer_user_id: string | null;
      }>(
        `SELECT provider_order_id, amount_minor::text, customer_user_id
         FROM payment_orders WHERE id = $1`,
        [orderId],
      );
      const ord = ordRes.rows[0];
      if (!ord || ord.customer_user_id !== userId) {
        throw new NotFoundException('Payment order not found.');
      }

      await this.reconcileCapturedPayment(client, {
        providerOrderId: ord.provider_order_id,
        providerPaymentId: `pay_mock_${Date.now()}`,
        amountMinor: Number(ord.amount_minor),
        method: 'upi',
        feeMinor: 0,
        raw: { simulated: true },
      });

      return { captured: true, orderId };
    });
  }

  async listBusinessPayments(userId: string, businessId: string) {
    await this.rbac.assertPermissions(userId, businessId, null, [
      'finance.read',
    ]);

    return this.db.withUserTransaction(userId, async (client) => {
      const res = await client.query(
        `SELECT po.id, po.purpose, po.reference_id, po.amount_minor, po.currency,
                po.provider, po.provider_order_id, po.status, po.paid_at, po.created_at,
                inv.invoice_number
         FROM payment_orders po
         LEFT JOIN invoices inv ON inv.payment_order_id = po.id
         WHERE po.business_id = $1
         ORDER BY po.created_at DESC
         LIMIT 100`,
        [businessId],
      );
      return res.rows;
    });
  }

  async createRefund(
    userId: string,
    businessId: string,
    input: { paymentOrderId: string; amountMinor?: number; reason?: string },
  ) {
    await this.rbac.assertPermissions(userId, businessId, null, [
      'finance.refund',
    ]);

    return this.db.withUserTransaction(userId, async (client) => {
      const ordRes = await client.query<{
        id: string;
        amount_minor: string;
        status: PaymentOrderStatus;
        reference_type: string | null;
        reference_id: string | null;
      }>(
        `SELECT id, amount_minor::text, status, reference_type, reference_id
         FROM payment_orders WHERE id = $1 AND business_id = $2 AND purpose <> 'platform_subscription' FOR UPDATE`,
        [input.paymentOrderId, businessId],
      );
      const order = ordRes.rows[0];
      if (!order) {
        throw new NotFoundException('Payment order not found.');
      }
      if (!['paid', 'partially_refunded'].includes(order.status)) {
        throw new ConflictException(
          `Cannot refund order in "${order.status}" status.`,
        );
      }

      const alreadyRes = await client.query<{ refunded_sum: string }>(
        `SELECT COALESCE(SUM(amount_minor), 0)::text AS refunded_sum
         FROM refunds
         WHERE payment_order_id = $1 AND status IN ('requested','processing','processed')`,
        [order.id],
      );
      const totalPaid = Number(order.amount_minor);
      const alreadyRefunded = Number(alreadyRes.rows[0]?.refunded_sum ?? 0);
      const remaining = totalPaid - alreadyRefunded;
      const refundAmount = input.amountMinor ?? remaining;

      if (refundAmount <= 0 || refundAmount > remaining) {
        throw new BadRequestException(
          `Refund amount must be between 1 and ${remaining} minor units.`,
        );
      }

      const txRes = await client.query<{ id: string }>(
        `SELECT id FROM payment_transactions
         WHERE payment_order_id = $1 AND status = 'captured'
         ORDER BY created_at DESC LIMIT 1`,
        [order.id],
      );

      const refRes = await client.query<{ id: string }>(
        `INSERT INTO refunds (
           business_id, payment_order_id, payment_transaction_id,
           amount_minor, reason, status, provider_refund_id, requested_by, processed_at
         ) VALUES ($1,$2,$3,$4,$5,'processed',$6,$7,now())
         RETURNING id`,
        [
          businessId,
          order.id,
          txRes.rows[0]?.id ?? null,
          refundAmount,
          input.reason ?? null,
          `rfnd_local_${Date.now()}`,
          userId,
        ],
      );

      const fullyRefunded = alreadyRefunded + refundAmount >= totalPaid;
      const newOrderStatus = fullyRefunded ? 'refunded' : 'partially_refunded';

      await client.query(
        `UPDATE payment_orders SET status = $2 WHERE id = $1`,
        [order.id, newOrderStatus],
      );

      if (order.reference_type === 'appointment' && order.reference_id) {
        await client.query(
          `UPDATE appointments SET payment_status = $2 WHERE id = $1`,
          [order.reference_id, newOrderStatus],
        );
      }

      await this.rbac.writeAuditLog(client, {
        businessId,
        actorUserId: userId,
        action: 'refund.create',
        entityType: 'refund',
        entityId: refRes.rows[0].id,
        afterData: {
          paymentOrderId: order.id,
          amountMinor: refundAmount,
          status: newOrderStatus,
        },
        reason: input.reason ?? null,
      });

      return {
        refundId: refRes.rows[0].id,
        amountMinor: refundAmount,
        orderStatus: newOrderStatus,
      };
    });
  }

  private async reconcileCapturedPayment(
    client: import('pg').PoolClient,
    input: {
      providerOrderId: string;
      providerPaymentId: string;
      amountMinor: number;
      currency?: string;
      method: string;
      feeMinor: number;
      raw: unknown;
    },
  ): Promise<void> {
    const orderRes = await client.query<{
      id: string;
      business_id: string;
      customer_user_id: string | null;
      purpose: string;
      reference_type: string | null;
      reference_id: string | null;
      amount_minor: string;
      currency: string;
      status: PaymentOrderStatus;
    }>(
      `SELECT id, business_id, customer_user_id, purpose, reference_type, reference_id,
              amount_minor::text, currency, status
       FROM payment_orders
       WHERE provider = 'razorpay' AND provider_order_id = $1
       FOR UPDATE`,
      [input.providerOrderId],
    );
    const order = orderRes.rows[0];
    if (!order || order.status === 'paid' || order.status === 'refunded' || order.status === 'partially_refunded') return;
    if (input.amountMinor !== Number(order.amount_minor) || (input.currency && input.currency !== order.currency)) {
      throw new ConflictException('Payment capture does not match the checkout order.');
    }
    if (order.purpose === 'platform_subscription') {
      if (!this.platformCheckoutConfigured(loadConfig()) ||
          input.amountMinor !== Number(order.amount_minor) || input.currency !== order.currency) {
        throw new ConflictException('Subscription capture does not match the checkout order.');
      }
      const [kind, interval, planCode] = (order.reference_type ?? '').split(':');
      if (kind !== 'platform_subscription' || !planCode || !['month','year'].includes(interval)) {
        throw new ConflictException('Subscription checkout has no valid plan.');
      }
      await client.query('SELECT id FROM businesses WHERE id=$1 FOR UPDATE', [order.business_id]);
      const renewed = await client.query(
        `UPDATE business_subscriptions SET status='active',updated_at=now(),
           current_period_end=GREATEST(COALESCE(current_period_end,now()),now()) + $3::interval
           WHERE business_id=$1 AND plan_code=$2 AND status IN ('trialing','active','past_due') RETURNING id`,
        [order.business_id, planCode, '1 ' + interval],
      );
      if (!renewed.rowCount) {
        await client.query(
          "UPDATE business_subscriptions SET status='cancelled',updated_at=now() WHERE business_id=$1 AND status IN ('trialing','active','past_due')",
          [order.business_id],
        );
        await client.query(
          "INSERT INTO business_subscriptions(business_id,plan_code,status,current_period_start,current_period_end) VALUES($1,$2,'active',now(),now()+$3::interval)",
          [order.business_id, planCode, '1 ' + interval],
        );
      }
    }

    await client.query(
      `INSERT INTO payment_transactions (
         business_id, payment_order_id, provider_payment_id, status, amount_minor, method, fee_minor, raw
       ) VALUES ($1,$2,$3,'captured',$4,$5,$6,$7::jsonb)
       ON CONFLICT (provider_payment_id) DO NOTHING`,
      [
        order.business_id,
        order.id,
        input.providerPaymentId,
        input.amountMinor,
        input.method,
        input.feeMinor,
        JSON.stringify(input.raw),
      ],
    );

    await client.query(
      `UPDATE payment_orders SET status = 'paid', paid_at = now() WHERE id = $1`,
      [order.id],
    );

    // Generate gap-free invoice number
    const seqRes = await client.query<{ next_counter: string }>(
      `SELECT app.next_counter($1, 'invoice')::text AS next_counter`,
      [order.business_id],
    );
    const seqNum = seqRes.rows[0].next_counter.padStart(5, '0');
    const invoiceNumber = `INV-${new Date().getFullYear()}-${seqNum}`;

    await client.query(
      `INSERT INTO invoices (business_id, payment_order_id, invoice_number, subtotal_minor, total_minor, currency)
       VALUES ($1,$2,$3,$4,$4,$5)
       ON CONFLICT DO NOTHING`,
      [
        order.business_id,
        order.id,
        invoiceNumber,
        Number(order.amount_minor),
        order.currency,
      ],
    );

    // Reconcile linked appointment (confirm held -> scheduled)
    if (order.reference_type === 'appointment' && order.reference_id) {
      await client.query(
        `UPDATE appointments
         SET status = CASE WHEN status IN ('held','expired') THEN 'scheduled' ELSE status END,
             hold_expires_at = NULL,
             payment_status = 'paid',
             payment_order_id = $2
         WHERE id = $1`,
        [order.reference_id, order.id],
      );

      await client.query(
        `INSERT INTO appointment_events (business_id, appointment_id, event_type, to_status, metadata)
         VALUES ($1,$2,'payment.captured','scheduled',$3::jsonb)`,
        [
          order.business_id,
          order.reference_id,
          JSON.stringify({ paymentOrderId: order.id }),
        ],
      );

      await client.query(
        `INSERT INTO outbox_events (business_id, aggregate_type, aggregate_id, event_type, payload)
         VALUES ($1,'appointment',$2,'payment.success',$3::jsonb)`,
        [
          order.business_id,
          order.reference_id,
          JSON.stringify({
            customerUserId: order.customer_user_id,
            amountMinor: Number(order.amount_minor),
          }),
        ],
      );
    }

    // Reconcile linked gym membership (activate only after verified payment)
    if (order.reference_type === 'membership' && order.reference_id) {
      await this.gym.activateMembershipOnPayment(
        client,
        order.reference_id,
        order.id,
      );
    }
  }
}

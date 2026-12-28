import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import PgBoss from 'pg-boss';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import { GymService } from '../gym/gym.service';
import { WaitlistAllocatorService } from '../queues/waitlist-allocator.service';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private boss: PgBoss | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly waitlist: WaitlistAllocatorService,
    private readonly gym: GymService,
  ) {}

  async onModuleInit(): Promise<void> {
    const cfg = loadConfig();
    if (!cfg.enableJobs) {
      return;
    }

    try {
      const boss = new PgBoss({
        connectionString: cfg.databaseUrl,
        max: cfg.jobsPoolMax,
        ssl: cfg.databaseSsl
          ? { rejectUnauthorized: cfg.databaseSslRejectUnauthorized }
          : undefined,
        schema: 'pgboss',
      });
      boss.on('error', (err) => {
        this.logger.warn(`pg-boss error: ${err.message}`);
      });

      await boss.start();
      this.boss = boss;

      await boss.createQueue('expire-stale-holds');
      await boss.createQueue('expire-queue-offers');
      await boss.createQueue('process-outbox');
      await boss.createQueue('sync-memberships');

      await boss.schedule('expire-stale-holds', '* * * * *');
      await boss.schedule('expire-queue-offers', '* * * * *');
      await boss.schedule('process-outbox', '* * * * *');
      await boss.schedule('sync-memberships', '0 * * * *');

      await boss.work('expire-stale-holds', async () => {
        await this.runExpireStaleHolds();
        await this.db.withServiceTransaction(async (client) => {
          for (const table of [
            'portal_sessions',
            'portal_challenges',
            'portal_rate_limits',
            'owner_activations',
          ]) {
            await client.query(
              'DELETE FROM ' + table + ' WHERE expires_at<=now()',
            );
          }
        });
      });

      await boss.work('expire-queue-offers', async () => {
        await this.waitlist.expireAndCascadeOffers();
      });

      await boss.work('process-outbox', async () => {
        await this.processOutboxBatch();
      });

      await boss.work('sync-memberships', async () => {
        await this.gym.syncMembershipLifecycles();
        await this.db.withServiceTransaction(async (client) => {
          await client.query(`
            INSERT INTO notifications(business_id,user_id,channel,event_type,related_type,related_id,status,dedupe_key)
            SELECT b.id,b.owner_user_id,'in_app',
              CASE WHEN bs.current_period_end <= now() THEN 'subscription.expired' ELSE 'subscription.renewal_due' END,
              'platform_subscription',bs.id,'sent',
              'platform-renewal:' || bs.id || ':' || extract(epoch from bs.current_period_end)::text ||
                CASE WHEN bs.current_period_end <= now() THEN ':expired' ELSE ':due' END
            FROM business_subscriptions bs JOIN businesses b ON b.id=bs.business_id
            JOIN platform_plans pp ON pp.code=bs.plan_code
            WHERE bs.status IN ('active','trialing','past_due') AND pp.price_minor>0
              AND b.status='approved' AND b.deleted_at IS NULL
              AND bs.current_period_end BETWEEN now()-interval '1 day' AND now()+interval '7 days'
            ON CONFLICT DO NOTHING`);
        });
      });

      this.logger.log('pg-boss background workers initialized on PostgreSQL.');
    } catch (err) {
      this.logger.warn(
        `Skipping pg-boss initialization (database unavailable): ${String(err)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.boss) {
      await this.boss.stop({ graceful: true }).catch(() => undefined);
      this.boss = null;
    }
  }

  async runExpireStaleHolds(): Promise<number> {
    const res = await this.db.withServiceTransaction((client) =>
      client.query<{ count: number }>(
        `SELECT app.expire_stale_holds(NULL) AS count`,
      ),
    );
    return res.rows[0]?.count ?? 0;
  }

  async processOutboxBatch(limit = 50): Promise<number> {
    return this.db.withServiceTransaction(async (client) => {
      const eventsRes = await client.query<{
        id: number;
        business_id: string | null;
        aggregate_type: string;
        aggregate_id: string;
        event_type: string;
        payload: {
          customerUserId?: string | null;
          phone?: string | null;
          [k: string]: unknown;
        };
      }>(
        `SELECT id, business_id, aggregate_type, aggregate_id, event_type, payload
         FROM outbox_events
         WHERE processed_at IS NULL AND available_at <= now()
         ORDER BY id ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [limit],
      );

      for (const ev of eventsRes.rows) {
        const userId = ev.payload?.customerUserId ?? null;
        const phone =
          typeof ev.payload?.phone === 'string' ? ev.payload.phone : null;

        if (userId || phone) {
          const channel = userId ? 'in_app' : 'sms';
          const dedupeKey = `outbox:${ev.id}:${ev.event_type}`;

          await client.query(
            `INSERT INTO notifications (
               business_id, user_id, recipient_phone, channel, event_type,
               payload, related_type, related_id, status, dedupe_key, sent_at
             ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,'sent',$9,now())
             ON CONFLICT (dedupe_key, channel) WHERE dedupe_key IS NOT NULL DO NOTHING`,
            [
              ev.business_id,
              userId,
              phone,
              channel,
              ev.event_type,
              JSON.stringify(ev.payload ?? {}),
              ev.aggregate_type,
              ev.aggregate_id,
              dedupeKey,
            ],
          );
        }

        await client.query(
          `UPDATE outbox_events SET processed_at = now() WHERE id = $1`,
          [ev.id],
        );
      }

      return eventsRes.rows.length;
    });
  }
}

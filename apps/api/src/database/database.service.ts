import {
  ConflictException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { requestScope } from '../auth/request-scope';
import { loadConfig } from '../config/env';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const cfg = loadConfig();
    this.pool = new Pool({
      connectionString: cfg.databaseUrl,
      ssl: cfg.databaseSsl
        ? { rejectUnauthorized: cfg.databaseSslRejectUnauthorized }
        : undefined,
      max: cfg.databasePoolMax,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
    });
    // Prevent idle Supabase pooler disconnects from crashing the Node process.
    this.pool.on('error', (err) => {
      console.warn('[DatabaseService] Idle pool error:', err.message);
    });
  }

  async onModuleInit(): Promise<void> {
    // Non-blocking connectivity check on startup so unit/CI boots gracefully
    try {
      await this.pool.query('SELECT 1');
    } catch {
      // Logged by caller if DB isn't started yet
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  getConnectionString(): string {
    return loadConfig().databaseUrl;
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    try {
      return await this.pool.query<T>(text, params);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  /**
   * Runs inside a transaction with app.user_id set locally so PostgreSQL RLS
   * policies enforce tenant & personal isolation as defence-in-depth.
   */
  async withUserTransaction<T>(
    userId: string | null,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (userId) {
        await client.query(`SELECT set_config('app.user_id',$1,true),set_config('app.scope',$2,true),set_config('app.business_id',$3,true)`, [userId, requestScope.getStore()?.scope || 'customer', requestScope.getStore()?.businessId || '']);
      }
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw mapPgError(err);
    } finally {
      client.release();
    }
  }

  /**
   * Privileged service-role transaction for unauthenticated guest QR lookups,
   * signed payment webhooks, and background workers.
   */
  async withServiceTransaction<T>(
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    return this.withUserTransaction(null, fn);
  }
}

export function mapPgError(err: unknown): unknown {
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: string }).code === 'string'
  ) {
    const pgErr = err as {
      code: string;
      constraint?: string;
      detail?: string;
      message?: string;
    };
    if (pgErr.code === '23P01') {
      if (pgErr.constraint === 'no_provider_overlap') {
        return new ConflictException(
          'This time slot is no longer available. Please pick another time.',
        );
      }
      if (pgErr.constraint === 'no_resource_overlap') {
        return new ConflictException(
          'The required room or equipment is already booked for this time.',
        );
      }
      if (pgErr.constraint === 'one_live_offer_per_slot') {
        return new ConflictException(
          'This cancelled slot already has an active waitlist offer.',
        );
      }
      return new ConflictException('Scheduling conflict detected.');
    }
    if (pgErr.code === '23505') {
      return new ConflictException(
        pgErr.detail || 'A conflicting record already exists.',
      );
    }
  }
  return err;
}

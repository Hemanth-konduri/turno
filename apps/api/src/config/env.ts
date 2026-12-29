import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let envLoaded = false;
const temporaryDevelopmentKey = randomBytes(32).toString('hex');

export function loadEnvFileIfPresent(): void {
  if (envLoaded) return;
  envLoaded = true;

  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '..', '..', '.env'),
  ];

  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const raw = readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
    break;
  }
}

export function shouldUseDatabaseSsl(url: string): boolean {
  if (process.env.DATABASE_SSL === 'true') return true;
  if (process.env.DATABASE_SSL === 'false') return false;
  return (
    url.includes('supabase.co') ||
    url.includes('supabase.com') ||
    url.includes('sslmode=require')
  );
}

export function shouldRejectUnauthorizedSsl(): boolean {
  if (process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true') return true;
  if (process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false') return false;
  return Boolean(process.env.NODE_EXTRA_CA_CERTS);
}

function poolSize(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export interface AppConfig {
  databasePoolMax: number;
  jobsPoolMax: number;
  port: number;
  databaseUrl: string;
  directUrl: string;
  databaseSsl: boolean;
  databaseSslRejectUnauthorized: boolean;
  jwtSecret: string;
  jwtExpiresIn: string;
  appUrl: string;
  webUrl: string;
  platformBaseDomain: string;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  enableJobs: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  supabaseJwtSecret: string;
  supabaseStorageBucket: string;
}

function normalizeOriginEnv(
  name: 'WEB_URL' | 'ADMIN_ORIGIN' | 'APP_URL',
): string | undefined {
  const raw = process.env[name]?.trim().replace(/\/+$/, '');
  if (!raw) return undefined;
  process.env[name] = raw;
  return raw;
}

export function loadConfig(): AppConfig {
  loadEnvFileIfPresent();
  const webUrl = normalizeOriginEnv('WEB_URL') ?? 'http://localhost:3000';
  const adminOrigin = normalizeOriginEnv('ADMIN_ORIGIN');
  const appUrl = normalizeOriginEnv('APP_URL') ?? 'http://localhost:4000';
  const databaseUrl =
    process.env.DATABASE_URL || 'postgresql://localhost:5432/turno';
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.JWT_SECRET) throw new Error('Configure JWT_SECRET.');
    if (
      !process.env.PORTAL_GATEWAY_SECRET ||
      process.env.PORTAL_GATEWAY_SECRET.length < 32
    )
      throw new Error('Configure PORTAL_GATEWAY_SECRET.');
    for (const origin of [normalizeOriginEnv('WEB_URL'), adminOrigin].filter(
      Boolean,
    )) {
      const url = new URL(origin!);
      if (
        url.protocol !== 'https:' &&
        !(url.hostname === 'localhost' || url.hostname.endsWith('.localhost'))
      )
        throw new Error('Portal origins require HTTPS.');
      if (origin !== url.origin)
        throw new Error(
          'Configure canonical portal origins without a trailing slash.',
        );
    }
    if (
      adminOrigin &&
      new URL(adminOrigin).hostname === new URL(webUrl).hostname
    )
      throw new Error('Admin requires a separate hostname.');
  }
  return {
    port: Number(process.env.PORT ?? 4000),
    databaseUrl,
    databasePoolMax: poolSize(process.env.DATABASE_POOL_MAX, 8),
    jobsPoolMax: poolSize(process.env.JOBS_DATABASE_POOL_MAX, 3),
    directUrl: process.env.DIRECT_URL || databaseUrl,
    databaseSsl: shouldUseDatabaseSsl(databaseUrl),
    databaseSslRejectUnauthorized: shouldRejectUnauthorizedSsl(),
    jwtSecret:
      process.env.JWT_SECRET || temporaryDevelopmentKey,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
    appUrl,
    webUrl,
    platformBaseDomain: process.env.PLATFORM_BASE_DOMAIN ?? 'turno.local',
    razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? '',
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
    razorpayWebhookSecret:
      process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
    enableJobs: process.env.ENABLE_JOBS !== 'false',
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    supabaseJwtSecret: process.env.SUPABASE_JWT_SECRET ?? '',
    supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'turno-files',
  };
}

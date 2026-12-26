import { existsSync, readFileSync } from 'node:fs';
import { Client } from 'pg';
if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) throw new Error('Set DIRECT_URL or DATABASE_URL.');
const ssl =
  process.env.DATABASE_SSL === 'true' ||
  (process.env.DATABASE_SSL !== 'false' &&
    /supabase\.(com|co)/.test(new URL(url).hostname));
const rejectUnauthorized =
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' ||
  Boolean(process.env.NODE_EXTRA_CA_CERTS);
const client = new Client({
  connectionString: url,
  ssl: ssl ? { rejectUnauthorized } : undefined,
});
await client.connect();
try {
  await client.query(
    readFileSync(new URL('./04-portal-auth.sql', import.meta.url), 'utf8'),
  );
  console.log('Applied Turno portal authentication migration.');
} finally {
  await client.end();
}

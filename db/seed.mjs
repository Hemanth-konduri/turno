import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

function loadEnv() {
  const envPath = resolve(rootDir, '.env');
  if (!existsSync(envPath)) return;
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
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
}

async function main() {
  loadEnv();

  let pg;
  try {
    pg = require('pg');
  } catch {
    console.error('Missing "pg" package. Run "npm install" at the repo root first.');
    process.exit(1);
  }

  const connectionString =
    process.env.DIRECT_URL ||
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/turno';

  const useSsl =
    process.env.DATABASE_SSL === 'true' ||
    connectionString.includes('supabase.co') ||
    connectionString.includes('supabase.com') ||
    connectionString.includes('sslmode=require');

  const withSchema = process.argv.includes('--with-schema');

  const rejectUnauthorized =
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' ||
    Boolean(process.env.NODE_EXTRA_CA_CERTS);

  const client = new pg.Client({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized } : undefined,
  });
  await client.connect();

  try {
    if (withSchema) {
      console.log('Applying schema.sql...');
      const schemaSql = await readFile(resolve(rootDir, 'schema.sql'), 'utf8');
      await client.query(schemaSql);
    }

    console.log('Applying db/02-app-auth.sql...');
    const authSql = await readFile(resolve(rootDir, 'db/02-app-auth.sql'), 'utf8');
    await client.query(authSql);

    console.log('Applying db/seed.sql...');
    const seedSql = await readFile(resolve(rootDir, 'db/seed.sql'), 'utf8');
    await client.query(seedSql);

    await client.query(await readFile(resolve(rootDir, 'db/04-portal-auth.sql'), 'utf8'));
    await client.query(await readFile(resolve(rootDir, 'db/05-favourites.sql'), 'utf8'));

    console.log('Applying db/seed-rich.sql...');
    const richSql = await readFile(resolve(rootDir, 'db/seed-rich.sql'), 'utf8');
    await client.query(richSql);
    console.log('Seed completed successfully.');
    console.log('Demo accounts (password: Password123!):');
    console.log('  Super Admin : admin@turno.local');
    console.log('  Clinic Owner: owner@apollocare.local');
    console.log('  Receptionist: reception@apollocare.local');
    console.log('  Doctor      : priya@apollocare.local');
    console.log('  Salon Owner : owner@luxeglow.local');
    console.log('  Gym Owner   : owner@ironpulse.local');
    console.log('  Customer    : customer@turno.local');
    console.log('Live Demo QR Token: demo-token-c002');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

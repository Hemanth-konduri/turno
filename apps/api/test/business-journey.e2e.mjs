import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

const require = createRequire(import.meta.url);
const { PortalSessions } = require('../dist/auth/portal-session.js');
if (process.env.TURNO_E2E_TEST_DATABASE !== 'confirmed') {
  throw new Error('Set TURNO_E2E_TEST_DATABASE=confirmed only for a disposable test database.');
}
process.loadEnvFile();
assert.ok(!process.env.RESEND_API_KEY || !process.env.INVITATION_FROM, 'Disable outbound activation emails while running this fixture.');
const origin = new URL(process.env.WEB_URL || 'http://localhost:3000');
const adminOrigin = new URL(process.env.ADMIN_ORIGIN || 'http://admin.localhost:3000');
assert.ok(['localhost', '127.0.0.1'].includes(origin.hostname), 'Run the browser test against localhost.');
const client = new pg.Client({
  connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : {
    rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' || Boolean(process.env.NODE_EXTRA_CA_CERTS),
  },
});
const category = process.argv[2] || 'salon';
const fixtures = {
  hospital: { label: 'clinic', service: 'General consultation', serviceKind: 'consultation', provider: 'Test doctor', providerType: 'doctor' },
  salon: { label: 'salon', service: 'Haircut', serviceKind: 'salon_service', provider: 'Test stylist', providerType: 'stylist' },
  gym: { label: 'gym', service: 'Personal training', serviceKind: 'pt_session', provider: 'Test trainer', providerType: 'trainer' },
};
assert.ok(Object.hasOwn(fixtures, category), 'Choose hospital, salon, or gym.');
const fixture = fixtures[category];
const ownerId = randomUUID();
const adminId = randomUUID();
const slug = 'phase9-' + ownerId.slice(0, 8);
const email = slug + '@example.invalid';
const adminEmail = slug + '-admin@example.invalid';
const name = 'Phase 9 QA ' + fixture.label + ' ' + ownerId.slice(0, 8);
const browserPath = process.env.TURNO_E2E_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'turno-phase9-'));
let browser;
let socket;
let businessId;
let connected = false;
let step = 'startup';

function http(path, { base = origin, method = 'GET', cookie, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const req = request({
      hostname: '127.0.0.1', port: base.port, path, method,
      headers: {
        Host: base.host, Origin: base.origin, ...(cookie ? { Cookie: cookie } : {}),
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
      timeout: 25000,
    }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    req.end(payload);
  });
}

async function json(scope, path, options = {}, expectedStatus) {
  const response = await http('/api/portal/' + scope + '/' + path, {
    base: scope === 'admin' ? adminOrigin : origin, ...options,
  });
  const data = JSON.parse(response.text || '{}');
  const ok = expectedStatus ? response.status === expectedStatus : response.status >= 200 && response.status < 300;
  assert.ok(ok, path + ' returned ' + response.status + ' ' + (data.message || ''));
  return { data, headers: response.headers };
}

async function chromiumPasskey(options, ceremony) {
  await cdp('Page.navigate', { url: origin.origin + '/business/verify' });
  for (let attempt = 0; attempt < 50; attempt++) {
    const result = await cdp('Runtime.evaluate', { expression: 'location.origin === ' + JSON.stringify(origin.origin) + ' && document.readyState !== "loading"', returnByValue: true });
    if (result.result.value) break;
    await delay(200);
  }
  const result = await cdp('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    expression: '(' + (async (opts, register) => {
      const parse = register ? PublicKeyCredential.parseCreationOptionsFromJSON : PublicKeyCredential.parseRequestOptionsFromJSON;
      const publicKey = parse.call(PublicKeyCredential, opts);
      const credential = register
        ? await navigator.credentials.create({ publicKey })
        : await navigator.credentials.get({ publicKey });
      return credential.toJSON();
    }).toString() + ')(' + JSON.stringify(options) + ',' + JSON.stringify(ceremony === 'register') + ')',
  });
  assert.ok(!result.exceptionDetails, result.result.description || 'WebAuthn ceremony failed.');
  assert.ok(result.result.value?.id, 'Chromium returned no credential');
  return result.result.value;
}

let commandId = 0;
const pending = new Map();
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++commandId;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error('CDP timed out: ' + method)); }, 30000);
    pending.set(id, (message) => {
      clearTimeout(timeout);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

try {
  step = 'Chrome virtual authenticator';
  browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', 'about:blank'], {
    stdio: 'ignore', windowsHide: true,
  });
  let browserError;
  browser.on('error', (error) => { browserError = error; });
  let port;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (browserError) throw browserError;
    const info = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    if (info) { port = Number(info.split('\n')[0]); break; }
    await delay(200);
  }
  assert.ok(port, 'Chrome debugging port did not open.');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) {
      const callback = pending.get(message.id);
      pending.delete(message.id);
      callback(message);
    }
  });
  await cdp('WebAuthn.enable');
  await cdp('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
    hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
  } });

  step = 'verified test applicant and admin fixtures';
  await client.connect();
  connected = true;
  await client.query("INSERT INTO users(id,email,full_name,status,email_verified_at) VALUES($1,$2,'Phase 9 test owner','active',now()),($3,$4,'Phase 9 test admin','active',now())",
    [ownerId, email, adminId, adminEmail]);
  await client.query("INSERT INTO platform_admins(user_id,role) VALUES($1,'super_admin')", [adminId]);
  const sessions = new PortalSessions();
  const ownerCookie = 'turno_customer=' + await sessions.issue(client, ownerId, 'customer', origin.origin, null, true);
  const adminCookie = 'turno_admin=' + await sessions.issue(client, adminId, 'admin', adminOrigin.origin, null, true);
  assert.match((await http('/business/apply', { cookie: ownerCookie })).text, /Owner full name/);
  step = 'application submission and requirements';
  const { data: requirements } = await json('customer', 'business-applications/requirements?category=' + category, { cookie: ownerCookie });
  const pdf = Buffer.from('%PDF-1.4\n% synthetic test document\n%%EOF').toString('base64');
  assert.ok(requirements.some(({ type }) => type === 'owner_identity'));
  assert.ok(requirements.some(({ type }) => type === category + '_evidence'), 'Category-specific evidence is required.');
  const { data: application } = await json('customer', 'businesses/apply', {
    method: 'POST', cookie: ownerCookie,
    body: { ownerName: 'Phase 9 Test Owner', contactPhone: '+919000000000', name, legalName: name, slug, categoryCode: category,
      description: 'Disposable test ' + fixture.label, branchName: 'Main branch', addressLine1: '1 Test Street', city: 'Rajamundry',
      state: 'Andhra Pradesh', postalCode: '533296', timezone: 'Asia/Kolkata',
      documents: Object.fromEntries(requirements.map(({ type }) => [type, pdf])) },
  });
  businessId = application.businessId;
  assert.ok(businessId);
  assert.match((await http('/business/status', { cookie: ownerCookie })).text, /Verification in progress/);
  console.log('PASS registration and pending status');

  step = 'admin document review and corrections';
  const applications = async () => (await json('admin', 'admin/applications?status=pending_review', { cookie: adminCookie })).data;
  const endpoint = 'admin/applications/' + businessId;
  const decide = (decision, reason, status) => json('admin', endpoint + '/decision', {
    method: 'POST', cookie: adminCookie, body: { decision, reason },
  }, status);
  const review = (id, status, reason) => json('admin', endpoint + '/documents/' + id + '/review', {
    method: 'POST', cookie: adminCookie, body: { status, reason },
  });
  const original = (await applications()).find((app) => app.id === businessId).documents;
  await decide('approved', undefined, 400);
  const identity = original.find((doc) => doc.docType === 'owner_identity');
  const document = await http('/api/portal/admin/admin/documents/' + identity.id, { base: adminOrigin, cookie: adminCookie });
  assert.equal(document.status, 200);
  assert.match(document.text, /^%PDF/);
  await review(identity.id, 'rejected', 'Please replace the identity evidence.');
  await decide('rejected', 'One PDF needs to be replaced.');
  assert.match((await http('/business/status', { cookie: ownerCookie })).text, /Please replace the identity evidence/);
  await json('customer', 'business-applications/revise', {
    method: 'POST', cookie: ownerCookie, body: { id: businessId, note: 'Updated PDF', documents: { owner_identity: pdf } },
  });
  const revised = (await applications()).find((app) => app.id === businessId).documents;
  assert.equal(revised.length, original.length + 1);
  const latest = new Map();
  for (const doc of revised) if (!latest.has(doc.docType)) latest.set(doc.docType, doc);
  assert.notEqual(latest.get('owner_identity').id, identity.id);
  for (const doc of latest.values()) await review(doc.id, 'approved');
  await decide('approved');
  assert.match((await http('/business/status', { cookie: ownerCookie })).text, /Set up owner passkey/);
  console.log('PASS approval gate, private PDF, rejection, replacement and approval');

  step = 'owner passkey activation and sign-in';
  const { data: invitation } = await json('customer', 'business-applications/activate', {
    method: 'POST', cookie: ownerCookie, body: { id: businessId },
  });
  const activation = invitation.path.split('#')[1];
  assert.ok(activation);
  const { data: registration } = await json('business', 'passkeys/begin', {
    method: 'POST', cookie: ownerCookie, body: { email, slug, activation, enroll: true },
  });
  const response = await chromiumPasskey(registration.options, 'register');
  const activated = await json('business', 'passkeys/finish', { method: 'POST', body: { id: registration.id, response } });
  let businessCookie = activated.headers['set-cookie'][0].split(';')[0];
  assert.match((await http('/business/workspace/setup', { cookie: businessCookie })).text, /Set up your workspace/);
  await json('customer', 'business-applications/activate', { method: 'POST', cookie: ownerCookie, body: { id: businessId } }, 403);
  const { data: signIn } = await json('business', 'passkeys/begin', { method: 'POST', body: { email, slug } });
  const assertion = await chromiumPasskey(signIn.options, 'authenticate');
  const signedIn = await json('business', 'passkeys/finish', { method: 'POST', body: { id: signIn.id, response: assertion } });
  businessCookie = signedIn.headers['set-cookie'][0].split(';')[0];
  console.log('PASS real WebAuthn registration, one-time activation and owner sign-in');

  step = 'workspace setup and publish';
  const apiBase = new URL(process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000');
  const api = async (path, body, method = 'POST') => {
    const result = await fetch(apiBase.origin + '/businesses/' + businessId + path, {
      method, headers: {
        'content-type': 'application/json', 'x-turno-gateway': process.env.PORTAL_GATEWAY_SECRET,
        'x-turno-origin': origin.origin, authorization: 'Bearer ' + businessCookie.split('=')[1],
      }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    const data = await result.json();
    assert.ok(result.ok, path + ' returned ' + result.status + ' ' + (data.message || ''));
    return data;
  };
  await api('/manage', { record: 'branch', id: application.branchId, name: 'Main branch', slug: 'main', address: '1 Test Street',
    city: 'Rajamundry', timezone: 'Asia/Kolkata', phone: '', status: 'active', hours: { mon: [['09:00','17:00']] } });
  const service = await api('/manage', { record: 'service', id: '', name: fixture.service, kind: fixture.serviceKind, duration: '30', price: '500',
    active: true, atLocation: true, branches: [application.branchId] });
  await api('/manage', { record: 'provider', id: '', name: fixture.provider, type: fixture.providerType, specialization: '', price: '', status: 'active',
    bookable: true, member: '', branches: [application.branchId], services: [service.id] });
  assert.match((await http('/business/workspace/setup', { cookie: businessCookie })).text, /3(?:<!-- -->)? of (?:<!-- -->)?3/);
  assert.match((await http('/business/workspace/website', { cookie: businessCookie })).text, /Publish website/);
  const sitePath = '/site/' + slug;
  const marketplace = async () => (await fetch(apiBase.origin + '/marketplace/businesses?q=' + encodeURIComponent(name))).json();
  assert.ok(!(await marketplace()).some((row) => row.id === businessId));
  await api('/publication', { published: true }, 'PATCH');
  const site = await http(sitePath);
  assert.equal(site.status, 200);
  assert.ok(site.text.includes(`data-template="${category}"`), 'Wrong public website template.');
  assert.ok(site.text.includes(fixture.service), 'Published website is missing the configured service.');
  assert.ok(site.text.includes(fixture.provider), 'Published website is missing the configured provider.');
  assert.ok((await marketplace()).some((row) => row.id === businessId));
  await api('/publication', { published: false }, 'PATCH');
  assert.ok(!(await marketplace()).some((row) => row.id === businessId));
  assert.equal((await http(sitePath)).status, 404);
  console.log('PASS workspace setup, owner preview, publishing, marketplace, and unpublishing');
} catch (error) {
  console.error('FAIL ' + step + ': ' + (error.code || error.name) + ' ' + error.message.replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'));
  process.exitCode = 1;
} finally {
  socket?.close();
  if (browser && !browser.killed) browser.kill();
  await delay(600);
  await rm(profile, { recursive: true, force: true, maxRetries: 2, retryDelay: 200 }).catch(() => {});
  if (connected) {
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM audit_logs WHERE actor_user_id IN ($1,$2)', [ownerId, adminId]);
      if (businessId) await client.query('DELETE FROM businesses WHERE id=$1 AND owner_user_id=$2', [businessId, ownerId]);
      await client.query('DELETE FROM users WHERE id IN ($1,$2)', [ownerId, adminId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('Fixture cleanup failed (' + slug + ', ' + (error.code || error.name) + ').');
      process.exitCode = 1;
    }
    await client.end();
  }
}


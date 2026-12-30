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
const staffRun = process.argv.includes('--staff');
const fixtures = {
  hospital: { label: 'clinic', service: 'General consultation', serviceKind: 'consultation', provider: 'Test doctor', providerType: 'doctor' },
  salon: { label: 'salon', service: 'Haircut', serviceKind: 'salon_service', provider: 'Test stylist', providerType: 'stylist' },
  gym: { label: 'gym', service: 'Personal training', serviceKind: 'pt_session', provider: 'Test trainer', providerType: 'trainer' },
};
assert.ok(Object.hasOwn(fixtures, category), 'Choose hospital, salon, or gym.');
const fixture = fixtures[category];
const ownerId = randomUUID();
const patientId = randomUUID();
const managerId = randomUUID();
const doctorId = randomUUID();
const receptionistId = randomUUID();
const adminId = randomUUID();
let slug = 'phase9-' + ownerId.slice(0, 8);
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
  const applyPage = await http('/business/apply', { cookie: ownerCookie });
  assert.ok(applyPage.status === 200 && applyPage.text.includes('Tell us about your business'), 'Application page failed to load (' + applyPage.status + ').');
  step = 'application submission and requirements';
  const { data: requirements } = await json('customer', 'business-applications/requirements?category=' + category, { cookie: ownerCookie });
  const pdf = Buffer.from('%PDF-1.4\n% synthetic test document\n%%EOF').toString('base64');
  assert.ok(requirements.some(({ type }) => type === 'owner_identity'));
  assert.ok(requirements.some(({ type }) => type === category + '_evidence'), 'Category-specific evidence is required.');
  const { data: draft } = await json('customer', 'business-applications/workspace', {
    method:'POST', cookie:ownerCookie, body:{ name,categoryCode:category,staffSize:'2-5',city:'Rajamundry',
      address:'1 Synthetic Test Street',latitude:17.005045,longitude:81.780473 },
  });
  businessId = draft.businessId;
  const record = (await client.query(
    "SELECT b.slug,b.status,br.id AS branch_id FROM businesses b JOIN business_branches br ON br.business_id=b.id WHERE b.id=$1",
    [businessId],
  )).rows[0];
  assert.equal(record.status,'draft');
  const application = { branchId:record.branch_id };
  slug = record.slug;
  const path = 'business-applications/workspace/' + businessId;
  const upload = { legalName:name,documents:Object.fromEntries(requirements.map(({type}) => [type,pdf])) };
  await json('customer',path,{cookie:ownerCookie},404);
  await json('customer',path + '/verify',{method:'POST',cookie:ownerCookie,body:upload},404);
  await json('customer','business-applications/activate',{method:'POST',cookie:ownerCookie,body:{id:businessId}},403);
  assert.equal((await http('/api/portal/customer/' + path + '/setup',{method:'POST',cookie:ownerCookie,body:{}})).status,404);
  step = 'admin request and protected document link';
  const {data:request} = await json('admin','admin/applications/' + businessId + '/request-details',
    {method:'POST',cookie:adminCookie,body:{instructions:'Please upload the synthetic verification documents.'}});
  assert.equal(request.delivery,'manual');
  assert.equal(request.email,email);
  assert.equal(new URL(request.link).pathname,'/business/onboarding/' + businessId);
  const stranger = 'turno_customer=' + await sessions.issue(client,adminId,'customer',origin.origin,null,true);
  await json('customer',path,{cookie:stranger},404);
  const documentPage = await http(new URL(request.link).pathname,{cookie:ownerCookie});
  assert.ok(documentPage.status === 200 && documentPage.text.includes('synthetic verification documents'), 'Owner upload page did not render the request.');
  await json('customer',path + '/verify',{method:'POST',cookie:ownerCookie,body:upload});
  assert.match((await http('/business/status',{cookie:ownerCookie})).text,/Verification in progress/);
  console.log('PASS intake, no private setup, owner-only document request, secure manual delivery and submission');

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
  const {data: approval} = await decide('approved');
  assert.equal(approval.delivery,'manual');
  assert.match(approval.activationUrl,/\/business\/activate/);
  const domain = (await client.query("SELECT host,kind,is_primary FROM business_domains WHERE business_id=$1 AND kind='platform_subdomain'",[businessId])).rows[0];
  assert.equal(domain.host, slug + '.' + (process.env.PLATFORM_BASE_DOMAIN || 'turno.local'));
  assert.equal(domain.is_primary,true);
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
  const api = async (path, body, method = 'POST', cookie = businessCookie, expectedStatus) => {
    const result = await fetch(apiBase.origin + '/businesses/' + businessId + path, {
      method, headers: {
        'content-type': 'application/json', 'x-turno-gateway': process.env.PORTAL_GATEWAY_SECRET,
        'x-turno-origin': origin.origin, authorization: 'Bearer ' + cookie.split('=')[1],
      }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    const data = await result.json();
    assert.ok(expectedStatus ? result.status === expectedStatus : result.ok, path + ' returned ' + result.status + ' ' + (data.message || ''));
    return data;
  };
  const clinicDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + 86400000));
  const day = new Date(clinicDate + 'T00:00:00Z').getUTCDay();
  const weekday = ['sun','mon','tue','wed','thu','fri','sat'][day];
  await api('/manage', { record: 'branch', id: application.branchId, name: 'Main branch', slug: 'main', address: '1 Test Street',
    city: 'Rajamundry', timezone: 'Asia/Kolkata', phone: '', status: 'active', hours: { [weekday]: [['09:00','17:00']] } });
  const service = await api('/manage', { record: 'service', id: '', name: fixture.service, kind: fixture.serviceKind, duration: '30', price: '500',
    active: true, atLocation: true, branches: [application.branchId] });
  const provider = await api('/manage', { record: 'provider', id: '', name: fixture.provider, type: fixture.providerType, specialization: '', price: '', status: 'active',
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
  if (!staffRun && category === 'hospital') {
    step = 'clinic consultation booking and reception queue';
    const actors = [[patientId, 'patient'], [doctorId, 'provider'], [receptionistId, 'receptionist']];
    for (const [id, role] of actors) {
      await client.query("INSERT INTO users(id,email,full_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",
        [id, slug + '-' + role + '@example.invalid', 'Phase 9 Test ' + role]);
      if (role === 'patient') continue;
      const member = (await client.query("INSERT INTO business_members(business_id,user_id,status) VALUES($1,$2,'active') RETURNING id", [businessId,id])).rows[0].id;
      await client.query('INSERT INTO member_roles(business_id,member_id,role_id,branch_id) SELECT $1,$2,id,$4 FROM roles WHERE business_id=$1 AND code=$3',
        [businessId,member,role,application.branchId]);
      if (role === 'provider') await client.query('UPDATE provider_profiles SET member_id=$2 WHERE id=$1 AND business_id=$3', [provider.id,member,businessId]);
    }
    const patient = 'turno_customer=' + await sessions.issue(client, patientId, 'customer', origin.origin, null, true);
    const reception = 'turno_business=' + await sessions.issue(client, receptionistId, 'business', origin.origin, businessId);
    const doctor = 'turno_business=' + await sessions.issue(client, doctorId, 'business', origin.origin, businessId);
    await api('/providers/' + provider.id + '/availability-rules', { branchId: application.branchId, dayOfWeek: day || 7,
      startTime: '09:00', endTime: '17:00', slotMinutes: 30 });
    const slots = await fetch(apiBase.origin + '/marketplace/providers/' + provider.id + '/slots?' + new URLSearchParams({
      branchId: application.branchId, serviceId: service.id, date: clinicDate,
    }));
    assert.equal(slots.status, 200);
    const slot = (await slots.json()).slots.find((entry) => entry.available);
    assert.ok(slot, 'The published clinic should have an available consultation.');
    const { data: appointment } = await json('customer', 'appointments', { method: 'POST', cookie: patient, body: {
      businessId, branchId: application.branchId, providerId: provider.id, serviceId: service.id,
      startsAt: slot.startsAt, paymentMethod: 'pay_at_location', idempotencyKey: 'test-' + slug,
    } });
    assert.equal(appointment.status, 'scheduled');
    const queue = await api('/queues/sessions', { branchId: application.branchId, providerId: provider.id, sessionDate: clinicDate }, 'POST', reception);
    const checkin = await api('/queues/sessions/' + queue.id + '/checkin-appointment', { appointmentId: appointment.id }, 'POST', reception);
    const tokenPath = '/public/queue/' + encodeURIComponent(checkin.qrToken);
    const tracking = async () => {
      const result = await fetch(apiBase.origin + tokenPath);
      assert.equal(result.status, 200);
      return result.json();
    };
    assert.equal((await tracking()).status, 'waiting');
    await api('/queues/sessions/' + queue.id + '/call-next', {}, 'POST', reception);
    assert.equal((await tracking()).status, 'called');
    const { data: live } = await json('customer', 'me/live', { cookie: patient });
    assert.ok(live.notifications.some((entry) => entry.event_type === 'queue.called'), 'The patient must receive a call notification.');
    await api('/queues/entries/' + checkin.entryId + '/transition', { status: 'in_service' }, 'POST', reception);
    const note = { action: 'addNote', branch: application.branchId, visit: appointment.id, note: 'Synthetic consultation note' };
    await api('/clinic', note, 'POST', reception, 403);
    assert.equal((await api('/clinic', note, 'POST', doctor)).notes[0].note, note.note);
    await api('/queues/entries/' + checkin.entryId + '/transition', { status: 'completed' }, 'POST', reception);
    assert.equal((await tracking()).status, 'completed');
    const { data: account } = await json('customer', 'me/account', { cookie: patient });
    assert.ok(account.appointments.some((visit) => visit.id === appointment.id && visit.status === 'completed'));
    assert.ok(!JSON.stringify(account).includes(note.note), 'Internal consultation notes must not leak into patient history.');
    console.log('PASS clinic booking, receptionist check-in and live queue, doctor note access, and completed patient history');
  }

  if (!staffRun && category === 'salon') {
    step = 'salon service, stylist, booking, rescheduling and cancellation';
    await client.query("INSERT INTO users(id,email,full_name,status,email_verified_at) VALUES($1,$2,'Phase 9 Test Customer','active',now())",
      [patientId, slug + '-customer@example.invalid']);
    const customer = 'turno_customer=' + await sessions.issue(client, patientId, 'customer', origin.origin, null, true);
    await api('/providers/' + provider.id + '/availability-rules', {
      branchId: application.branchId, dayOfWeek: day || 7, startTime: '09:00', endTime: '17:00', slotMinutes: 30,
    });
    const profile = await fetch(apiBase.origin + '/marketplace/businesses/' + slug).then((response) => response.json());
    assert.ok(profile.services.some((entry) => entry.id === service.id && entry.name === fixture.service));
    assert.ok(profile.providers.some((entry) => entry.id === provider.id && entry.displayName === fixture.provider));
    const slotsUrl = apiBase.origin + '/marketplace/providers/' + provider.id + '/slots?' + new URLSearchParams({
      branchId: application.branchId, serviceId: service.id, date: clinicDate,
    });
    const available = async () => {
      const result = await fetch(slotsUrl, { signal: AbortSignal.timeout(15000) });
      assert.equal(result.status, 200);
      return (await result.json()).slots.filter((slot) => slot.available).map((slot) => slot.startsAt);
    };
    const initialSlots = await available();
    assert.ok(initialSlots.length >= 2, 'The stylist needs two bookable slots.');
    const first = initialSlots[0], next = initialSlots[initialSlots.length - 1];
    const booking = { businessId, branchId: application.branchId, providerId: provider.id, serviceId: service.id,
      startsAt: first, paymentMethod: 'pay_at_location', idempotencyKey: 'test-' + slug };
    const action = (path, body) => json('customer', path, { method: 'POST', cookie: customer, body }).then((result) => result.data);
    const account = () => json('customer', 'me/account', { cookie: customer }).then((result) => result.data);
    const checkAlert = (data, event, id, startsAt) => {
      const matching = data.notifications.filter((item) => item.event_type === event && item.related_id === id);
      assert.equal(matching.length, 1, 'Expected one ' + event + ' confirmation for the correct appointment.');
      assert.equal(Date.parse(matching[0].payload.startsAt), Date.parse(startsAt));
    };
    const booked = await action('appointments', booking);
    assert.equal(booked.status, 'scheduled');
    assert.equal(booked.providerId, provider.id);
    assert.equal((await action('appointments', booking)).id, booked.id, 'Booking retry must return the existing appointment.');
    assert.ok(!(await available()).includes(first));
    const afterBooking = await account();
    checkAlert(afterBooking, 'appointment.booked', booked.id, first);
    assert.ok(afterBooking.appointments.some((visit) => visit.id === booked.id && visit.provider_name === fixture.provider && visit.service_name === fixture.service));

    const moved = await action('appointments/' + booked.id + '/reschedule', { startsAt: next });
    assert.equal(moved.status, 'scheduled');
    assert.notEqual(moved.id, booked.id);
    const afterMove = await account();
    checkAlert(afterMove, 'appointment.rescheduled', moved.id, next);
    assert.ok(afterMove.appointments.some((visit) => visit.id === booked.id && visit.status === 'rescheduled'));
    assert.ok(afterMove.appointments.some((visit) => visit.id === moved.id && visit.rescheduled_from_id === booked.id && visit.service_name === fixture.service));
    const afterMoveSlots = await available();
    assert.ok(afterMoveSlots.includes(first));
    assert.ok(!afterMoveSlots.includes(next));

    await action('appointments/' + moved.id + '/cancel', { reason: 'Synthetic cancellation' });
    const afterCancel = await account();
    checkAlert(afterCancel, 'appointment.cancelled', moved.id, next);
    assert.ok(afterCancel.appointments.some((visit) => visit.id === moved.id && visit.status === 'cancelled'));
    assert.ok((await available()).includes(next));
    const staffVisit = await api('/appointments?date=' + clinicDate, undefined, 'GET');
    assert.ok(staffVisit.some((visit) => visit.id === moved.id && visit.status === 'cancelled'));
    console.log('PASS salon service and stylist, booking retries, rescheduling, cancellation, released slots and correct customer confirmations');
  }

  if (!staffRun && category === 'gym') {
    step = 'gym membership purchase and class reservation';
    assert.ok(!process.env.RAZORPAY_KEY_ID && !process.env.RAZORPAY_KEY_SECRET, 'Run the gym journey with Razorpay keys unset.');
    const actors = [[patientId,'customer'],[doctorId,'provider'],[receptionistId,'receptionist']];
    for (const [id, role] of actors) {
      await client.query("INSERT INTO users(id,email,full_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",
        [id,slug + '-' + role + '@example.invalid','Gym QA ' + role]);
      if (role === 'customer') continue;
      const member = (await client.query("INSERT INTO business_members(business_id,user_id,status) VALUES($1,$2,'active') RETURNING id",
        [businessId,id])).rows[0].id;
      await client.query('INSERT INTO member_roles(business_id,member_id,role_id,branch_id) SELECT $1,$2,id,$4 FROM roles WHERE business_id=$1 AND code=$3',
        [businessId,member,role,application.branchId]);
      if (role === 'provider') await client.query('UPDATE provider_profiles SET member_id=$2 WHERE id=$1 AND business_id=$3',
        [provider.id,member,businessId]);
    }
    const customer = 'turno_customer=' + await sessions.issue(client, patientId, 'customer', origin.origin, null, true);
    const reception = 'turno_business=' + await sessions.issue(client, receptionistId, 'business', origin.origin, businessId);
    const trainer = 'turno_business=' + await sessions.issue(client, doctorId, 'business', origin.origin, businessId);
    const desk = (action, input = {}, cookie, status) => api('/gym/desk', {
      branch: application.branchId, action, ...input,
    }, 'POST', cookie, status);
    const post = (path, body, status) => json('customer', path, { method: 'POST', cookie: customer, body }, status).then((result) => result.data);
    const account = () => json('customer', 'me/account', { cookie: customer }).then((result) => result.data);
    const facility = await desk('facility', { name: 'QA Fitness studio', capacity: '8' });
    const plan = await api('/membership-plans', { name: 'QA Monthly pass', durationUnit: 'month', durationCount: 1,
      priceMinor: 10000, currency: 'INR', accessScope: 'all_facilities', branchScope: 'single_branch', startRule: 'on_purchase' });
    const gymClass = await desk('class', { trainer: provider.id, facility: facility.id, start: clinicDate + 'T10:00',
      end: clinicDate + 'T10:45', capacity: '8', wait: '2', title: 'QA Strength circuit' });
    const { data: profile } = await json('customer', 'marketplace/businesses/' + slug, { cookie: customer });
    assert.ok(profile.membershipPlans.some((item) => item.id === plan.id), 'The membership must appear on the public gym profile.');
    const { data: classes } = await json('customer', 'marketplace/businesses/' + slug + '/classes', { cookie: customer });
    assert.ok(classes.some((item) => item.id === gymClass.id), 'The class must appear in the customer schedule.');
    const membership = await post('memberships/purchase', { businessId, homeBranchId: application.branchId, planId: plan.id });
    await json('customer', 'memberships/' + membership.id + '/qr-pass', { cookie: customer }, 409);
    const payment = await post('payments/orders/membership', { membershipId: membership.id });
    assert.equal(payment.mockMode, true);
    await post('payments/orders/' + payment.id + '/simulate-capture', {});
    const pass = (await json('customer', 'memberships/' + membership.id + '/qr-pass', { cookie: customer })).data;
    assert.equal(pass.membershipId, membership.id);
    assert.equal(pass.planName, 'QA Monthly pass');
    const booking = await post('classes/' + gymClass.id + '/book', { membershipId: membership.id });
    assert.equal(booking.status, 'booked');
    await post('classes/' + gymClass.id + '/book', { membershipId: membership.id }, 409);
    const bookedAccount = await account();
    assert.ok(bookedAccount.memberships.some((item) => item.id === membership.id && item.status === 'active'));
    assert.ok(bookedAccount.classBookings.some((item) => item.id === booking.bookingId && item.status === 'booked'));

    step = 'gym QR scan, attendance and checkout';
    const scan = await desk('scan', { facility: facility.id, code: pass.qrPayload }, reception);
    assert.equal(scan.granted, true);
    const repeat = await desk('scan', { facility: facility.id, code: pass.qrPayload }, reception);
    assert.equal(repeat.granted, false);
    assert.equal(repeat.result, 'replayed');
    const visits = (await account()).attendance.filter((visit) => visit.id === scan.attendanceId);
    assert.equal(visits.length, 1, 'The customer should see exactly one visit for the QR scan.');
    assert.equal(visits[0].method, 'qr');
    assert.equal(visits[0].facility_name, 'QA Fitness studio');
    assert.equal(visits[0].checked_out_at, null);
    assert.ok((await desk('attendance', {}, reception)).some((visit) => visit.id === scan.attendanceId));
    await desk('mark', { item: gymClass.id, booking: booking.bookingId, status: 'attended' }, trainer);
    await desk('checkout', { item: scan.attendanceId }, reception);
    const finished = await account();
    assert.ok(finished.attendance.some((visit) => visit.id === scan.attendanceId && visit.checked_out_at));
    assert.ok(finished.classBookings.some((item) => item.id === booking.bookingId && item.status === 'attended'));
    console.log('PASS gym membership and simulated payment, class reservation, branch QR scan, duplicate denial, class attendance and checkout');
  }

  if (staffRun) {
    step = 'staff invitations and role-based dashboards';
    const otherBranch = await api('/manage', { record: 'branch', id: '', name: 'Restricted QA branch', slug: 'restricted',
      address: '2 Test Street', city: 'Rajamundry', timezone: 'Asia/Kolkata', phone: '', status: 'inactive', hours: {} });
    const roleUsers = [['manager', managerId], ['receptionist', receptionistId], ['provider', doctorId]];
    await cdp('Network.enable');
    const inspectView = async (width, mobile, cookie) => {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile });
      await cdp('Network.setCookie', { name: 'turno_business', value: cookie.split('=')[1], url: origin.origin, httpOnly: true });
      await cdp('Page.navigate', { url: origin.origin + '/business/workspace' });
      let view;
      for (let attempt = 0; attempt < 75; attempt++) {
        const result = await cdp('Runtime.evaluate', {
          expression: '({ ready: Boolean(document.querySelector(".ad-work")), width: innerWidth, scrollWidth: document.documentElement.scrollWidth, ownerTools: Boolean(document.querySelector("a[href=\'/business/workspace/billing\']")) })',
          returnByValue: true,
        });
        view = result.result.value;
        if (view?.ready) break;
        await delay(250);
      }
      assert.ok(view?.ready, 'Staff workspace did not render.');
      assert.equal(view.ownerTools, false, 'Owner billing shortcut leaked into staff workspace.');
      assert.ok(view.scrollWidth <= view.width + 2, 'Dashboard overflow at ' + width + 'px (' + view.scrollWidth + 'px).');
      if (mobile) {
        let opened = false;
        for (let attempt = 0; attempt < 50; attempt++) {
          const result = await cdp('Runtime.evaluate', {
            expression: 'document.querySelector("dialog[open][aria-label=\'Business navigation\']") ? true : (document.querySelector("button[aria-label=\'Open menu\']")?.click(), false)',
            returnByValue: true,
          });
          opened = result.result.value;
          if (opened) break;
          await delay(160);
        }
        assert.ok(opened, 'The phone-width navigation did not open.');
        const clicked = await cdp('Runtime.evaluate', {
          expression: '(() => { const nav = document.querySelector("dialog[open][aria-label=\'Business navigation\']"); const link = nav?.querySelector("a[href=\'#schedule\']"); link?.click(); return !!link })()',
          returnByValue: true,
        });
        assert.equal(clicked.result.value, true, 'Schedule is unavailable from the mobile menu.');
        await delay(350);
        const applied = await cdp('Runtime.evaluate', {
          expression: 'location.hash === "#schedule" && !document.querySelector("dialog[open][aria-label=\'Business navigation\']")',
          returnByValue: true,
        });
        assert.equal(applied.result.value, true, 'The mobile drawer did not close after opening the schedule.');
      }
    };
    for (const [role, id] of roleUsers) {
      step = fixture.label + ' ' + role + ' invitation and sign-in';
      const staffEmail = slug + '-' + role + '@example.invalid';
      await client.query("INSERT INTO users(id,email,full_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",
        [id, staffEmail, 'Staff QA ' + role]);
      const invitation = await api('/staff/invite', { email: staffEmail, roleCode: role, branchId: application.branchId });
      const verified = 'turno_customer=' + await sessions.issue(client, id, 'customer', origin.origin, null, true);
      if (role === 'manager') {
        await json('customer', 'auth/invitations/accept', { method: 'POST', cookie: ownerCookie, body: { token: invitation.inviteToken } }, 404);
      }
      const { data: accepted } = await json('customer', 'auth/invitations/accept', {
        method: 'POST', cookie: verified, body: { token: invitation.inviteToken },
      });
      assert.equal(accepted.businessId, businessId);
      await json('customer', 'auth/invitations/accept', { method: 'POST', cookie: verified, body: { token: invitation.inviteToken } }, 404);
      if (role === 'provider') await api('/manage', { record: 'provider', id: provider.id, name: fixture.provider,
        type: fixture.providerType, specialization: '', price: '', status: 'active', bookable: true, member: accepted.memberId,
        branches: [application.branchId], services: [service.id] });
      const { data: create } = await json('business', 'passkeys/begin', {
        method: 'POST', cookie: verified, body: { email: staffEmail, slug, enroll: true },
      });
      const registration = await chromiumPasskey(create.options, 'register');
      await json('business', 'passkeys/finish', { method: 'POST', body: { id: create.id, response: registration } });
      const { data: begin } = await json('business', 'passkeys/begin', {
        method: 'POST', body: { email: staffEmail, slug },
      });
      const assertion = await chromiumPasskey(begin.options, 'authenticate');
      const signed = await json('business', 'passkeys/finish', { method: 'POST', body: { id: begin.id, response: assertion } });
      const staffCookie = signed.headers['set-cookie'][0].split(';')[0];

      step = fixture.label + ' ' + role + ' branch and desktop/mobile dashboard';
      const dashboard = await api('/dashboard', undefined, 'GET', staffCookie);
      assert.deepEqual(dashboard.branches.map((branch) => branch.id), [application.branchId]);
      assert.equal(dashboard.management, null);
      const path = category === 'hospital' ? '/clinic' : category === 'gym' ? '/gym/desk' : '/salon/desk';
      const action = category === 'hospital' ? 'access' : 'overview';
      const access = await api(path, { action, branch: application.branchId, date: clinicDate }, 'POST', staffCookie);
      if (role === 'provider') {
        assert.ok((access.rights ?? access).own.includes(provider.id));
      }
      await api(path, { action, branch: otherBranch.id, date: clinicDate }, 'POST', staffCookie, 403);
      await api('/publication', { published: true }, 'PATCH', staffCookie, 403);
      await inspectView(1280, false, staffCookie);
      await inspectView(390, true, staffCookie);
      await cdp('Emulation.clearDeviceMetricsOverride');
      console.log('PASS ' + fixture.label + ' ' + role + ' invite, passkey, branch isolation, and desktop/mobile dashboard');
    }
  }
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
      const users = [ownerId, adminId, patientId, receptionistId, doctorId, managerId];
      await client.query('DELETE FROM audit_logs WHERE actor_user_id=ANY($1::uuid[])', [users]);
      if (businessId) {
        await client.query('DELETE FROM outbox_events WHERE business_id=$1', [businessId]);
        await client.query('DELETE FROM queue_sessions WHERE business_id=$1', [businessId]);
        await client.query('DELETE FROM appointments WHERE business_id=$1', [businessId]);
        if (category === 'gym') {
          for (const table of ['attendance_records','class_bookings','class_sessions','memberships','invoices','payment_transactions','payment_orders']) {
            await client.query('DELETE FROM ' + table + ' WHERE business_id=$1',[businessId]);
          }
        }
        await client.query('DELETE FROM businesses WHERE id=$1 AND owner_user_id=$2', [businessId, ownerId]);
      }
      await client.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('Fixture cleanup failed (' + slug + ', ' + (error.code || error.name) + ').');
      process.exitCode = 1;
    }
    await client.end();
  }
}


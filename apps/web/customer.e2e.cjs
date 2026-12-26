// Run from the repository root with playwright-core and Chrome installed.
// The Next app and portal routes run against an isolated in-memory API.
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  assert = require('node:assert/strict');
const { chromium } = require(
  require.resolve('playwright-core', {
    paths: [process.cwd(), path.resolve('node_modules/.turno-check')],
  }),
);
const id = '11111111-1111-4111-8111-111111111111';
const user = {
  fullName: 'Sample Customer',
  email: 'customer@example.invalid',
  scope: 'customer',
  verified: true,
};
const place = {
  id,
  name: 'Studio Test',
  slug: 'studio-test',
  cities: ['Hyderabad'],
  categoryCode: 'gym',
  specializations: [],
  serviceNames: ['Yoga'],
  ratingAvg: 4.8,
  ratingCount: 3,
};
const now = new Date().toISOString(),
  future = new Date(Date.now() + 86400000).toISOString();
const account = {
  profile: { language: 'en', joined: now },
  appointments: [
    {
      id,
      status: 'scheduled',
      business_id: id,
      business_slug: place.slug,
      business_name: place.name,
      branch_name: 'Main',
      provider_name: 'Trainer',
      service_name: 'Personal training',
      service_ids: [id],
      events: [],
      starts_at: future,
      ends_at: new Date(Date.now() + 90000000).toISOString(),
      price_minor: 90000,
      payment_status: 'paid',
      currency: 'INR',
    },
  ],
  queues: [],
  notifications: [
    {
      id,
      created_at: now,
      event_type: 'appointment.confirmed',
      related_type: 'appointment',
      related_id: id,
      status: 'sent',
      channel: 'in_app',
    },
  ],
  attendance: [],
  classBookings: [],
  memberships: [
    {
      id,
      business_slug: place.slug,
      business_id: id,
      business_name: place.name,
      plan_name: 'Fitness',
      status: 'active',
      starts_on: '2025-01-01',
      today: '2026-06-01',
      ends_on: '2099-12-31',
      freezes: [],
      trainers: [],
    },
  ],
  payments: [
    {
      id,
      business_name: place.name,
      purpose: 'membership',
      amount_minor: 90000,
      currency: 'INR',
      status: 'paid',
      created_at: now,
    },
  ],
  dependents: [],
};
let prefs = [],
  tickets = [],
  messages = [],
  saved = [],
  failPrefs = true,
  failRefresh = false,
  failTickets = false;
function handle(url, body) {
  switch (url) {
    case '/marketplace/businesses/studio-test':
      return {
        ...place,
        branches: [
          { id, name: 'Main', city: 'Hyderabad', addressLine1: 'Test Street' },
        ],
        providers: [
          {
            id,
            displayName: 'Test Coach',
            branchIds: [id],
            providerType: 'trainer',
          },
        ],
        services: [
          {
            id,
            name: 'Yoga',
            priceMinor: 90000,
            currency: 'INR',
            durationMinutes: 60,
            allowPayAtLocation: true,
          },
        ],
        reviews: [],
        intakeFields: [],
        resources: [],
        providerServices: [],
      };
    case '/marketplace/providers/' + id + '/slots':
      return [
        {
          available: true,
          startsAt: future,
          endsAt: account.appointments[0].ends_at,
          localTime: '10:30',
        },
      ];
    case '/appointments': {
      const created = {
        ...account.appointments[0],
        id: '22222222-2222-4222-8222-222222222222',
        service_name: 'Yoga',
        status: 'scheduled',
        payment_status: 'unpaid',
        starts_at: body.startsAt,
      };
      account.appointments.push(created);
      return {
        id: created.id,
        startsAt: created.starts_at,
        endsAt: created.ends_at,
        priceMinor: 90000,
        currency: 'INR',
        status: 'scheduled',
      };
    }
    case '/appointments/22222222-2222-4222-8222-222222222222/cancel':
      account.appointments[1].status = 'cancelled';
      return {};
    case '/me/notifications/read':
      account.notifications[0].status = 'read';
      return {};

    case '/auth/me':
      if (body) Object.assign(user, body);
      return user;
    case '/me/live':
      return { queues: account.queues, notifications: account.notifications };
    case '/me/account':
      return failRefresh ? null : account;
    case '/me/notification-preferences':
      if (failPrefs) return null;
      if (body)
        prefs = [
          {
            channel: body.channel,
            event_type: body.eventType,
            enabled: body.enabled,
          },
        ];
      return prefs;
    case '/me/dependents':
      account.dependents = [
        { id, full_name: body.fullName, relationship: body.relationship },
      ];
      return account.dependents[0];
    case '/me/dependents/remove':
      account.dependents = [];
      return {};
    case '/support/tickets':
      if (failTickets) return null;
      if (body) {
        tickets = [
          {
            id,
            subject: body.subject,
            category: body.category,
            createdAt: now,
            status: 'open',
          },
        ];
        messages = [
          { id, body: body.body, author_name: 'Test', created_at: now },
        ];
        return tickets[0];
      }
      return tickets;
    case '/support/tickets/' + id:
      return { ticket: tickets[0], messages };
    case '/support/tickets/' + id + '/messages':
      messages.push({
        id: 'reply',
        author_name: 'Test',
        body: body.body,
        created_at: now,
      });
      return {};
    case '/marketplace/businesses':
      return [place];
    case '/me/favourites':
      if (body) saved = body.saved ? [id] : [];
      return saved;
    case '/marketplace/businesses/studio-test/classes':
      return [
        {
          id,
          businessId: id,
          title: 'Yoga',
          startsAt: future,
          endsAt: account.appointments[0].ends_at,
          capacity: 2,
          bookedCount: 0,
          waitlistedCount: 0,
        },
      ];
    case '/classes/' + id + '/book':
      account.classBookings = [
        {
          id,
          class_session_id: id,
          title: 'Yoga',
          starts_at: future,
          ends_at: account.appointments[0].ends_at,
          status: 'booked',
          session_status: 'scheduled',
        },
      ];
      return { status: 'booked' };
    case '/classes/' + id + '/cancel':
      account.classBookings = [];
      return {};
    case '/memberships/' + id + '/qr-pass':
      return { qrPayload: 'test-only' };
    default:
      console.log('Unexpected endpoint', url);
      return null;
  }
}
async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return 'http://127.0.0.1:' + server.address().port;
}
async function test() {
  const api = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const data = handle(req.url.split('?')[0], raw ? JSON.parse(raw) : null);
    res.writeHead(data ? 200 : 503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data || { message: 'Temporary error' }));
  });
  process.env.INTERNAL_API_URL = await listen(api);
  process.env.NEXT_TELEMETRY_DISABLED = '1';
  const root = path.resolve('dist/customer-browser-test');
  fs.mkdirSync(root, { recursive: true });
  for (const f of [
    'src',
    'tsconfig.json',
    'postcss.config.mjs',
    'tailwind.config.ts',
    'package.json',
  ])
    fs.cpSync('apps/web/' + f, path.join(root, f), { recursive: true });
  const localLenis = path.join(__dirname, 'node_modules/lenis');
  if (fs.existsSync(localLenis))
    fs.cpSync(localLenis, path.join(root, 'node_modules/lenis'), {
      recursive: true,
    });
  process.chdir(root);
  const web = http.createServer();
  const origin = (process.env.WEB_URL = await listen(web));
  const app = require('next')({
    dev: true,
    dir: root,
    hostname: '127.0.0.1',
    port: web.address().port,
    conf: { devIndicators: false, transpilePackages: ['@turno/shared'] },
  });
  await app.prepare();
  web.on('request', app.getRequestHandler());
  const browser = await chromium.launch({
    channel: process.env.TEST_BROWSER || 'chrome',
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 640 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      if (/^\/(images|fonts)\//.test(u.pathname)) {
        const f = path.resolve(__dirname, 'public' + u.pathname);
        if (fs.existsSync(f)) return r.fulfill({ path: f });
      }
      return r.continue();
    });
    await page
      .context()
      .addCookies([{ name: 'turno_customer', value: 'fixture', url: origin }]);
    const el = (s) => page.locator(s),
      button = (name) =>
        page.getByRole('button', { name, exact: true }).click(),
      text = (t) => page.getByText(t, { exact: true }).first().waitFor();
    async function go(hash, selector) {
      await page.evaluate((h) => (location.hash = h), hash);
      await el(selector).first().waitFor();
    }
    const overflow = [];
    async function check() {
      const diff = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (diff > 1)
        console.log('Overflow', page.viewportSize().width, page.url(), diff);
      if (diff > 1)
        overflow.push([
          page.viewportSize().width,
          page.url().split('#').pop(),
          diff,
        ]);
    }
    await page.goto(origin + '/account#preferences', {
      timeout: 120000,
      waitUntil: 'domcontentloaded',
    });
    await text('Notification preferences unavailable');
    failPrefs = false;
    await button('Try again');
    await text('Delivery preferences');
    await el('[role=switch]').first().click();
    await text('Turn alerts disabled.');
    await el('.ac-body[aria-busy=false]').waitFor();
    assert.equal(prefs[0].enabled, false);
    await el('.ac nav a[href="#profile"]').click();
    await el('[name=name]').fill('Test Customer');
    await button('Save profile');
    await text('Profile saved.');
    await el('.ac nav a[href="#family"]').click();
    await button('+ Add member');
    await el('[name=fullName]').fill('Test Child');
    await button('Save member');
    await text('Test Child');
    await button('Edit');
    await el('[name=fullName]').fill('Edited Child');
    await button('Save member');
    await text('Edited Child');
    await button('Edit');
    await button('Remove');
    await text('Saved members (0)');
    console.log('PASS profile, preferences recovery and family');
    await el('.ac nav a[href="#payments"]').click();
    await el('.ac summary').click();
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      button('Download receipt'),
    ]);
    assert.match(file.suggestedFilename(), /Turno-/);
    await el('.ac input[type=search]').fill('unmatched');
    await text('0 orders');
    await button('Clear filters');
    await text('1 order');
    await el('.ac nav a[href="#support"]').click();
    await el('[name=subject]').fill('Test question');
    await el('[name=body]').fill('Test message');
    await button('Submit request');
    await text('Test message');
    await el('.ac-body[aria-busy=false]').waitFor();
    await el('[name=body]').fill('Test response');
    await button('Send reply');
    await text('Test response');
    await el('.ac-body[aria-busy=false]').waitFor();
    failRefresh = true;
    await button('Refresh account');
    await el('.cd-warning').waitFor();
    failRefresh = false;
    await button('Retry');
    await el('.cd-warning').waitFor({ state: 'hidden' });
    failTickets = true;
    await button('Refresh account');
    await text('Support requests unavailable');
    failTickets = false;
    await button('Try again');
    await text('My requests (1)');
    console.log('PASS payment filters, receipt, support, refresh recovery');
    await go('alerts', '.lv-tools');
    await button('Mark all read');
    await button('Unread (0)');
    await text('You’re all caught up.');
    await button('All');
    await el('.lv-row a').click();
    await el('.vs-back').waitFor();
    await go('passes', '.fit-ticket');
    await button('Show check-in QR');
    await el('.fit-grid svg').first().waitFor();
    await button('Hide pass');
    await go('classes', '.fit-tools select');
    await button('Book class');
    await button('Cancel booking');
    await page.getByRole('button', { name: 'Book class' }).waitFor();
    await go('appointments', '.vs-card');
    await el('.vs-card').click();
    await el('.vs-back').waitFor();
    console.log('PASS QR, classes, appointment details');
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width < 500 ? 568 : 900 });
      for (const [hash, selector] of Object.entries({
        home: '.cd-welcome',
        appointments: '.vs-card',
        history: '.vs-empty',
        queues: '.lv-title',
        alerts: '.lv-tools',
        memberships: '.fit-ticket',
        classes: 'select[aria-label="Gym"]',
        attendance: '.fit-stats',
        profile: 'input[name=name]',
        family: '.ac-body button',
        preferences: '.ac-toggle',
        payments: '.ac-filters',
        settings: 'select[name=language]',
        support: '[name=subject]',
      })) {
        await go(hash, selector);
        await page.waitForTimeout(75);
        await check();
      }
      console.log('Checked width', width);
    }
    await page.setViewportSize({ width: 360, height: 640 });
    await go('home', '.cd-search');
    await el('.cd-search input').fill('Yoga');
    await el('.cd-search button').click();
    await el('.mk-heart').first().click({ timeout: 90000 });
    await el('.mk-heart[aria-pressed=true]').first().waitFor();
    await check();
    console.log('PASS discovery and favourites');
    await el('a[href*="/book/studio-test"]').first().click();
    await page
      .getByRole('button', { name: '10:30', exact: true })
      .click({ timeout: 80000 });
    await page.getByLabel('Pay at venue').check();
    await check();
    await page.getByRole('button', { name: /Confirm ·/ }).click();
    await text('Booking confirmed');
    await page.getByRole('link', { name: 'View booking details' }).click();
    await button('Cancel appointment');
    await button('Confirm cancellation');
    await text('Appointment cancelled.');
    await go('cancelled', '.vs-card');
    await text('Yoga');
    console.log(
      'PASS storefront, venue checkout, cancellation, cancelled history',
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(overflow, []);
  } catch (e) {
    const p = browser.contexts()[0].pages()[0];
    console.log(
      (
        await p
          .locator('body')
          .innerText({ timeout: 2000 })
          .catch(() => '')
      ).slice(-550),
    );
    throw e;
  } finally {
    await browser.close();
    web.close();
    api.close();
    await Promise.race([app.close(), new Promise((r) => setTimeout(r, 1500))]);
  }
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

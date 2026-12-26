const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  assert = require('node:assert/strict');
const { chromium } = require(
  require.resolve('playwright-core', {
    paths: [process.cwd(), path.resolve('node_modules/.turno-check')],
  }),
);
const now = new Date().toISOString();
const id = '11111111-1111-4111-8111-111111111111';
const rows = [
  'Studio North',
  'Lotus Clinic',
  'Move Fitness',
  'Bloom Salon',
  'Sage Healthcare',
  'Pulse Gym',
  'Aura Beauty',
  'Peak Gym',
].map((name, i) => ({
  name,
  id: id.slice(0, -1) + i,
  slug: 'test-' + i,
  ownerName: 'Test Owner',
  ownerEmail: 'test@example.invalid',
  categoryCode: ['salon', 'hospital', 'gym'][i % 3],
  status: [
    'approved',
    'pending_review',
    'approved',
    'suspended',
    'approved',
    'pending_review',
    'approved',
    'approved',
  ][i],
  branch: { city: 'Hyderabad' },
  documents: [],
  createdAt: now,
  metrics: {
    appointments: 25,
    branches: 1,
    queues: 1,
    customers: 12,
    waiting: 4,
  },
  subscription: {
    plan: 'growth',
    status: i === 2 ? 'past_due' : 'active',
    end: now,
  },
}));
const ticket = {
  id,
  subject: 'Payment receipt missing',
  status: 'open',
  priority: 'high',
  created_at: now,
  raised_by_name: 'Sample User',
  category: 'payment',
};
function handle(url) {
  switch (url) {
    case '/auth/me':
      return {
        scope: 'admin',
        email: 'sample@example.invalid',
        fullName: 'Hemanth',
      };
    case '/admin/overview':
      return {
        totalBusinesses: 8,
        approvedBusinesses: 5,
        pendingBusinesses: 2,
        totalCustomers: 96,
        totalAppointments: 200,
        paidRevenueMinor: 1450000,
        activeQueues: 8,
      };
    case '/admin/applications':
      return rows;
    case '/admin/support/tickets':
      return [ticket];
    case '/support/tickets/' + id:
      return { ticket, messages: [] };
    case '/admin/audit-logs':
      return [
        {
          id,
          action: 'business.approved',
          actor_kind: 'admin',
          created_at: now,
        },
      ];
    case '/admin/finance/reconciliation':
      return {
        windowDays: 30,
        totals: {
          grossMinor: 1000,
          refundedMinor: 0,
          platformCommissionMinor: 0,
        },
        businesses: [],
      };
    case '/admin/plans':
      return [
        {
          name: 'Growth',
          price_minor: 9900,
          code: 'growth',
          billing_interval: 'month',
          currency: 'INR',
          commission_bps: 200,
          is_active: true,
          limits: {},
        },
      ];
    case '/admin/reviews':
    case '/admin/settings':
      return [];
    default:
      console.log('Unexpected path', url);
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
  const root = path.resolve('dist/admin-browser-test');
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
  const origin = (process.env.ADMIN_ORIGIN = await listen(web));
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
      .addCookies([{ name: 'turno_admin', value: 'test', url: origin }]);
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(origin + '/admin/dashboard', {
      timeout: 120000,
      waitUntil: 'domcontentloaded',
    });
    await page.locator('.ad-board').waitFor({ timeout: 60000 });
    await page
      .getByText('business.approved')
      .first()
      .waitFor({ timeout: 60000 });
    await page.screenshot({ path: 'overview.png' });
    await page.getByRole('button', { name: 'Pending', exact: true }).click();
    assert.equal(await page.locator('a.ad-row').count(), 2);
    await page.getByLabel('Search platform').fill('Pulse');
    await page.locator('.ad-search a').first().click();
    await page.getByRole('heading', { name: 'Pulse Gym' }).waitFor();
    await page.screenshot({ path: 'application.png' });
    await page.locator('.ad-fixed a[href="#directory"]').click();
    await page.getByLabel('Find businesses').fill('Pulse');
    assert.equal(await page.locator('.ad-directory tbody tr').count(), 1);
    await Promise.all([
      page.waitForEvent('download'),
      page.getByText('Export CSV').click(),
    ]);
    const problems = [];
    for (const width of [1440, 1024, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const id of [
        'overview',
        'businesses',
        'directory',
        'operations',
        'subscriptions',
        'plans',
        'finance',
        'support',
        'moderation',
        'announcements',
        'audit',
        'settings',
      ]) {
        await page.evaluate((id) => (location.hash = id), id);
        await page
          .locator('.ad-panel.ad-view-' + id)
          .waitFor({ state: 'attached' });
        await page.waitForTimeout(140);
        assert.equal(
          await page.locator('main > .ad-directory').count(),
          ['operations', 'subscriptions', 'directory'].includes(id) ? 1 : 0,
        );
        if (
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          )
        )
          problems.push([width, id]);
        if (width === 390 && id === 'overview')
          await page.screenshot({ path: 'mobile.png' });
      }
      console.log('Checked 12 sections at', width);
    }
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.locator('dialog nav a[href="#overview"]').click();
    await page.locator('.ad-board').waitFor();
    console.log('Layout exceptions', problems);
    assert.deepEqual(errors, []);
    assert.deepEqual(problems, []);
    console.log(
      'Admin navigation, filters, search, export and responsive checks passed',
    );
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

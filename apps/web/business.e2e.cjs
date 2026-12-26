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
let kind = 'hospital';
const rights = {
  own: [],
  reception: true,
  patients: true,
  schedule: true,
  reports: true,
  book: true,
  bill: true,
  manage: true,
  members: true,
  plans: true,
  classes: true,
  checkin: true,
  sales: true,
};
const today = new Date().toISOString().slice(0, 10);
const names = {
  hospital: 'Cedar Health Clinic',
  salon: 'Studio North',
  gym: 'Pulse Fitness',
};
function handle(url, body) {
  const provider_type = {
    hospital: 'doctor',
    salon: 'stylist',
    gym: 'trainer',
  }[kind];
  const providerName = kind === 'hospital' ? 'Dr Anika Rao' : 'Anika Rao';
  const service = {
    hospital: 'General consultation',
    salon: 'Haircut & styling',
    gym: 'Personal training',
  }[kind];
  if (url === '/auth/me')
    return { scope: 'business', businessId: id, fullName: 'Sam Patel' };
  if (url.endsWith('/dashboard'))
    return {
      business: { name: names[kind], category_code: kind, slug: 'studio' },
      management: { members: [], invitations: [] },
      metrics: { todayAppointments: 4, completedToday: 2, waitingInQueue: 3 },
      branches: [
        {
          id,
          name: 'Central',
          status: 'active',
          city: 'Hyderabad',
          timezone: 'Asia/Kolkata',
          operating_hours: {},
          slug: 'main',
        },
      ],
      services: [
        {
          id,
          name: service,
          branch_ids: [id],
          duration_minutes: 30,
          price_minor: 50000,
          currency: 'INR',
          is_active: true,
          allow_pay_at_location: true,
        },
      ],
      providers: [
        {
          id,
          status: 'active',
          display_name: providerName,
          is_bookable: true,
          branch_ids: [id],
          provider_type,
          service_ids: [id],
        },
      ],
    };
  if (url.endsWith('/appointments'))
    return ['Aria', 'Neha', 'Sara', 'Amit', 'Ali', 'Isha'].map(
      (customerName, i) => ({
        id: id.slice(0, -1) + i,
        providerName,
        branchId: id,
        branchName: 'Central',
        customerName,
        serviceName: service,
        status: [
          'completed',
          'completed',
          'in_progress',
          'checked_in',
          'scheduled',
          'scheduled',
        ][i],
        startsAt: today + 'T0' + (i + 3) + ':00:00Z',
      }),
    );
  if (body?.action === 'access') return rights;
  if (body?.action === 'overview')
    return {
      rights,
      plans: [],
      facilities: [],
      visits: [],
      resources: [],
      packages: [],
      today,
    };
  return [];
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
  const root = path.resolve('dist/business-browser-test');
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
      .addCookies([{ name: 'turno_business', value: 'test', url: origin }]);
    const problems = [];
    for (kind of ['hospital', 'salon', 'gym']) {
      const desk = { hospital: 'clinic', salon: 'salon', gym: 'gym' }[kind];
      await page.setViewportSize({ width: 1440, height: 960 });
      await page.goto(origin + '/business/workspace', {
        waitUntil: 'domcontentloaded',
        timeout: 120000,
      });
      await page
        .locator('.ad-tasks a[href*="/"]')
        .first()
        .waitFor({ timeout: 60000 });
      await page.screenshot({ path: kind + '.png' });
      await page
        .getByRole('button', { name: 'Completed', exact: true })
        .click();
      assert.equal(await page.locator('a.ad-row').count(), 2);
      await page.locator('.ad-tasks a[href*="/"]').first().click();
      await page.locator('.bw-panel nav button[aria-pressed=true]').waitFor();
      await page.locator('.bw-loading').waitFor({ state: 'hidden' });
      await page.screenshot({ path: kind + '-desk.png' });
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        for (const key of [
          'overview',
          'schedule',
          desk,
          'activity',
          'team',
          'services',
          'branches',
          'live-queue',
        ]) {
          await page.evaluate((k) => (location.hash = k), key);
          await page
            .locator('.ad-fixed nav a[href="#' + key + '"][aria-current=page]')
            .waitFor({ state: 'attached' });
          if (key === desk)
            await page
              .locator('.bw-panel nav button[aria-pressed=true]')
              .waitFor();
          if (key === 'live-queue')
            await page.getByText('No queues for today').waitFor();
          if (key === 'overview')
            await page.locator('.ad-tasks a[href*="/"]').first().waitFor();
          await page.waitForTimeout(100);
          if (
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth + 1,
            )
          )
            problems.push([kind, key, width]);
          if (width === 390 && key === 'overview')
            await page.screenshot({ path: kind + '-mobile.png' });
        }
        console.log(kind, width, 'checked');
      }
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.locator('dialog nav a[href="#overview"]').click();
      await page.locator('.ad-board').waitFor();
    }
    for (const key of Object.keys(rights))
      if (key !== 'own') rights[key] = false;
    rights.checkin = true;
    await page.goto(origin + '/business/workspace#gym/plans', {
      waitUntil: 'domcontentloaded',
    });
    await page.locator('.bw-panel nav button[aria-pressed=true]').waitFor();
    assert.equal(
      await page.locator('.bw-panel nav button[aria-pressed=true]').innerText(),
      'Attendance',
    );
    assert.equal(
      await page.locator('.bw-panel nav button[aria-pressed]').count(),
      1,
    );
    await page.evaluate(() => (location.hash = 'overview'));
    await page.locator('.ad-tasks a[href="#gym/attendance"]').waitFor();
    assert.equal(
      await page.locator('.ad-tasks a[href="#gym/plans"]').count(),
      0,
    );
    console.log('Restricted gym navigation passed');
    console.log('Layout issues', problems);
    assert.deepEqual(errors, []);
    assert.deepEqual(problems, []);
  } catch (e) {
    console.log(
      (
        await browser.contexts()[0].pages()[0].locator('body').innerText()
      ).slice(-650),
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

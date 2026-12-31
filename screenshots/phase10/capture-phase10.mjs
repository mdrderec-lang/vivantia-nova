/**
 * Drivers Portal Phase 10 visual + functional verification.
 * Same VM route as Phases 6-9: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase10/capture-phase10.mjs
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteerModule = require(
  process.env.PUPPETEER_CORE_PATH || 'puppeteer-core',
);
const puppeteer = puppeteerModule.default || puppeteerModule;
const base = 'http://127.0.0.1:3100';
const out = new URL('.', import.meta.url).pathname;

const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROMIUM_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  pipe: true,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

async function newPage(width, height) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const url = req.url();
    if (!url.startsWith(base)) {
      req.continue().catch(() => {});
      return;
    }
    try {
      const res = await fetch(url, {
        method: req.method(),
        headers: req.headers(),
        body: req.postData() || undefined,
        redirect: 'manual',
      });
      const headers = Object.fromEntries(res.headers.entries());
      delete headers['content-encoding'];
      delete headers['content-length'];
      delete headers['transfer-encoding'];
      delete headers['connection'];
      await req.respond({
        status: res.status,
        headers,
        body: Buffer.from(await res.arrayBuffer()),
      });
    } catch (error) {
      await req.abort().catch(() => {});
      console.error('proxy fail', url, String(error).slice(0, 200));
    }
  });
  return page;
}

const results = [];
const checks = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, detail = '') =>
  checks.push({ name, ok: Boolean(ok), detail });

async function loginAsDriver(page, { clear = true } = {}) {
  await page.goto(`${base}/drivers/login`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  if (clear) {
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.reload({ waitUntil: 'networkidle2' });
  }
  await wait(500);
  await page.click('[data-role="driver"]');
  await wait(300);
  check(
    'driver picker visible',
    await page.evaluate(() =>
      Boolean(document.querySelector('[data-testid="driver-picker"]')),
    ),
  );
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () =>
      location.pathname === '/drivers' &&
      document.querySelector('[data-testid="driver-self-service"]'),
    { timeout: 30000 },
  );
  await wait(900);
}

async function scenario(name, width, height, run) {
  const page = await newPage(width, height);
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await run(page);
  await wait(500);
  const info = await page.evaluate(() => ({
    dir: document.querySelector('.vn-portal')?.getAttribute('dir'),
    lang: document.querySelector('.vn-portal')?.getAttribute('lang'),
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    path: location.pathname,
  }));
  await page.screenshot({ path: `${out}${name}.png` });
  results.push({ name, ...info, overflow: info.scrollW > info.innerW, errors });
  await page.close();
}

const clickTab = async (page, tab) => {
  await page.evaluate((t) => {
    document.querySelector(`[data-tab="${t}"]`)?.click();
  }, tab);
  await wait(700);
};

// 1. Driver home AR mobile 360px + isolation + check-in/out + PWA meta.
await scenario('driver-home-ar-mobile', 360, 740, async (p) => {
  await loginAsDriver(p);
  const iso = await p.evaluate(() => {
    const text = document.body.innerText;
    return {
      selfService: Boolean(
        document.querySelector('[data-testid="driver-self-service"]'),
      ),
      ownName: text.includes('أحمد الشمري'),
      otherDriver: text.includes('محمد خان') || text.includes('VN-DRV-002'),
      managementNav: Boolean(document.querySelector('[data-module]')),
      roleSwitcher: Boolean(
        document.querySelector('[data-testid="role-switcher"]'),
      ),
      bottomTabs: document.querySelectorAll('[data-tab]').length,
      manifestLink: document
        .querySelector('link[rel="manifest"]')
        ?.getAttribute('href'),
      themeColor: document
        .querySelector('meta[name="theme-color"]')
        ?.getAttribute('content'),
      appleCapable: document
        .querySelector('meta[name="mobile-web-app-capable"]')
        ?.getAttribute('content'),
    };
  });
  check('driver shell rendered', iso.selfService);
  check('own identity visible', iso.ownName);
  check('no other driver in UI', !iso.otherDriver);
  check(
    'no management nav / role switcher',
    !iso.managementNav && !iso.roleSwitcher,
  );
  check('5 bottom tabs', iso.bottomTabs === 5, String(iso.bottomTabs));
  check(
    'manifest link tag',
    iso.manifestLink?.includes('manifest'),
    iso.manifestLink,
  );
  check('theme-color meta', iso.themeColor === '#012a1c', iso.themeColor);

  // Check-in then check-out (demo, audit-logged, shared attendance state).
  await p.click('[data-action="check-in"]');
  await wait(600);
  const afterIn = await p.evaluate(() => ({
    state: document.querySelector('[data-testid="check-state"]')?.textContent,
    stored: (localStorage.getItem('vn-operations-demo-v1') || '').includes(
      '"selfService":true',
    ),
    audit: (sessionStorage.getItem('vn-drivers-demo-audit') || '').includes(
      'driver_check_in',
    ),
  }));
  check(
    'check-in updates state + storage + audit',
    afterIn.stored && afterIn.audit,
    afterIn.state,
  );
  await p.click('[data-action="check-out"]');
  await wait(600);
  const afterOut = await p.evaluate(() =>
    (sessionStorage.getItem('vn-drivers-demo-audit') || '').includes(
      'driver_check_out',
    ),
  );
  check('check-out audit-logged', afterOut);
});

// 2. Payslip AR mobile (pay tab) + renewal/contact requests, then Admin inbox.
await scenario('driver-payslip-ar-mobile', 390, 844, async (p) => {
  await loginAsDriver(p);
  await clickTab(p, 'pay');
  const pay = await p.evaluate(() => ({
    estimate: Boolean(
      document.querySelector('[data-testid="driver-estimate"]'),
    ),
    payslip: Boolean(document.querySelector('[data-testid="driver-payslip"]')),
    net: document.querySelector('[data-testid="payslip-net"]')?.textContent,
    required: document.body.innerText.includes('REQUIRED'),
  }));
  check('estimate + payslip visible', pay.estimate && pay.payslip, pay.net);
  check('REQUIRED placeholders on payslip', pay.required);

  await clickTab(p, 'documents');
  await p.evaluate(() =>
    document.querySelector('[data-action="renew-iqama"]')?.click(),
  );
  await wait(600);
  const renewal = await p.evaluate(() => ({
    notice: Boolean(document.querySelector('[data-testid="driver-notice"]')),
    stored: (localStorage.getItem('vn-driver-requests-demo-v1') || '').includes(
      'document_renewal',
    ),
  }));
  check('renewal request stored + notice', renewal.notice && renewal.stored);

  await clickTab(p, 'account');
  await p.type('[data-testid="driver-contact"] input[type="tel"]', '123');
  await p.click('[data-action="contact-request"]');
  await wait(400);
  check(
    'invalid phone rejected',
    await p.evaluate(() =>
      Boolean(
        document.querySelector('[data-testid="driver-contact"] [role="alert"]'),
      ),
    ),
  );
  await p.evaluate(() => {
    const input = document.querySelector(
      '[data-testid="driver-contact"] input[type="tel"]',
    );
    input.value = '';
  });
  await p.type(
    '[data-testid="driver-contact"] input[type="tel"]',
    '0500000101',
  );
  await p.click('[data-action="contact-request"]');
  await wait(600);
  check(
    'contact request stored locally',
    await p.evaluate(() =>
      (localStorage.getItem('vn-driver-requests-demo-v1') || '').includes(
        'contact_update',
      ),
    ),
  );

  // Admin sees the requests in Notifications (same browser storage).
  await p.goto(`${base}/drivers/login`, { waitUntil: 'networkidle2' });
  await wait(500);
  await p.click('[data-role="admin"]');
  await p.click('button[type="submit"]');
  await p.waitForFunction(
    () => location.pathname === '/drivers' && document.querySelector('main'),
    { timeout: 30000 },
  );
  await wait(900);
  await p.evaluate(() => {
    document.querySelector('[data-module="12"]')?.click();
  });
  await wait(800);
  const inbox = await p.evaluate(() => ({
    inbox: Boolean(
      document.querySelector('[data-testid="driver-requests-inbox"]'),
    ),
    text: document.querySelector('[data-testid="driver-requests-inbox"]')
      ?.textContent,
  }));
  check(
    'admin inbox shows driver requests',
    inbox.inbox && inbox.text?.includes('VN-DRV-001'),
    inbox.text?.slice(0, 160),
  );
  // Back to driver payslip for the screenshot.
  await loginAsDriver(p, { clear: false });
  await clickTab(p, 'pay');
});

// 3. Documents + vehicle AR mobile.
await scenario('driver-documents-ar-mobile', 390, 844, async (p) => {
  await loginAsDriver(p);
  await clickTab(p, 'documents');
  const docs = await p.evaluate(() => ({
    vehicle: Boolean(document.querySelector('[data-testid="driver-vehicle"]')),
    documents: Boolean(
      document.querySelector('[data-testid="driver-documents"]'),
    ),
    renewButtons: document.querySelectorAll('[data-action^="renew-"]').length,
  }));
  check('vehicle + documents visible', docs.vehicle && docs.documents);
  check(
    'renewal buttons per document',
    docs.renewButtons >= 4,
    String(docs.renewButtons),
  );
});

// 4. EN desktop driver view.
await scenario('driver-home-en-desktop', 1440, 1000, async (p) => {
  await loginAsDriver(p);
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(700);
  const en = await p.evaluate(() => ({
    dir: document.querySelector('.vn-portal')?.getAttribute('dir'),
    text: document.body.innerText.includes('Driver self-service'),
  }));
  check('EN LTR driver view', en.dir === 'ltr' && en.text);
});

await browser.close();
console.log(JSON.stringify({ results, checks }, null, 2));
const failed = checks.filter((c) => !c.ok);
const badShots = results.filter((r) => r.overflow || r.errors.length > 0);
console.log(
  `checks: ${checks.length - failed.length}/${checks.length} pass; ` +
    `screenshots: ${results.length}, overflow/errors in ${badShots.length}`,
);
if (failed.length || badShots.length) process.exitCode = 1;

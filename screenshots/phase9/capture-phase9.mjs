/**
 * Drivers Portal Phase 9 visual + functional verification.
 * Same VM route as Phase 6: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase9/capture-phase9.mjs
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

async function loginAs(page, role) {
  await page.goto(`${base}/drivers/login`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
    return document.fonts.ready;
  });
  await wait(500);
  await page.click(`[data-role="${role}"]`);
  await wait(200);
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () => location.pathname === '/drivers' && document.querySelector('main'),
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

const clickModule = async (page, idx) => {
  await page.evaluate((i) => {
    document.querySelector(`aside [data-module="${i}"]`)?.click() ||
      document.querySelector(`[data-module="${i}"]`)?.click();
  }, idx);
  await wait(800);
};

// Nav indices Phase 9: 12 Notifications, 13 Audit Log, 14 Print Center.
// 1. Notifications AR desktop (GM) + bell badge.
await scenario('notifications-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 12);
  checks.push({
    notifications_gm: await p.evaluate(() => ({
      module: Boolean(
        document.querySelector('[data-testid="notifications-module"]'),
      ),
      bell: Boolean(
        document.querySelector('[data-testid="notifications-bell"]'),
      ),
      unreadBadge: document.querySelector(
        '[data-testid="notifications-unread"]',
      )?.textContent,
      rows: document.querySelectorAll('[data-testid="alert-row"]').length,
      critical: document.querySelectorAll('[data-severity="critical"]').length,
      navCount: document.querySelectorAll('aside [data-module]').length,
    })),
  });
});
// 2. Audit AR desktop (GM) — role switch first so entries exist.
await scenario('audit-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await p.select('[data-testid="role-switcher"]', 'admin');
  await wait(500);
  await p.select('[data-testid="role-switcher"]', 'general_manager');
  await wait(500);
  await clickModule(p, 13);
  checks.push({
    audit_gm: await p.evaluate(() => ({
      module: Boolean(document.querySelector('[data-testid="audit-module"]')),
      rows: document.querySelectorAll('[data-testid="audit-row"]').length,
      exportEnabled: !document.querySelector('[data-testid="export-audit"]')
        ?.disabled,
      search: Boolean(document.querySelector('[data-testid="audit-search"]')),
    })),
  });
});
// 3. Print center AR desktop (GM) with pay-slip preview.
await scenario('print-ar-desktop', 1440, 1400, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 14);
  await p.evaluate(() =>
    document.querySelector('[data-testid="print-preview"]')?.scrollIntoView(),
  );
  await wait(400);
  checks.push({
    print_gm: await p.evaluate(() => ({
      module: Boolean(document.querySelector('[data-testid="print-module"]')),
      templates: document.querySelectorAll('[data-template]').length,
      quick: document.querySelectorAll('[data-quick-print]').length,
      preview: Boolean(document.querySelector('[data-testid="print-preview"]')),
      required: document.body.textContent.includes('REQUIRED'),
      docNo: document.body.textContent.includes('DOC-'),
      printEnabled: !document.querySelector('[data-testid="print-now"]')
        ?.disabled,
    })),
  });
});
// 4. Notifications EN mobile (GM).
await scenario('notifications-en-mobile', 390, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(500);
  await clickModule(p, 12);
  checks.push({
    notifications_en_mobile: await p.evaluate(() => ({
      heading: document.body.textContent.includes('Notifications center'),
      rows: document.querySelectorAll('[data-testid="alert-row"]').length,
      bell: Boolean(
        document.querySelector('[data-testid="notifications-bell"]'),
      ),
    })),
  });
});

// Functional: RBAC + read-state + audit filter/detail + print masking.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'supervisor');
  await clickModule(page, 12);
  const supervisorAlerts = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-testid="alert-row"]').length,
    text:
      document.querySelector('[data-testid="notifications-module"]')
        ?.textContent ?? '',
  }));
  await clickModule(page, 13);
  const supervisorAudit = await page.evaluate(() => ({
    restricted: document.body.textContent.includes(
      'متاح لمسؤول النظام والمدير العام فقط',
    ),
    rows: document.querySelectorAll('[data-testid="audit-row"]').length,
  }));
  await clickModule(page, 14);
  const supervisorPrint = await page.evaluate(() => ({
    paySlipDisabled: document.querySelector('[data-template="pay_slip"]')
      ?.disabled,
    carHandoverEnabled: !document.querySelector(
      '[data-template="car_handover"]',
    )?.disabled,
    payrollSummaryDisabled: document.querySelector(
      '[data-quick-print="payroll_summary"]',
    )?.disabled,
  }));
  await page.evaluate(() =>
    document.querySelector('[data-template="car_handover"]')?.click(),
  );
  await wait(500);
  const supervisorPreview = await page.evaluate(() => {
    const text =
      document.querySelector('[data-testid="print-preview"]')?.textContent ??
      '';
    return {
      maskedIqama: text.includes('••••••'),
      hasFullIqama: /2000000\d{3}/.test(text),
    };
  });
  // Accountant: finance alerts only, audit restricted, finance print only.
  await page.select('[data-testid="role-switcher"]', 'accountant');
  await wait(600);
  await clickModule(page, 12);
  const accountantAlerts = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-testid="alert-row"]').length,
  }));
  await clickModule(page, 14);
  const accountantPrint = await page.evaluate(() => ({
    paySlipEnabled: !document.querySelector('[data-template="pay_slip"]')
      ?.disabled,
    carHandoverDisabled: document.querySelector(
      '[data-template="car_handover"]',
    )?.disabled,
  }));
  // GM: mark one read, then all read; unread badge clears.
  await page.select('[data-testid="role-switcher"]', 'general_manager');
  await wait(600);
  await clickModule(page, 12);
  const before = await page.evaluate(
    () =>
      document.querySelector('[data-testid="notifications-unread"]')
        ?.textContent,
  );
  await page.evaluate(() =>
    document.querySelector('[data-action="mark-read"]')?.click(),
  );
  await wait(500);
  const afterOne = await page.evaluate(
    () =>
      document.querySelector('[data-testid="notifications-unread"]')
        ?.textContent,
  );
  await page.evaluate(() =>
    document
      .querySelector(
        '[data-testid="notifications-module"] [data-action="mark-all-read"]',
      )
      ?.click(),
  );
  await wait(500);
  const afterAll = await page.evaluate(() => ({
    badge: Boolean(
      document.querySelector('[data-testid="notifications-unread"]'),
    ),
    stored: JSON.parse(localStorage.getItem('vn-alerts-read-demo-v1') ?? '{}'),
  }));
  // Audit: search filter + detail drawer.
  await clickModule(page, 13);
  await page.evaluate(() => {
    const input = document.querySelector('[data-testid="audit-search"]');
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    ).set;
    setter.call(input, 'demo_role_switch');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await wait(500);
  const auditFiltered = await page.evaluate(
    () => document.querySelectorAll('[data-testid="audit-row"]').length,
  );
  await page.evaluate(() =>
    document.querySelector('[data-testid="audit-row"]')?.click(),
  );
  await wait(500);
  const auditDetail = await page.evaluate(() =>
    Boolean(document.querySelector('[data-testid="audit-detail"]')),
  );
  checks.push({
    flow: {
      supervisorAlerts: {
        rows: supervisorAlerts.rows,
        hasPayrollApproval: supervisorAlerts.text.includes(
          'مسيرة رواتب بانتظار الاعتماد',
        ),
      },
      supervisorAudit,
      supervisorPrint,
      supervisorPreview,
      accountantAlerts,
      accountantPrint,
      readState: {
        before,
        afterOne,
        badgeAfterAll: afterAll.badge,
        gmStored: afterAll.stored.general_manager?.length,
      },
      auditFiltered,
      auditDetail,
    },
    flow_errors: errors,
  });
  await page.close();
}

console.log(JSON.stringify({ results, checks }, null, 1));
await browser.close();

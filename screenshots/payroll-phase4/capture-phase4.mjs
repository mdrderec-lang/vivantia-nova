/**
 * Drivers Portal Phase 4 visual + functional verification.
 * Same VM route as Phase 1: puppeteer-core + sandboxed Chromium, localhost
 * proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/operations-phase3/capture-phase4.mjs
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
    return document.fonts.ready;
  });
  await wait(500);
  await page.click(`[data-role="${role}"]`);
  await wait(200);
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () =>
      location.pathname === '/drivers' && document.querySelector('table, main'),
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
    document.querySelector(`[data-module="${i}"]`)?.click();
  }, idx);
  await wait(800);
};

const openFirstRun = async (page) => {
  await page.evaluate(() =>
    document.querySelector('[data-testid^="open-run-"]')?.click(),
  );
  await wait(800);
};

// 1. Payroll runs list AR desktop (GM).
await scenario('payroll-runs-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 4);
  checks.push({
    runs_list: await p.evaluate(() => ({
      runCards: document.querySelectorAll('[data-testid^="open-run-"]').length,
      hasPaid: document.body.textContent.includes('مدفوعة'),
      hasCalculated: document.body.textContent.includes('محسوبة'),
    })),
  });
});
// 2. Run detail AR desktop (GM, current calculated run).
await scenario('run-detail-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 4);
  await openFirstRun(p);
  checks.push({
    run_detail: await p.evaluate(() => ({
      rows: document.querySelectorAll('tbody tr').length,
      approveDisabled: document.querySelector('[data-action="approve"]')
        ?.disabled,
      submitEnabled: !document.querySelector('[data-action="submit"]')
        ?.disabled,
    })),
  });
});
// 3. Payslip AR desktop.
await scenario('payslip-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 4);
  await openFirstRun(p);
  await p.evaluate(() =>
    document.querySelector('[data-testid="payslip-VN-DRV-001"]')?.click(),
  );
  await wait(700);
  checks.push({
    payslip: await p.evaluate(() => {
      const el = document.querySelector('[data-testid="payslip"]');
      return {
        present: Boolean(el),
        docNo: el?.textContent.includes('PAY-'),
        required: el?.textContent.includes('REQUIRED'),
        demo: el?.textContent.includes('DEMO DATA'),
      };
    }),
  });
});
// 4. Reports AR desktop (GM).
await scenario('reports-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 7);
  checks.push({
    reports: await p.evaluate(() => ({
      exportEnabled: !document.querySelector('[data-testid="export-report"]')
        ?.disabled,
      hasCostTable: document.querySelectorAll('tbody tr').length,
    })),
  });
});
// 5. Payroll run detail EN mobile (GM).
await scenario('payroll-en-mobile', 390, 900, async (p) => {
  await loginAs(p, 'general_manager');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(500);
  await clickModule(p, 4);
  await openFirstRun(p);
});

// Functional: Supervisor masking (amounts hidden, payslip/export/create off).
{
  const page = await newPage(1440, 1000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'supervisor');
  await clickModule(page, 4);
  const listState = await page.evaluate(() => ({
    masked: document.body.textContent.includes('••••••'),
    createDisabled: document.querySelector('[data-testid="create-run"]')
      ?.disabled,
  }));
  await openFirstRun(page);
  const detailState = await page.evaluate(() => ({
    masked: document.body.textContent.includes('••••••'),
    payslipDisabled: document.querySelector(
      '[data-testid="payslip-VN-DRV-001"]',
    )?.disabled,
    exportDisabled: document.querySelector('[data-testid="export-run"]')
      ?.disabled,
    calculateDisabled: document.querySelector('[data-action="calculate"]')
      ?.disabled,
  }));
  checks.push({
    supervisor_masking: { ...listState, ...detailState },
    supervisor_errors: errors,
  });
  await page.close();
}

// Functional: Accountant submits but cannot approve; GM approves + pays; locked.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'accountant');
  await clickModule(page, 4);
  await openFirstRun(page);
  await page.evaluate(() =>
    document.querySelector('[data-action="submit"]')?.click(),
  );
  await wait(700);
  const accountantState = await page.evaluate(() => ({
    pending: document.body.textContent.includes('بانتظار الاعتماد'),
    approveDisabled: document.querySelector('[data-action="approve"]')
      ?.disabled,
    markPaidDisabled: document.querySelector('[data-action="mark_paid"]')
      ?.disabled,
  }));
  // Switch demo role to GM and approve.
  await page.select('[data-testid="role-switcher"]', 'general_manager');
  await wait(700);
  const gmState = await page.evaluate(() => ({
    approveEnabled: !document.querySelector('[data-action="approve"]')
      ?.disabled,
  }));
  await page.evaluate(() =>
    document.querySelector('[data-action="approve"]')?.click(),
  );
  await wait(700);
  const approvedState = await page.evaluate(() => ({
    approved: document.body.textContent.includes('معتمدة'),
    calculateDisabled: document.querySelector('[data-action="calculate"]')
      ?.disabled,
    markPaidEnabled: !document.querySelector('[data-action="mark_paid"]')
      ?.disabled,
  }));
  await page.evaluate(() =>
    document.querySelector('[data-action="mark_paid"]')?.click(),
  );
  await wait(700);
  const paidState = await page.evaluate(() => ({
    paid: document.body.textContent.includes('مدفوعة'),
  }));
  checks.push({
    accountant_cannot_approve: accountantState,
    gm_approve_flow: { ...gmState, ...approvedState, ...paidState },
    flow_errors: errors,
  });
  await page.close();
}

// Functional: driver profile Payroll tab shows run history + payslip action.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'general_manager');
  await page.evaluate(() => document.querySelector('tbody tr')?.click());
  await wait(800);
  await page.evaluate(() => {
    [...document.querySelectorAll('main button')]
      .find((b) => b.textContent.trim() === 'الرواتب')
      ?.click();
  });
  await wait(800);
  checks.push({
    profile_run_history: await page.evaluate(() => ({
      hasHistory: document.body.textContent.includes('سجل مسيرات الرواتب'),
      hasPeriod: document.body.textContent.includes('2026-12'),
      payslipButtons: [...document.querySelectorAll('main button')].filter(
        (b) => b.textContent.includes('قسيمة الراتب') && !b.disabled,
      ).length,
    })),
    profile_errors: errors,
  });
  await page.close();
}

console.log(JSON.stringify({ results, checks }, null, 1));
await browser.close();

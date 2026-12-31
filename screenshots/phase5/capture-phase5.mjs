/**
 * Drivers Portal Phase 5 visual + functional verification.
 * Same VM route as Phase 1: puppeteer-core + sandboxed Chromium, localhost
 * proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase5/capture-phase5.mjs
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

// Nav indices Phase 5: 6 Expenses, 7 Maintenance, 8 Platforms, 10 Reports.
// 1. Expenses AR desktop (Accountant — finance role).
await scenario('expenses-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'accountant');
  await clickModule(p, 6);
  checks.push({
    expenses: await p.evaluate(() => ({
      rows: document.querySelectorAll('[data-testid="expenses-table"] tbody tr').length,
      addEnabled: !document.querySelector('[data-testid="add-expense"]')?.disabled,
      exportEnabled: !document.querySelector('[data-testid="export-expenses"]')?.disabled,
      approveButtons: document.querySelectorAll('[data-action="approve-expense"]').length,
    })),
  });
});
// 2. Maintenance AR desktop (GM).
await scenario('maintenance-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 7);
  checks.push({
    maintenance: await p.evaluate(() => ({
      rows: document.querySelectorAll('[data-testid="maintenance-table"] tbody tr').length,
      hasOverdue: document.body.textContent.includes('متأخرة'),
      hasInProgress: document.body.textContent.includes('قيد التنفيذ'),
      completeButtons: document.querySelectorAll('[data-action="complete-maintenance"]').length,
    })),
  });
});
// 3. Platforms AR desktop (GM): REQUIRED rates, 4 cards.
await scenario('platforms-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 8);
  checks.push({
    platforms: await p.evaluate(() => ({
      cards: document.querySelectorAll('[data-platform]').length,
      required: document.body.textContent.includes('REQUIRED'),
      assignEnabled: !document.querySelector('[data-testid="assign-platform"]')?.disabled,
    })),
  });
});
// 4. Platforms EN mobile (GM).
await scenario('platforms-en-mobile', 390, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(500);
  await clickModule(p, 8);
  checks.push({
    platforms_en: await p.evaluate(() => ({
      cards: document.querySelectorAll('[data-platform]').length,
      hasHungerstation: document.body.textContent.includes('Hungerstation'),
    })),
  });
});

// Functional: Supervisor masking on expenses (amounts hidden, no create/approve/export).
{
  const page = await newPage(1440, 1000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'supervisor');
  await clickModule(page, 6);
  checks.push({
    supervisor_expenses: await page.evaluate(() => ({
      masked: document.body.textContent.includes('••••••'),
      addDisabled: document.querySelector('[data-testid="add-expense"]')?.disabled,
      exportDisabled: document.querySelector('[data-testid="export-expenses"]')?.disabled,
      approveDisabled: [...document.querySelectorAll('[data-action="approve-expense"]')].every((b) => b.disabled),
    })),
    supervisor_errors: errors,
  });
  await page.close();
}

// Functional: Accountant approves pending fuel expense; maintenance complete
// auto-logs pending expense; platform settings save (GM) shows estimate.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'accountant');
  await clickModule(page, 6);
  const pendingBefore = await page.evaluate(
    () => document.querySelectorAll('[data-action="approve-expense"]').length,
  );
  await page.evaluate(() =>
    document.querySelector('[data-action="approve-expense"]')?.click(),
  );
  await wait(700);
  const pendingAfter = await page.evaluate(
    () => document.querySelectorAll('[data-action="approve-expense"]').length,
  );
  // Maintenance as Accountant: read-only (complete disabled).
  await clickModule(page, 7);
  const accountantMaint = await page.evaluate(() => ({
    addDisabled: document.querySelector('[data-testid="add-maintenance"]')?.disabled,
    completeDisabled: [...document.querySelectorAll('[data-action="complete-maintenance"]')].every((b) => b.disabled),
  }));
  // Switch to GM, complete first open job → pending expense appears.
  await page.select('[data-testid="role-switcher"]', 'general_manager');
  await wait(600);
  await page.evaluate(() =>
    document.querySelector('[data-action="complete-maintenance"]')?.click(),
  );
  await wait(600);
  await page.evaluate(() => {
    [...document.querySelectorAll('[role="dialog"] button')]
      .find((b) => b.textContent.includes('إكمال'))
      ?.click();
  });
  await wait(700);
  await clickModule(page, 6);
  const pendingAfterComplete = await page.evaluate(
    () => document.querySelectorAll('[data-action="approve-expense"]').length,
  );
  // Reports include Phase 5 sections.
  await clickModule(page, 10);
  const reports = await page.evaluate(() => ({
    expensesByCategory: document.body.textContent.includes('المصروفات حسب الفئة'),
    maintenanceByVehicle: document.body.textContent.includes('تكلفة الصيانة المكتملة حسب المركبة'),
    platformSummary: document.body.textContent.includes('ملخص المنصات'),
    exportEnabled: !document.querySelector('[data-testid="export-report"]')?.disabled,
  }));
  checks.push({
    flow: { pendingBefore, pendingAfter, accountantMaint, pendingAfterComplete, reports },
    flow_errors: errors,
  });
  await page.close();
}

console.log(JSON.stringify({ results, checks }, null, 1));
await browser.close();

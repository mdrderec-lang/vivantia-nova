/**
 * Drivers Portal Phase 2 visual + functional verification.
 * Same VM route as Phase 1: puppeteer-core + sandboxed Chromium, localhost
 * proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/drivers-phase2/capture-phase2.mjs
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
  await page.evaluate(() => document.fonts.ready);
  await wait(500);
  await page.click(`[data-role="${role}"]`);
  await wait(200);
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () => location.pathname === '/drivers' && document.querySelector('table, main'),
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

const clickText = async (page, text) => {
  const ok = await page.evaluate((t) => {
    const els = [...document.querySelectorAll('button, tr, td')];
    const el = els.find((e) => e.textContent?.includes(t));
    if (el) {
      el.click();
      return true;
    }
    return false;
  }, text);
  if (!ok) throw new Error(`clickText not found: ${text}`);
  await wait(700);
};

const clickTab = async (page, tab) => {
  await page.evaluate((t) => {
    document.querySelector(`[data-tab="${t}"]`)?.click();
  }, tab);
  await wait(700);
  await page.evaluate(() => {
    document
      .querySelector('[role="tablist"]')
      ?.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -80);
  });
  await wait(400);
};

// 1–2. Login (AR default), desktop + mobile. Also verifies /drivers gate.
await scenario('login-ar-desktop', 1440, 1000, async (p) => {
  await p.goto(`${base}/drivers`, { waitUntil: 'networkidle2', timeout: 60000 });
  await p.waitForFunction(() => location.pathname === '/drivers/login', {
    timeout: 30000,
  });
  checks.push({ gate_redirects_to_login: true });
  await p.evaluate(() => document.fonts.ready);
  await wait(600);
});
await scenario('login-ar-mobile', 390, 900, async (p) => {
  await p.goto(`${base}/drivers/login`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await wait(600);
});

// 3. Supervisor list: salary masked, create/export disabled.
await scenario('supervisor-ar-list-masked', 1440, 1000, async (p) => {
  await loginAs(p, 'supervisor');
  const state = await p.evaluate(() => ({
    masked: document.body.textContent.includes('••••••'),
    buttons: [...document.querySelectorAll('button')].map((b) => ({
      text: b.textContent.trim().slice(0, 30),
      disabled: b.disabled,
    })),
  }));
  checks.push({
    supervisor_salary_masked: state.masked,
    supervisor_create_disabled: state.buttons.some(
      (b) => b.text.includes('إضافة سائق') && b.disabled,
    ),
    supervisor_export_disabled: state.buttons.some(
      (b) => b.text.includes('CSV') && b.disabled,
    ),
  });
});

// 4. Analytics & Risk tab (GM, high-risk demo driver).
await scenario('desktop-ar-analytics', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickText(p, 'VN-DRV-006');
  await clickTab(p, 'analytics');
});

// 5. Templates & Print Center (GM).
await scenario('desktop-ar-templates', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickText(p, 'VN-DRV-001');
  await clickTab(p, 'templates');
  const state = await p.evaluate(() => ({
    templateButtons: document.querySelectorAll('main button').length,
    hasDocNumber: document.body.textContent.includes('DOC-2026-'),
    hasCrPlaceholder: document.body.textContent.includes('REQUIRED') ||
      document.body.textContent.includes('مطلوب من الإدارة'),
  }));
  checks.push({ templates: state });
});

// 6. EN profile (GM).
await scenario('desktop-en-profile', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickText(p, 'EN');
  await clickText(p, 'VN-DRV-001');
});

// Functional checks (no screenshot): accountant deduction approval recalc,
// notes/tasks, role switch masking.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'accountant');
  await clickText(page, 'VN-DRV-002');
  await clickTab(page, 'payroll');
  const before = await page.evaluate(() => document.body.textContent);
  await page.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('اعتماد') && !b.disabled)
      ?.click();
  });
  await wait(700);
  const after = await page.evaluate(() => document.body.textContent);
  checks.push({
    accountant_deduction_approve_changes_net: before !== after,
    pending_gone_after_approve: !after.includes('بانتظار الاعتماد'),
  });
  // Accountant is read-only in Notes & Tasks; switch to GM for write check.
  await page.close();
  const page2 = await newPage(1440, 1100);
  page2.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page2, 'general_manager');
  await clickText(page2, 'VN-DRV-002');
  await clickTab(page2, 'notes');
  await page2.type('textarea', 'Phase 2 check note');
  await page2.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('إضافة ملاحظة'))
      ?.click();
  });
  await wait(500);
  const notesOk = await page2.evaluate(() =>
    document.body.textContent.includes('Phase 2 check note'),
  );
  checks.push({ note_added: notesOk, functional_errors: errors });
  await page2.close();
}

console.log(JSON.stringify({ results, checks }, null, 1));
await browser.close();

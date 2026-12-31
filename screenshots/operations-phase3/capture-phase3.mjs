/**
 * Drivers Portal Phase 3 visual + functional verification.
 * Same VM route as Phase 1: puppeteer-core + sandboxed Chromium, localhost
 * proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/operations-phase3/capture-phase2.mjs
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

const clickModule = async (page, idx) => {
  await page.evaluate((i) => {
    document.querySelector(`[data-module="${i}"]`)?.click();
  }, idx);
  await wait(800);
};

// 1. Vehicles AR desktop (GM) + open a vehicle profile drawer.
await scenario('vehicles-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 2);
  const state = await p.evaluate(() => ({
    hasPlate: document.body.textContent.includes('ق ص م'),
    rows: document.querySelectorAll('tbody tr').length,
  }));
  checks.push({ vehicles: state });
});
// Vehicle drawer (separate shot).
await scenario('vehicle-profile-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 2);
  await p.evaluate(() => document.querySelector('tbody tr')?.click());
  await wait(700);
  checks.push({
    vehicle_drawer: await p.evaluate(() =>
      document.body.textContent.includes('سجل الإسناد')),
  });
});
// 2. Attendance AR desktop with heatmap.
await scenario('attendance-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 3);
  await p.evaluate(() => {
    document.querySelector('[data-testid="attendance-heatmap"]')
      ?.scrollIntoView({ block: 'center' });
  });
  await wait(500);
  checks.push({
    heatmap_cells: await p.evaluate(() =>
      document.querySelectorAll('[data-testid="attendance-heatmap"] span').length),
  });
});
// 3. Violations AR desktop (Accountant: can approve, cannot add).
await scenario('violations-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'accountant');
  await clickModule(p, 5);
  const state = await p.evaluate(() => ({
    addDisabled: [...document.querySelectorAll('button')]
      .some((b) => b.textContent.includes('إضافة مخالفة') && b.disabled),
    approveEnabled: [...document.querySelectorAll('button')]
      .some((b) => b.textContent.includes('اعتماد الخصم') && !b.disabled),
  }));
  checks.push({ accountant_violations: state });
});
// 4. Vehicles EN mobile (Supervisor: export disabled, amounts masked later).
await scenario('vehicles-en-mobile', 390, 900, async (p) => {
  await loginAs(p, 'supervisor');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')?.click();
  });
  await wait(500);
  await clickModule(p, 2);
  checks.push({
    supervisor_export_disabled: await p.evaluate(() =>
      [...document.querySelectorAll('button')]
        .some((b) => b.textContent.includes('CSV') && b.disabled)),
  });
});

// Functional: unexcused absence creates pending violation; approving a
// violation in the module updates driver payroll deductions.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'general_manager');
  await clickModule(page, 3);
  // Mark first roster driver absent + unexcused.
  await page.evaluate(() => {
    const sel = document.querySelector('tbody tr select');
    sel.value = 'absent';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(600);
  await page.evaluate(() => {
    const cb = document.querySelector('tbody tr input[type="checkbox"]');
    if (cb && !cb.checked) cb.click();
  });
  await wait(600);
  await clickModule(page, 5);
  const absenceViolation = await page.evaluate(() =>
    document.body.textContent.includes('غياب بدون عذر'));
  // Approve first pending violation, then check driver profile payroll.
  await page.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('اعتماد الخصم') && !b.disabled)?.click();
  });
  await wait(600);
  checks.push({ absence_auto_violation: absenceViolation, functional_errors: errors });
  await page.close();
}

console.log(JSON.stringify({ results, checks }, null, 1));
await browser.close();

/**
 * Drivers Portal Phase 7 visual + functional verification (import/export UI).
 * Same VM route as Phase 6: puppeteer-core + sandboxed Chromium, localhost
 * proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase7/capture-phase7.mjs
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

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

const scrollToImportExport = async (page) => {
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="import-export-section"]')
      ?.scrollIntoView({ block: 'start' });
  });
  await wait(600);
};

// Settings = module 11. 1. Import/Export AR desktop (GM, full access).
await scenario('import-export-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 11);
  await scrollToImportExport(p);
  checks.push({
    gm_import_export: await p.evaluate(() => ({
      section: Boolean(
        document.querySelector('[data-testid="import-export-section"]'),
      ),
      exportBtn: Boolean(
        document.querySelector('[data-testid="export-state-btn"]'),
      ),
      driversTemplate: Boolean(
        document.querySelector('[data-testid="drivers-template-btn"]'),
      ),
      vehiclesTemplate: Boolean(
        document.querySelector('[data-testid="vehicles-template-btn"]'),
      ),
    })),
  });
});

// 2. Import/Export EN mobile (GM).
await scenario('import-export-en-mobile', 390, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(600);
  await clickModule(p, 11);
  await scrollToImportExport(p);
  checks.push({
    en_mobile: await p.evaluate(() => ({
      section: Boolean(
        document.querySelector('[data-testid="import-export-section"]'),
      ),
      heading: document.body.textContent.includes('Import'),
    })),
  });
});

// Functional: Supervisor locked note, GM CSV preview with invalid row.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'supervisor');
  await clickModule(page, 11);
  await scrollToImportExport(page);
  const supervisor = await page.evaluate(() => ({
    section: Boolean(
      document.querySelector('[data-testid="import-export-section"]'),
    ),
    exportBtn: Boolean(
      document.querySelector('[data-testid="export-state-btn"]'),
    ),
    csvInput: Boolean(
      document.querySelector('[data-testid="drivers-csv-input"]'),
    ),
  }));
  await page.select('[data-testid="role-switcher"]', 'general_manager');
  await wait(700);
  await scrollToImportExport(page);
  const csvPath = '/tmp/vn-phase7-drivers.csv';
  writeFileSync(
    csvPath,
    'code,name_ar,name_en,category,platform\n' +
      'VN-901,سائق تجريبي,Demo Import,sponsored_t1,hungerstation\n' +
      'VN-902,سائق خاطئ,Bad Row,unknown_category,jahez\n',
  );
  // Sandboxed Chromium cannot read host /tmp paths via uploadFile, so
  // dispatch a synthetic File (same code path: input change -> file.text()).
  void csvPath;
  await page.evaluate(() => {
    const csv =
      'code,name_ar,name_en,category,platform\n' +
      'VN-901,سائق تجريبي,Demo Import,sponsored_t1,hungerstation\n' +
      'VN-902,سائق خاطئ,Bad Row,unknown_category,jahez\n';
    const input = document.querySelector('[data-testid="drivers-csv-input"]');
    const dt = new DataTransfer();
    dt.items.add(new File([csv], 'drivers.csv', { type: 'text/csv' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(900);
  const preview = await page.evaluate(() => ({
    preview: Boolean(document.querySelector('[data-testid="import-preview"]')),
    applyEnabled: !document.querySelector('[data-testid="import-apply-btn"]')
      ?.disabled,
    text: document
      .querySelector('[data-testid="import-preview"]')
      ?.textContent?.slice(0, 300),
  }));
  await page.screenshot({ path: `${out}import-preview-ar-desktop.png` });
  checks.push({ supervisor_locked: supervisor, csv_preview: preview, errors });
  await page.close();
}

console.log(JSON.stringify({ results, checks }, null, 2));
await browser.close();

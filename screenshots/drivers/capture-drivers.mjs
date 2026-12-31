/**
 * Drivers Portal Phase 1 visual verification.
 * Same VM route as screenshots/capture.mjs: puppeteer-core + sandboxed
 * Chromium, localhost requests proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/drivers/capture-drivers.mjs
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function scenario(name, width, height, actions) {
  const page = await newPage(width, height);
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}/drivers`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await page.evaluate(() => document.fonts.ready);
  await wait(700);
  if (actions) await actions(page);
  await wait(500);
  const info = await page.evaluate(() => ({
    dir: document.querySelector('.vn-portal')?.getAttribute('dir'),
    lang: document.querySelector('.vn-portal')?.getAttribute('lang'),
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    h1: document.querySelector('h1')?.textContent?.trim(),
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
  await wait(600);
};

// AR is the default.
await scenario('desktop-ar-list', 1440, 1000);
await scenario('desktop-ar-profile', 1440, 1100, async (p) => {
  await clickText(p, 'VN-DRV-002');
});
await scenario('desktop-ar-payroll', 1440, 1100, async (p) => {
  await clickText(p, 'VN-DRV-004');
  await p.evaluate(() => {
    [...document.querySelectorAll('[role="tab"]')]
      .find((e) => e.textContent?.includes('الرواتب'))
      ?.click();
  });
  await wait(600);
});
await scenario('desktop-en-list', 1440, 1000, async (p) => {
  await clickText(p, 'EN');
});
await scenario('desktop-en-profile', 1440, 1100, async (p) => {
  await clickText(p, 'EN');
  await clickText(p, 'VN-DRV-001');
});
await scenario('mobile-ar-list', 390, 900);
await scenario('mobile-en-profile', 390, 1000, async (p) => {
  await clickText(p, 'EN');
  await clickText(p, 'Ahmed Alshammari');
});
await scenario('desktop-ar-wizard', 1440, 1000, async (p) => {
  await clickText(p, 'إضافة سائق');
});

console.log(JSON.stringify(results, null, 1));
await browser.close();

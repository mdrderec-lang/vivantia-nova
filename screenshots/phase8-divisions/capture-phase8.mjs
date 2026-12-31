/**
 * Phase 8 public pages visual + functional verification.
 * Same VM route as earlier phases: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase8-divisions/capture-phase8.mjs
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

async function shot(name, width, height, path) {
  const page = await newPage(width, height);
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}${path}`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 800));
  const info = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    h1: document.querySelector('h1')?.textContent?.trim(),
    title: document.title,
  }));
  await page.screenshot({ path: `${out}${name}.png` });
  results.push({
    name,
    path,
    ...info,
    overflow: info.scrollW > info.innerW,
    errors,
  });
  await page.close();
}

await shot('logistics-en-desktop', 1440, 900, '/divisions/logistics');
await shot('medical-ar-desktop', 1440, 900, '/ar/divisions/medical');
await shot('about-ar-desktop', 1440, 900, '/ar/about');
await shot('contact-en-mobile', 390, 844, '/contact');
await shot('construction-en-desktop', 1440, 900, '/divisions/construction');
await shot('contracts-ar-mobile', 390, 844, '/ar/divisions/contracts');

// Overflow sweep on new pages
for (const w of [360, 390, 768, 1440]) {
  for (const path of [
    '/divisions/logistics',
    '/ar/divisions/medical',
    '/about',
    '/ar/about',
    '/contact',
    '/ar/contact',
  ]) {
    const page = await newPage(w, 800);
    await page.goto(`${base}${path}`, {
      waitUntil: 'networkidle2',
      timeout: 60000,
    });
    await new Promise((r) => setTimeout(r, 300));
    const o = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      i: window.innerWidth,
    }));
    results.push({ sweep: `${w} ${path}`, overflow: o.s > o.i });
    await page.close();
  }
}

// Language switcher keeps the same page: /divisions/medical -> /ar/divisions/medical
{
  const page = await newPage(1280, 800);
  await page.goto(`${base}/divisions/medical`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await page.click('button[aria-label*="Switch language to Arabic"]');
  await page.waitForFunction(
    () => location.pathname === '/ar/divisions/medical',
    { timeout: 15000 },
  );
  await new Promise((r) => setTimeout(r, 500));
  const after = await page.evaluate(() => ({
    url: location.pathname,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    h1: document.querySelector('h1')?.textContent?.trim(),
  }));
  results.push({ switcherTest: after });
  await page.close();
}

// Contact form: empty submit shows errors; valid submit shows honest
// not-connected notice and sends nothing (no navigation).
{
  const page = await newPage(1280, 900);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${base}/contact`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await page.click('button[type="submit"]');
  await new Promise((r) => setTimeout(r, 400));
  const invalid = await page.evaluate(() => ({
    alerts: [...document.querySelectorAll('[role="alert"]')].map((el) =>
      el.textContent.trim(),
    ),
    url: location.pathname,
  }));
  await page.type('#vn-contact-name', 'Test User');
  await page.type('#vn-contact-email', 'test@example.com');
  await page.type('#vn-contact-message', 'Partnership enquiry for testing.');
  await page.click('button[type="submit"]');
  await new Promise((r) => setTimeout(r, 400));
  const valid = await page.evaluate(() => ({
    notice: document.querySelector('[role="status"]')?.textContent?.trim(),
    url: location.pathname,
  }));
  await page.screenshot({ path: `${out}contact-notice-en-desktop.png` });
  results.push({ contactForm: { invalid, valid, errors } });
  await page.close();
}

console.log(JSON.stringify(results, null, 1));
await browser.close();

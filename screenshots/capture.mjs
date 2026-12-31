/**
 * Vivantia Nova visual verification (phase 2).
 *
 * Route that works in the Muse VM: puppeteer-core driving the sandboxed
 * image Chromium (/opt/hatch/bin/hatch-chromium-sandbox, pipe: true).
 * That Chromium runs in an isolated network namespace and cannot reach
 * host localhost directly, so requests to 127.0.0.1:3100 are fulfilled by
 * fetching them from this Node process (request interception proxy).
 * Playwright browser downloads are blocked in the VM (403 policy).
 *
 * Usage:
 *   pnpm --filter web build:test
 *   PORT=3100 pnpm --filter web start:test   (separate terminal)
 *   npm i puppeteer-core                     (any scratch dir)
 *   PUPPETEER_CORE_PATH=/path/to/node_modules/puppeteer-core \
 *     node screenshots/capture.mjs
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const puppeteerPath = process.env.PUPPETEER_CORE_PATH || 'puppeteer-core';
const puppeteerModule = require(puppeteerPath);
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
  // Note: emulating prefers-reduced-motion makes captureBeyondViewport
  // render a white tail below the footer in this Chromium build, so it is
  // intentionally not emulated; entrance animations settle during the wait.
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

async function shot(name, width, height, path, full = false) {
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
  }));
  if (full) {
    // Clip capture beyond the viewport: puppeteer fullPage resizing
    // produced a white tail below the footer in this VM.
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    await page.screenshot({
      path: `${out}${name}.png`,
      clip: { x: 0, y: 0, width, height },
      captureBeyondViewport: true,
    });
  } else {
    await page.screenshot({ path: `${out}${name}.png` });
  }
  results.push({
    name,
    path,
    ...info,
    overflow: info.scrollW > info.innerW,
    errors,
  });
  await page.close();
}

await shot('desktop-en', 1440, 900, '/');
await shot('desktop-ar', 1440, 900, '/ar');
await shot('mobile-en', 390, 844, '/');
await shot('mobile-ar', 390, 844, '/ar');
await shot('desktop-en-full', 1440, 900, '/', true);
await shot('desktop-ar-full', 1440, 900, '/ar', true);
await shot('mobile-en-full', 390, 844, '/', true);
await shot('mobile-ar-full', 390, 844, '/ar', true);
await shot('faq-en', 1280, 800, '/faq');
await shot('legal-en', 1280, 800, '/privacy-policy');

for (const w of [360, 390, 768, 1024, 1280, 1440, 1920]) {
  for (const [lang, path] of [
    ['en', '/'],
    ['ar', '/ar'],
  ]) {
    const page = await newPage(w, 800);
    await page.goto(`${base}${path}`, {
      waitUntil: 'networkidle2',
      timeout: 60000,
    });
    await new Promise((r) => setTimeout(r, 400));
    const o = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      i: window.innerWidth,
      dir: document.documentElement.dir,
    }));
    results.push({ sweep: `${w}-${lang}`, ...o, overflow: o.s > o.i });
    await page.close();
  }
}

{
  const page = await newPage(1280, 800);
  await page.goto(`${base}/`, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.click('button[aria-label*="Switch language to Arabic"]');
  await page.waitForFunction(() => location.pathname === '/ar', {
    timeout: 15000,
  });
  await new Promise((r) => setTimeout(r, 600));
  const after = await page.evaluate(() => ({
    url: location.pathname,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    h1: document.querySelector('h1')?.textContent?.trim(),
  }));
  results.push({ switcherTest: after });

  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.click('button[aria-controls="vn-mobile-menu"]');
  await new Promise((r) => setTimeout(r, 400));
  const menu = await page.evaluate(() => ({
    expanded: document
      .querySelector('button[aria-controls="vn-mobile-menu"]')
      ?.getAttribute('aria-expanded'),
    visible: Boolean(document.querySelector('#vn-mobile-menu')),
  }));
  await page.screenshot({ path: `${out}mobile-menu-en.png` });
  results.push({ mobileMenu: menu });
  await page.close();
}

console.log(JSON.stringify(results, null, 1));
await browser.close();

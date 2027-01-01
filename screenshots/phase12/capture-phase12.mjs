/**
 * Drivers Portal Phase 12 visual + functional verification.
 * Same VM route as Phases 6-11: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase12/capture-phase12.mjs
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

async function loginAs(page, role, { clear = true } = {}) {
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
  await page.click(`[data-role="${role}"]`);
  await wait(300);
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () => location.pathname === '/drivers' && document.querySelector('main'),
    { timeout: 30000 },
  );
  await wait(900);
}

async function openAnalytics(page) {
  await page.evaluate(() => {
    document.querySelector('[data-module="15"]')?.click();
  });
  await wait(800);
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
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    path: location.pathname,
  }));
  await page.screenshot({ path: `${out}${name}.png` });
  results.push({ name, ...info, overflow: info.scrollW > info.innerW, errors });
  await page.close();
}

const clickText = async (page, text) => {
  await page.evaluate((t) => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === t)
      ?.click();
  }, text);
  await wait(700);
};

// 1. Analytics AR desktop as GM: ops + finance charts, demo label.
await scenario('analytics-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await openAnalytics(p);
  const info = await p.evaluate(() => ({
    title: document.body.innerText.includes('التحليلات والتوقعات'),
    demo: document.body.innerText.includes('بيانات تجريبية'),
    orders: document.body.innerText.includes('اتجاه الطلبات حسب المنصة'),
    payroll: document.body.innerText.includes('تكلفة الرواتب حسب الفئة'),
    costs: document.body.innerText.includes('اتجاه المصروفات والصيانة'),
    svgs: document.querySelectorAll('main svg').length,
  }));
  check('GM analytics AR: title + demo label', info.title && info.demo);
  check(
    'GM sees ops + finance charts',
    info.orders && info.payroll && info.costs,
    JSON.stringify(info),
  );
  check('inline SVG charts rendered', info.svgs >= 2, String(info.svgs));

  // Supervisor: operational only, finance amounts absent.
  await loginAs(p, 'supervisor');
  await openAnalytics(p);
  const sup = await p.evaluate(() => ({
    orders: document.body.innerText.includes('اتجاه الطلبات حسب المنصة'),
    payroll: document.body.innerText.includes('تكلفة الرواتب حسب الفئة'),
    hidden: document.body.innerText.includes('المبالغ المالية مخفية'),
  }));
  check(
    'Supervisor operational only, finance hidden',
    sup.orders && !sup.payroll && sup.hidden,
    JSON.stringify(sup),
  );

  // Accountant: finance only, operational detail absent.
  await loginAs(p, 'accountant');
  await openAnalytics(p);
  const acc = await p.evaluate(() => ({
    orders: document.body.innerText.includes('اتجاه الطلبات حسب المنصة'),
    payroll: document.body.innerText.includes('تكلفة الرواتب حسب الفئة'),
  }));
  check(
    'Accountant finance only',
    !acc.orders && acc.payroll,
    JSON.stringify(acc),
  );

  // Back to GM for the screenshot.
  await loginAs(p, 'general_manager');
  await openAnalytics(p);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 2. Forecast AR desktop: linear projection label, what-if slider works.
await scenario('forecast-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await openAnalytics(p);
  await clickText(p, 'توقع نهاية الشهر');
  const before = await p.evaluate(() => ({
    label: document.body.innerText.includes('إسقاط خطي بسيط'),
    slider: Boolean(document.querySelector('#vn-what-if')),
    rows: document.querySelectorAll('main tbody tr').length,
    text: document.querySelector('main')?.innerText.slice(0, 4000),
  }));
  check('forecast linear-projection label', before.label);
  check('what-if slider + driver rows', before.slider && before.rows >= 5,
    String(before.rows));

  await p.evaluate(() => {
    const el = document.querySelector('#vn-what-if');
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    ).set;
    setter.call(el, '20');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(700);
  const after = await p.evaluate(() => ({
    text: document.querySelector('main')?.innerText.slice(0, 4000),
    value: document.querySelector('#vn-what-if')?.value,
  }));
  check('what-if +20% updates scenario', after.value === '20' &&
    after.text !== before.text);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 3. Analytics EN mobile.
await scenario('analytics-en-mobile', 390, 844, async (p) => {
  await loginAs(p, 'admin');
  await openAnalytics(p);
  await clickText(p, 'EN');
  const en = await p.evaluate(() => ({
    dir: document.querySelector('.vn-portal')?.getAttribute('dir'),
    text: document.body.innerText.includes('Analytics & Forecasting'),
    demo: document.body.innerText.includes('DEMO DATA'),
  }));
  check('EN LTR analytics mobile', en.dir === 'ltr' && en.text && en.demo,
    JSON.stringify(en));
  await p.evaluate(() => window.scrollTo(0, 0));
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

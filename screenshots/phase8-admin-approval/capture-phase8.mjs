/**
 * Drivers Portal Phase 8: GM+Admin payroll approval verification.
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

const openCurrentRun = async (page) => {
  // Current-period run is the calculated one; open runs until submit enabled.
  const periods = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="open-run-"]')].map((e) =>
      e.getAttribute('data-testid').replace('open-run-', ''),
    ),
  );
  for (const period of periods) {
    await page.evaluate((per) => {
      document.querySelector(`[data-testid="open-run-${per}"]`)?.click();
    }, period);
    await wait(700);
    const canSubmit = await page.evaluate(
      () => !document.querySelector('[data-action="submit"]')?.disabled,
    );
    if (canSubmit) return period;
    await page.evaluate(() => {
      [...document.querySelectorAll('button')]
        .find((b) => b.textContent.includes('عودة'))
        ?.click();
    });
    await wait(500);
  }
  return null;
};

// 1. Accountant: approve stays blocked with explanation (AR desktop).
await scenario(
  'accountant-approve-blocked-ar-desktop',
  1440,
  1000,
  async (p) => {
    await loginAs(p, 'accountant');
    await clickModule(p, 4);
    const period = await openCurrentRun(p);
    checks.push({
      accountant: await p.evaluate(
        (per) => ({
          period: per,
          approveDisabled: document.querySelector('[data-action="approve"]')
            ?.disabled,
          submitEnabled: !document.querySelector('[data-action="submit"]')
            ?.disabled,
          hint: document.body.textContent.includes(
            'المحاسب يحسب ويرسل، ولا يعتمد',
          ),
        }),
        period,
      ),
    });
  },
);

// 2. Admin: submit then approve the run (AR desktop), screenshot approved state.
await scenario('admin-approve-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'admin');
  await clickModule(p, 4);
  const period = await openCurrentRun(p);
  await p.evaluate(() =>
    document.querySelector('[data-action="submit"]')?.click(),
  );
  await wait(700);
  const beforeApprove = await p.evaluate(() => ({
    approveEnabled: !document.querySelector('[data-action="approve"]')
      ?.disabled,
    approveLabel: document
      .querySelector('[data-action="approve"]')
      ?.textContent.trim(),
    pending: document.body.textContent.includes('بانتظار الاعتماد'),
  }));
  await p.evaluate(() =>
    document.querySelector('[data-action="approve"]')?.click(),
  );
  await wait(900);
  checks.push({
    admin: await p.evaluate(
      (args) => ({
        period: args.period,
        ...args.beforeApprove,
        approvedBadge: document.body.textContent.includes('معتمدة'),
        lockedNote: document.body.textContent.includes('مسيرة مقفلة'),
        approveDisabledAfter: document.querySelector('[data-action="approve"]')
          ?.disabled,
        markPaidEnabled: !document.querySelector('[data-action="mark_paid"]')
          ?.disabled,
      }),
      { period, beforeApprove },
    ),
  });
});

console.log(JSON.stringify({ results, checks }, null, 2));
await browser.close();

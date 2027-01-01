/**
 * Drivers Portal Phase 11 visual + functional verification.
 * Same VM route as Phases 6-10: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase11/capture-phase11.mjs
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

async function openSettings(page) {
  await page.evaluate(() => {
    document.querySelector('[data-module="11"]')?.click();
  });
  await page.waitForFunction(
    () => document.querySelector('[data-testid="go-live-wizard"]'),
    { timeout: 30000 },
  );
  await wait(700);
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

const setInput = async (page, testId, value) => {
  await page.evaluate(
    (id) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      el.scrollIntoView({ block: 'center' });
      el.focus();
    },
    testId,
    value,
  );
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.type(value);
  await wait(250);
};

// 1. Wizard AR desktop: readiness, blockers, validation, save, no secrets.
await scenario('go-live-wizard-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'admin');
  await openSettings(p);
  const initial = await p.evaluate(() => ({
    percent: document.querySelector('[data-testid="readiness-percent"]')
      ?.textContent,
    blockers: document.querySelectorAll('[data-testid="readiness-blockers"] li')
      .length,
    groups: document.querySelectorAll('[data-testid^="go-live-group-"]').length,
    required: document.body.innerText.includes('REQUIRED'),
  }));
  check(
    'wizard + readiness % rendered',
    /^\d+%$/.test(initial.percent || ''),
    initial.percent,
  );
  check('blockers listed', initial.blockers > 10, String(initial.blockers));
  check('7 checklist groups', initial.groups === 7, String(initial.groups));

  // Invalid site URL blocks save with a format error.
  await setInput(p, 'gl-site-url', 'http://localhost:3000');
  await p.evaluate(() =>
    document.querySelector('[data-testid="go-live-save"]')?.click(),
  );
  await wait(500);
  check(
    'invalid site URL rejected',
    await p.evaluate(() =>
      Boolean(document.querySelector('[data-testid="go-live-errors"]')),
    ),
  );

  // Valid values save; presence checkboxes only; contact channel shared.
  await setInput(p, 'gl-site-url', 'https://example.com');
  await setInput(p, 'gl-company-email', 'ops@example.com');
  await p.evaluate(() => {
    document.querySelector('[data-testid="gl-anon-present"]')?.click();
    document.querySelector('[data-testid="go-live-save"]')?.click();
  });
  await wait(700);
  const saved = await p.evaluate(() => {
    const raw = localStorage.getItem('vn-go-live-demo-v1') || '';
    return {
      notice: Boolean(document.querySelector('[data-testid="go-live-saved"]')),
      stored: raw,
      channel: localStorage.getItem('vn-contact-channel-demo-v1'),
      audit: (sessionStorage.getItem('vn-drivers-demo-audit') || '').includes(
        'go_live_wizard_updated',
      ),
      percent: document.querySelector('[data-testid="readiness-percent"]')
        ?.textContent,
    };
  });
  check('wizard save notice', saved.notice);
  check(
    'stored state has presence only, no secret fields',
    saved.stored.includes('"supabaseAnonKeyPresent":true') &&
      !/anonKey"|serviceRoleKey"|password|token/.test(saved.stored),
    saved.stored.slice(0, 200),
  );
  check(
    'contact channel key written (email only)',
    saved.channel === JSON.stringify({ email: 'ops@example.com' }),
    saved.channel,
  );
  check('save audit-logged', saved.audit);
  check(
    'readiness % increased after save',
    saved.percent !== initial.percent,
    `${initial.percent} -> ${saved.percent}`,
  );

  // Contact page (same storage) shows configured channel, never fake-sends.
  await p.goto(`${base}/contact`, { waitUntil: 'networkidle2' });
  await wait(800);
  const contact = await p.evaluate(() => ({
    email: document.querySelector('[data-testid="contact-channel-email"]')
      ?.textContent,
  }));
  check(
    'contact page shows configured channel',
    contact.email?.includes('ops@example.com'),
    contact.email,
  );
  await p.type('#vn-contact-name', 'Test');
  await p.type('#vn-contact-email', 'visitor@example.com');
  await p.type('#vn-contact-message', 'Hello, this is a test enquiry.');
  await p.evaluate(() => {
    document
      .querySelector('#vn-contact-message')
      ?.closest('form')
      ?.querySelector('button[type="submit"]')
      ?.click();
  });
  await wait(600);
  const notice = await p.evaluate(
    () =>
      document.querySelector('[data-testid="contact-channel-notice"]')
        ?.textContent,
  );
  check(
    'contact submit labels channel, still not sent',
    notice?.includes('ops@example.com') && notice?.includes('not been sent'),
    notice,
  );

  // Back to wizard top for the screenshot.
  await p.goto(`${base}/drivers`, { waitUntil: 'networkidle2' });
  await wait(900);
  await openSettings(p);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 2. Readiness AR desktop: blockers + unlocks section.
await scenario('readiness-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await openSettings(p);
  await p.evaluate(() =>
    document
      .querySelector('[data-testid="readiness-blockers"]')
      ?.scrollIntoView(),
  );
  await wait(500);
  const info = await p.evaluate(() => ({
    unlocks: document.body.innerText.includes('ما الذي يفتح عند 100'),
    exportBtn: Boolean(
      document.querySelector('[data-testid="go-live-export-csv"]'),
    ),
    printBtn: Boolean(document.querySelector('[data-testid="go-live-print"]')),
  }));
  check(
    'unlocks + export/print present',
    info.unlocks && info.exportBtn && info.printBtn,
  );
});

// 3. EN mobile wizard + Supervisor read-only.
await scenario('go-live-wizard-en-mobile', 390, 844, async (p) => {
  await loginAs(p, 'admin');
  await openSettings(p);
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(700);
  const en = await p.evaluate(() => ({
    dir: document.querySelector('.vn-portal')?.getAttribute('dir'),
    text: document.body.innerText.includes('Go-live setup wizard'),
  }));
  check('EN LTR wizard', en.dir === 'ltr' && en.text);
  await p.evaluate(() => window.scrollTo(0, 0));

  // Supervisor: read-only (inputs + save disabled).
  await loginAs(p, 'supervisor');
  await openSettings(p);
  const ro = await p.evaluate(() => ({
    saveDisabled: document.querySelector('[data-testid="go-live-save"]')
      ?.disabled,
    siteDisabled: document.querySelector('[data-testid="gl-site-url"]')
      ?.disabled,
    anonDisabled: document.querySelector('[data-testid="gl-anon-present"]')
      ?.disabled,
  }));
  check(
    'supervisor read-only',
    ro.saveDisabled && ro.siteDisabled && ro.anonDisabled,
    JSON.stringify(ro),
  );
  // Back to EN admin wizard for the screenshot.
  await loginAs(p, 'admin', { clear: false });
  await openSettings(p);
  await p.evaluate(() => {
    const enBtn = [...document.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === 'EN',
    );
    enBtn?.click();
    window.scrollTo(0, 0);
  });
  await wait(700);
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

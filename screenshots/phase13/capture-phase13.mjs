/**
 * Drivers Portal Phase 13 visual + functional verification.
 * Same VM route as Phases 6-11: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase13/capture-phase12.mjs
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

async function openRecruitment(page) {
  await page.evaluate(() => {
    document.querySelector('[data-module="16"]')?.click();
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
    dir:
      document.querySelector('.vn-portal')?.getAttribute('dir') ||
      document.documentElement.getAttribute('dir'),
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

// 1. Recruitment pipeline AR desktop as GM + RBAC checks.
await scenario('recruitment-pipeline-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await openRecruitment(p);
  const info = await p.evaluate(() => ({
    title: document.body.innerText.includes('التوظيف والاستقطاب'),
    demo: document.body.innerText.includes('بيانات تجريبية'),
    columns: document.querySelectorAll('[data-stage-column]').length,
    cards: document.querySelectorAll('[data-candidate]').length,
    phone: document.body.innerText.includes('0500000006'),
  }));
  check(
    'GM pipeline AR: title + demo + 9 stage columns',
    info.title && info.demo && info.columns === 9,
    JSON.stringify(info),
  );
  check(
    'GM sees seed candidates + full phone',
    info.cards >= 10 && info.phone,
    JSON.stringify(info),
  );

  // Supervisor: masked phone, no hire path.
  await loginAs(p, 'supervisor');
  await openRecruitment(p);
  const sup = await p.evaluate(() => ({
    masked: document.body.innerText.includes('0500 •••• 06'),
    full: document.body.innerText.includes('0500000006'),
    note: document.body.innerText.includes('عرض تشغيلي للمشرف'),
  }));
  check(
    'Supervisor masked phone + operational note',
    sup.masked && !sup.full && sup.note,
    JSON.stringify(sup),
  );

  // Accountant: restricted panel, no candidates.
  await loginAs(p, 'accountant');
  await openRecruitment(p);
  const acc = await p.evaluate(() => ({
    restricted: Boolean(
      document.querySelector('[data-testid="recruitment-restricted"]'),
    ),
    cards: document.querySelectorAll('[data-candidate]').length,
  }));
  check(
    'Accountant restricted, no candidate cards',
    acc.restricted && acc.cards === 0,
    JSON.stringify(acc),
  );

  await loginAs(p, 'general_manager');
  await openRecruitment(p);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 2. Candidate profile AR (offer stage) + convert flow on hired candidate.
await scenario('candidate-profile-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await openRecruitment(p);
  await p.evaluate(() =>
    document.querySelector('[data-candidate="cand-006"]')?.click(),
  );
  await wait(700);
  const info = await p.evaluate(() => ({
    profile: Boolean(
      document.querySelector('[data-testid="candidate-profile"]'),
    ),
    docs: document.querySelectorAll('[data-doc]').length,
    checks: document.querySelectorAll('[data-check]').length,
    moveHired: Boolean(document.querySelector('[data-move="hired"]')),
    note: document.body.innerText.includes('ملاحظات المقابلة'),
  }));
  check(
    'candidate profile: docs/checks/notes/hire move',
    info.profile &&
      info.docs === 5 &&
      info.checks === 2 &&
      info.moveHired &&
      info.note,
    JSON.stringify(info),
  );

  // Convert the hired seed candidate and confirm REQUIRED flagging.
  await p.evaluate(() =>
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('عودة إلى المسار'))
      ?.click(),
  );
  await wait(600);
  await p.evaluate(() =>
    document.querySelector('[data-candidate="cand-007"]')?.click(),
  );
  await wait(700);
  await p.evaluate(() =>
    document.querySelector('[data-testid="convert-candidate"]')?.click(),
  );
  await wait(700);
  const conv = await p.evaluate(() => ({
    text: document.body.innerText,
  }));
  check(
    'convert hired → driver with REQUIRED fields',
    conv.text.includes('تم التحويل إلى سائق') && conv.text.includes('REQUIRED'),
    '',
  );

  // Back to offer candidate for the screenshot.
  await p.evaluate(() =>
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('عودة إلى المسار'))
      ?.click(),
  );
  await wait(600);
  await p.evaluate(() =>
    document.querySelector('[data-candidate="cand-006"]')?.click(),
  );
  await wait(700);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 3. Careers EN desktop: no-vacancy honesty + form not-sent notice.
await scenario('careers-en-desktop', 1440, 1000, async (p) => {
  await p.goto(`${base}/careers`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await wait(700);
  const info = await p.evaluate(() => ({
    title: document.body.innerText.includes('Express Your Interest'),
    noVac: document.body.innerText.includes(
      'No open vacancies are announced here',
    ),
    regs: document.body.innerText.includes('subject to Saudi regulations'),
    form: Boolean(document.querySelector('#vn-careers-name')),
  }));
  check(
    'careers EN: title/no-vacancy/regulations/form',
    info.title && info.noVac && info.regs && info.form,
    JSON.stringify(info),
  );
  await p.evaluate(() => {
    const set = (id, value) => {
      const el = document.querySelector(id);
      const proto =
        el.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('#vn-careers-name', 'Demo Person');
    set('#vn-careers-phone', '0512345678');
    set('#vn-careers-message', 'Interested in future driving roles.');
  });
  await wait(400);
  await p.evaluate(() =>
    document.querySelector('form button[type="submit"]')?.click(),
  );
  await wait(700);
  const notice = await p.evaluate(() =>
    document.body.innerText.includes('Interest not sent'),
  );
  check('careers form shows honest not-sent notice', notice);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 4. Careers AR mobile.
await scenario('careers-ar-mobile', 390, 844, async (p) => {
  await p.goto(`${base}/ar/careers`, {
    waitUntil: 'networkidle2',
    timeout: 60000,
  });
  await wait(700);
  const info = await p.evaluate(() => ({
    title: document.body.innerText.includes('عبّر عن اهتمامك'),
    noVac: document.body.innerText.includes('لا وظائف شاغرة معلنة هنا'),
    form: Boolean(document.querySelector('#vn-careers-phone')),
  }));
  check(
    'careers AR mobile: title/no-vacancy/form',
    info.title && info.noVac && info.form,
    JSON.stringify(info),
  );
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

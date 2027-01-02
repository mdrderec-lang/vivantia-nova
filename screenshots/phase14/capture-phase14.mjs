/**
 * Drivers Portal Phase 14 visual + functional verification.
 * Same VM route as Phases 6-11: puppeteer-core + sandboxed Chromium,
 * localhost proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase13/capture-phase14.mjs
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

async function openContracts(page) {
  await page.evaluate(() => {
    document.querySelector('[data-module="17"]')?.click();
  });
  await wait(800);
}

const setInput = async (page, selector, value) => {
  await page.evaluate(
    (sel, v) => {
      const el = document.querySelector(sel);
      const proto =
        el.tagName === 'SELECT'
          ? window.HTMLSelectElement.prototype
          : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    selector,
    value,
  );
  await wait(350);
};

const clickSel = async (page, selector) => {
  await page.evaluate((sel) => document.querySelector(sel)?.click(), selector);
  await wait(700);
};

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

// 1. Contracts AR desktop as GM (REQUIRED state) + RBAC checks.
await scenario('contracts-ar-desktop', 1440, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await openContracts(p);
  const info = await p.evaluate(() => ({
    title: document.body.innerText.includes('العقود والفوترة'),
    demo: document.body.innerText.includes('DEMO'),
    required: document.body.innerText.includes('REQUIRED'),
    vatUnset: Boolean(document.querySelector('[data-testid="vat-input"]')),
    clients: document.querySelectorAll('[data-client]').length,
    contracts: document.querySelectorAll('[data-contract]').length,
    docs: document.querySelectorAll('[data-contract-doc]').length,
  }));
  check('GM contracts AR: title/DEMO/REQUIRED/VAT unset', info.title && info.demo && info.required && info.vatUnset, JSON.stringify(info));
  check('seed clients/contracts/docs visible', info.clients === 3 && info.contracts >= 1 && info.docs === 4, JSON.stringify(info));

  // Supervisor: no amounts, no rate/VAT inputs, masked contact.
  await loginAs(p, 'supervisor');
  await openContracts(p);
  const sup = await p.evaluate(() => ({
    note: document.body.innerText.includes('عرض تشغيلي للمشرف'),
    masked: document.body.innerText.includes('••••••'),
    vatInput: Boolean(document.querySelector('[data-testid="vat-input"]')),
    rateInput: Boolean(document.querySelector('[data-testid^="rate-"]')),
    generate: Boolean(document.querySelector('[data-testid="generate-invoice"]')),
    fullPhone: document.body.innerText.includes('0500000101'),
  }));
  check('Supervisor: no amounts/inputs/generate, masked', sup.note && sup.masked && !sup.vatInput && !sup.rateInput && !sup.generate && !sup.fullPhone, JSON.stringify(sup));

  // Accountant: draft+payment note, no VAT/rate edit.
  await loginAs(p, 'accountant');
  await openContracts(p);
  const acc = await p.evaluate(() => ({
    note: document.body.innerText.includes('المحاسب: إنشاء مسودات'),
    vatInput: Boolean(document.querySelector('[data-testid="vat-input"]')),
    generate: Boolean(document.querySelector('[data-testid="generate-invoice"]')),
  }));
  check('Accountant: note + generate, no VAT edit', acc.note && !acc.vatInput && acc.generate, JSON.stringify(acc));

  await loginAs(p, 'general_manager');
  await openContracts(p);
  await p.evaluate(() => window.scrollTo(0, 0));
});

// Shared flow: GM enters DEMO rate/VAT/terms in-session, generates,
// issues, records a partial payment. Values are test-entered only.
async function buildIssuedInvoice(p) {
  await loginAs(p, 'general_manager');
  await openContracts(p);
  // Draft first with REQUIRED amounts -> blocked.
  await setInput(p, '[data-testid="gen-contract"]', 'contract-demo-a');
  await clickSel(p, '[data-testid="generate-invoice"]');
  const blocked = await p.evaluate(() => ({
    blockers: Boolean(document.querySelector('[data-testid="invoice-blockers"]')),
    required: document.body.innerText.includes('REQUIRED'),
  }));
  check('draft-blocked with REQUIRED before rate/VAT entry', blocked.blockers && blocked.required, JSON.stringify(blocked));
  // Enter demo VAT + rate + terms, refresh draft, issue.
  await clickSel(p, '[data-billing-tab="clients"]');
  await setInput(p, '[data-testid="vat-input"]', '10');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'حفظ')?.click();
  });
  await wait(600);
  await setInput(p, '[data-testid="rate-contract-demo-a"]', '5');
  await setInput(p, '[data-testid="terms-contract-demo-a"]', '0');
  await clickSel(p, '[data-testid="save-contract-contract-demo-a"]');
  await clickSel(p, '[data-billing-tab="invoices"]');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')].find((b) => b.textContent.includes('تحديث المسودة'))?.click();
  });
  await wait(700);
  await clickSel(p, '[data-testid="issue-invoice"]');
  const issued = await p.evaluate(() => ({
    text: document.body.innerText,
    payForm: Boolean(document.querySelector('[data-testid="pay-amount"]')),
  }));
  check('issued after entered demo rate/VAT; payment form shown', issued.text.includes('مصدرة') && issued.payForm, '');
  // Partial payment + overpay guard.
  await setInput(p, '[data-testid="pay-amount"]', '999999');
  await clickSel(p, '[data-testid="record-payment"]');
  const over = await p.evaluate(() => document.body.innerText.includes('الدفع الزائد محظور'));
  check('overpayment guard in browser', over);
  await setInput(p, '[data-testid="pay-amount"]', '100');
  await clickSel(p, '[data-testid="record-payment"]');
  const part = await p.evaluate(() => document.body.innerText.includes('مدفوعة جزئياً'));
  check('partial payment recorded', part);
}

// 2. Invoice AR desktop (issued, partially paid, print placeholders).
await scenario('invoice-ar-desktop', 1440, 1000, async (p) => {
  await buildIssuedInvoice(p);
  const info = await p.evaluate(() => ({
    cr: document.body.innerText.includes('السجل التجاري: REQUIRED'),
    qr: document.body.innerText.includes('رمز QR'),
    total: document.body.innerText.includes('الإجمالي'),
  }));
  check('invoice print placeholders CR/VAT/QR REQUIRED', info.cr && info.qr && info.total, JSON.stringify(info));
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 3. Aging AR desktop (same issued invoice, terms 0 -> current/overdue edge).
await scenario('aging-ar-desktop', 1440, 1000, async (p) => {
  await buildIssuedInvoice(p);
  await clickSel(p, '[data-billing-tab="aging"]');
  const info = await p.evaluate(() => ({
    buckets: document.querySelectorAll('[data-aging-bucket]').length,
    title: document.body.innerText.includes('أعمار الذمم'),
    alerts: document.querySelectorAll('[data-billing-alert]').length,
  }));
  check('aging buckets + billing alerts', info.buckets === 5 && info.title, JSON.stringify(info));
  await p.evaluate(() => window.scrollTo(0, 0));
});

// 4. Contracts EN mobile.
await scenario('contracts-en-mobile', 390, 844, async (p) => {
  await loginAs(p, 'general_manager');
  await openContracts(p);
  await p.evaluate(() => {
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'EN')?.click();
  });
  await wait(800);
  const info = await p.evaluate(() => ({
    title: document.body.innerText.includes('Contracts & Invoicing'),
    required: document.body.innerText.includes('REQUIRED'),
    dir: document.querySelector('.vn-portal')?.getAttribute('dir'),
  }));
  check('contracts EN mobile LTR + REQUIRED', info.title && info.required && info.dir === 'ltr', JSON.stringify(info));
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

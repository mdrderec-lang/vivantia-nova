/**
 * Drivers Portal Phase 6 visual + functional verification.
 * Same VM route as Phase 1: puppeteer-core + sandboxed Chromium, localhost
 * proxied through this Node process.
 * Usage: build:test, start:test on PORT=3100, then
 *   PUPPETEER_CORE_PATH=/tmp/vn-shots/node_modules/puppeteer-core \
 *     node screenshots/phase6/capture-phase6.mjs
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

// Nav indices Phase 6: 0 Dashboard, 9 Documents, 11 Settings (all enabled).
// 1. Dashboard AR desktop (GM) — executive landing after login.
await scenario('dashboard-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  checks.push({
    dashboard_gm: await p.evaluate(() => ({
      dashboard: Boolean(
        document.querySelector('[data-testid="dashboard-module"]'),
      ),
      alerts: document.querySelectorAll('[data-testid="dashboard-alerts"] li')
        .length,
      payrollChart: Boolean(
        document.querySelector('[data-testid="chart-payroll"]'),
      ),
      ordersChart: Boolean(
        document.querySelector('[data-testid="chart-orders"]'),
      ),
      soonText: document.body.textContent.includes('قريباً'),
      disabledNav: [...document.querySelectorAll('[data-module]')].filter(
        (b) => b.disabled,
      ).length,
      navCount: document.querySelectorAll('aside [data-module]').length,
    })),
  });
});
// 2. Dashboard AR desktop (Supervisor — amounts masked, no finance charts).
await scenario('dashboard-ar-supervisor', 1440, 1100, async (p) => {
  await loginAs(p, 'supervisor');
  checks.push({
    dashboard_supervisor: await p.evaluate(() => ({
      masked: document.body.textContent.includes('••••••'),
      payrollChart: Boolean(
        document.querySelector('[data-testid="chart-payroll"]'),
      ),
      expensesChart: Boolean(
        document.querySelector('[data-testid="chart-expenses"]'),
      ),
      ordersChart: Boolean(
        document.querySelector('[data-testid="chart-orders"]'),
      ),
      auditRestricted: document.body.textContent.includes(
        'سجل التدقيق متاح لمسؤول النظام والمدير العام فقط',
      ),
    })),
  });
});
// 3. Documents AR desktop (GM).
await scenario('documents-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 9);
  checks.push({
    documents_gm: await p.evaluate(() => ({
      rows: document.querySelectorAll(
        '[data-testid="documents-table"] tbody tr',
      ).length,
      required: document.body.textContent.includes('REQUIRED'),
      addEnabled: !document.querySelector('[data-testid="add-document"]')
        ?.disabled,
      exportEnabled: !document.querySelector('[data-testid="export-documents"]')
        ?.disabled,
    })),
  });
});
// 4. Settings AR desktop (GM).
await scenario('settings-ar-desktop', 1440, 1100, async (p) => {
  await loginAs(p, 'general_manager');
  await clickModule(p, 11);
  checks.push({
    settings_gm: await p.evaluate(() => ({
      required: document.body.textContent.includes('REQUIRED'),
      matrixRows: document.querySelectorAll(
        '[data-testid="permission-matrix"] tbody tr',
      ).length,
      saveEnabled: !document.querySelector('[data-testid="save-settings"]')
        ?.disabled,
      t1Bonus: document.querySelector('[data-testid="t1-bonus-rate"]')?.value,
      theme: document
        .querySelector('.vn-portal')
        ?.getAttribute('data-vn-theme'),
    })),
  });
});
// 5. Dashboard EN mobile (GM).
await scenario('dashboard-en-mobile', 390, 1000, async (p) => {
  await loginAs(p, 'general_manager');
  await p.evaluate(() => {
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'EN')
      ?.click();
  });
  await wait(600);
  checks.push({
    dashboard_en: await p.evaluate(() => ({
      dashboard: Boolean(
        document.querySelector('[data-testid="dashboard-module"]'),
      ),
      heading: document.body.textContent.includes('Executive overview'),
      overflowEls: [...document.querySelectorAll('*')]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.right > 391 || r.left < -1)
        .slice(0, 12)
        .map(({ el, r }) => ({
          tag: el.tagName,
          cls: String(el.className).slice(0, 80),
          left: Math.round(r.left),
          right: Math.round(r.right),
          text: (el.textContent || '').slice(0, 60),
        })),
      soonText: document.body.textContent.includes('Soon'),
    })),
  });
});

// Functional: RBAC (Accountant documents/settings read-only, Supervisor
// settings masked) + GM settings save/theme/reset + add+verify document.
{
  const page = await newPage(1440, 1100);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await loginAs(page, 'accountant');
  await clickModule(page, 9);
  const accountantDocs = await page.evaluate(() => ({
    addDisabled: document.querySelector('[data-testid="add-document"]')
      ?.disabled,
    exportDisabled: document.querySelector('[data-testid="export-documents"]')
      ?.disabled,
  }));
  await clickModule(page, 11);
  const accountantSettings = await page.evaluate(() => ({
    saveDisabled: document.querySelector('[data-testid="save-settings"]')
      ?.disabled,
    t1Bonus: document.querySelector('[data-testid="t1-bonus-rate"]')?.value,
  }));
  await page.select('[data-testid="role-switcher"]', 'supervisor');
  await wait(600);
  const supervisorSettings = await page.evaluate(() => ({
    saveDisabled: document.querySelector('[data-testid="save-settings"]')
      ?.disabled,
    t1BonusMasked:
      document.querySelector('[data-testid="t1-bonus-rate"]')?.value ===
      '••••••',
  }));
  // GM: change T1 bonus 9 -> 12, dark theme, save; verify persisted attrs.
  await page.select('[data-testid="role-switcher"]', 'general_manager');
  await wait(600);
  await page.evaluate(() => {
    const input = document.querySelector('[data-testid="t1-bonus-rate"]');
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    ).set;
    setter.call(input, '12');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const theme = document.querySelector('[data-testid="theme-preference"]');
    theme.value = 'dark';
    theme.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(400);
  await page.evaluate(() =>
    document.querySelector('[data-testid="save-settings"]')?.click(),
  );
  await wait(700);
  const afterSave = await page.evaluate(() => ({
    savedMsg: document.body.textContent.includes('حُفظت الإعدادات'),
    theme: document.querySelector('.vn-portal')?.getAttribute('data-vn-theme'),
    storedBonus: JSON.parse(localStorage.getItem('vn-settings-demo-v1'))
      ?.payroll?.t1?.extraOrderRate,
  }));
  // Reset demo from Settings restores founder defaults + light theme.
  await page.evaluate(() =>
    document.querySelector('[data-testid="reset-demo-settings"]')?.click(),
  );
  await wait(800);
  const afterReset = await page.evaluate(() => ({
    theme: document.querySelector('.vn-portal')?.getAttribute('data-vn-theme'),
    t1Bonus: document.querySelector('[data-testid="t1-bonus-rate"]')?.value,
  }));
  // Add a passport document (metadata only), then verify it as GM.
  await clickModule(page, 9);
  await page.evaluate(() =>
    document.querySelector('[data-testid="add-document"]')?.click(),
  );
  await wait(500);
  await page.evaluate(() => {
    const name = document.querySelector('[data-testid="doc-name"]');
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    ).set;
    setter.call(name, 'Passport (demo)');
    name.dispatchEvent(new Event('input', { bubbles: true }));
    const owner = document.querySelector('[data-testid="doc-owner"]');
    owner.selectedIndex = 1;
    owner.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(400);
  await page.evaluate(() =>
    document.querySelector('[data-testid="save-document"]')?.click(),
  );
  await wait(700);
  const afterAdd = await page.evaluate(() => ({
    added: document.body.textContent.includes('Passport (demo)'),
    verifyButtons: document.querySelectorAll('[data-action="verify-document"]')
      .length,
  }));
  await page.evaluate(() =>
    document.querySelector('[data-action="verify-document"]')?.click(),
  );
  await wait(600);
  const afterVerify = await page.evaluate(() => ({
    verifyButtons: document.querySelectorAll('[data-action="verify-document"]')
      .length,
  }));
  checks.push({
    flow: {
      accountantDocs,
      accountantSettings,
      supervisorSettings,
      afterSave,
      afterReset,
      afterAdd,
      afterVerify,
    },
    flow_errors: errors,
  });
  await page.close();
}

console.log(JSON.stringify({ results, checks }, null, 1));
await browser.close();

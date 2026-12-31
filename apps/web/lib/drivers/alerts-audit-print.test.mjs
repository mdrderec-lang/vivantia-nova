/**
 * Phase 9 notifications / audit viewer / print center logic tests.
 * Run: node --test apps/web/lib/drivers/alerts-audit-print.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alertsForRole,
  applyReadState,
  auditCsv,
  auditFacets,
  canPrintTemplate,
  canViewAuditLog,
  companyPlaceholders,
  docNumberFor,
  expirySeverity,
  filterAudit,
  generateAlerts,
  maskActorEmail,
  maskSensitiveText,
  PRINT_TEMPLATES,
  printMasking,
  pruneReadIds,
  QUICK_PRINTS,
  requiredPlaceholdersFor,
  searchTemplates,
  unreadCount,
} from './alerts-audit-print.ts';
import { seedFinance } from './finance.ts';
import { todayIso } from './operations.ts';
import { buildDocumentRegistry, DEFAULT_SETTINGS } from './overview.ts';

// Inline fixtures: demo-data.ts has a runtime import without extension,
// so it cannot load under `node --test` (same constraint as other suites).
const DEMO_DRIVERS = [
  {
    id: 'drv-001',
    code: 'VN-001',
    nameAr: 'سائق تجريبي',
    nameEn: 'Demo Driver',
    iqamaMasked: '2••••••101',
    documents: [
      { id: 'iqama', nameAr: 'الإقامة', nameEn: 'Iqama', expiryInDays: 10 },
      { id: 'license', nameAr: 'الرخصة', nameEn: 'Licence', expiryInDays: 45 },
      { id: 'contract', nameAr: 'العقد', nameEn: 'Contract', expiryInDays: 80 },
      {
        id: 'health',
        nameAr: 'البطاقة الصحية',
        nameEn: 'Health card',
        expiryInDays: null,
      },
    ],
    deductions: [
      {
        id: 'ded-1',
        amount: 150,
        reason: 'Demo pending deduction',
        status: 'pending',
      },
    ],
  },
  {
    id: 'drv-002',
    code: 'VN-002',
    nameAr: 'سائق ثانٍ',
    nameEn: 'Second Driver',
    iqamaMasked: '2••••••102',
    documents: [
      { id: 'iqama', nameAr: 'الإقامة', nameEn: 'Iqama', expiryInDays: 200 },
    ],
    deductions: [],
  },
];
const DEMO_VEHICLES = [
  {
    id: 'veh-001',
    plateAr: 'ق ص م ١٢٣٤',
    plateEn: 'QSM 1234',
    make: 'Demo',
    model: 'Van',
    chassisMasked: '••••1234',
    insuranceExpiryInDays: 5,
    inspectionExpiryInDays: 50,
    registrationExpiryInDays: 85,
    odometerKm: 100000,
  },
];

const today = todayIso();

function seedInput(overrides = {}) {
  const documents = buildDocumentRegistry({
    drivers: DEMO_DRIVERS,
    vehicles: DEMO_VEHICLES,
    company: DEFAULT_SETTINGS.company,
    custom: [],
    today,
    thresholdDays: 30,
  });
  const finance = seedFinance(today);
  return {
    today,
    documents,
    vehicles: DEMO_VEHICLES,
    drivers: DEMO_DRIVERS,
    expenses: finance.expenses,
    maintenance: finance.maintenance,
    runs: [
      {
        id: 'run-seed',
        period: today.slice(0, 7),
        status: 'calculated',
        totals: { netPayroll: 5000, drivers: 2 },
      },
    ],
    attendance: [],
    ...overrides,
  };
}

test('alert generation: expiry buckets 30/60/90 and deterministic ids', () => {
  assert.equal(expirySeverity(-1), 'critical');
  assert.equal(expirySeverity(30), 'critical');
  assert.equal(expirySeverity(31), 'warning');
  assert.equal(expirySeverity(60), 'warning');
  assert.equal(expirySeverity(61), 'info');
  assert.equal(expirySeverity(90), 'info');
  assert.equal(expirySeverity(91), null);
  const a = generateAlerts(seedInput());
  const b = generateAlerts(seedInput());
  assert.deepEqual(
    a.map((x) => x.id),
    b.map((x) => x.id),
  );
  assert.equal(new Set(a.map((x) => x.id)).size, a.length);
  assert.ok(a.length > 0);
  // Sorted critical first.
  const ranks = { critical: 0, warning: 1, info: 2 };
  for (let i = 1; i < a.length; i++) {
    assert.ok(ranks[a[i - 1].severity] <= ranks[a[i].severity]);
  }
});

test('alert generation: all kinds derive from shared demo state', () => {
  const alerts = generateAlerts(seedInput());
  const kinds = new Set(alerts.map((a) => a.kind));
  // Seed guarantees document + vehicle expiry, pending deductions/expenses.
  assert.ok(kinds.has('document_expiry'), [...kinds].join(','));
  assert.ok(kinds.has('vehicle_expiry'), [...kinds].join(','));
  assert.ok(kinds.has('deduction_pending'), [...kinds].join(','));
  assert.ok(kinds.has('expense_pending'), [...kinds].join(','));
  // Company CR/VAT REQUIRED alerts exist and are finance-classified.
  const required = alerts.filter((a) => a.id.endsWith(':required'));
  assert.ok(required.length >= 2);
  assert.ok(required.every((a) => a.finance));
  // Vehicle docs are not duplicated from the documents registry.
  assert.ok(
    !alerts.some(
      (a) => a.kind === 'document_expiry' && a.id.includes('vehicle'),
    ),
  );
});

test('alert generation: payroll pending approval + unexcused absence + maintenance', () => {
  const input = seedInput();
  const pendingRun = {
    ...input.runs[0],
    id: 'run-test',
    status: 'pending_approval',
    totals: { ...input.runs[0].totals, netPayroll: 12345, drivers: 3 },
  };
  const alerts = generateAlerts({
    ...input,
    runs: [pendingRun],
    attendance: [
      {
        id: 'att-test',
        driverId: DEMO_DRIVERS[0].id,
        date: today,
        status: 'absent',
        unexcused: true,
      },
      {
        id: 'att-old',
        driverId: DEMO_DRIVERS[0].id,
        date: '2020-01-01',
        status: 'absent',
        unexcused: true,
      },
    ],
    maintenance: [
      {
        id: 'mnt-test',
        vehicleId: DEMO_VEHICLES[0].id,
        status: 'scheduled',
        descriptionAr: 'صيانة',
        descriptionEn: 'Service',
        scheduledDate: '2020-01-01',
        nextServiceDate: null,
        nextServiceKm: null,
        cost: 100,
      },
    ],
  });
  const payroll = alerts.find((a) => a.kind === 'payroll_pending_approval');
  assert.equal(payroll.amountSar, 12345);
  assert.equal(payroll.severity, 'critical');
  assert.equal(payroll.moduleIndex, 4);
  const absences = alerts.filter((a) => a.kind === 'unexcused_absence');
  assert.equal(absences.length, 1); // stale absence excluded
  const maint = alerts.find((a) => a.kind === 'maintenance_due');
  assert.equal(maint.severity, 'critical');
});

test('alerts disappear when resolved', () => {
  const input = seedInput();
  const before = generateAlerts(input);
  const resolved = generateAlerts({
    ...input,
    drivers: input.drivers.map((d) => ({
      ...d,
      deductions: d.deductions.map((x) => ({ ...x, status: 'approved' })),
    })),
    expenses: input.expenses.map((e) => ({ ...e, status: 'paid' })),
    runs: input.runs.map((r) => ({ ...r, status: 'paid' })),
  });
  assert.ok(before.some((a) => a.kind === 'deduction_pending'));
  assert.ok(!resolved.some((a) => a.kind === 'deduction_pending'));
  assert.ok(!resolved.some((a) => a.kind === 'expense_pending'));
  assert.ok(!resolved.some((a) => a.kind === 'payroll_pending_approval'));
});

test('RBAC alerts: supervisor operational only, no amounts; accountant finance only; GM/Admin all', () => {
  const alerts = generateAlerts(seedInput());
  const supervisor = alertsForRole(alerts, 'supervisor');
  assert.ok(supervisor.length > 0);
  assert.ok(supervisor.every((a) => !a.finance));
  assert.ok(supervisor.every((a) => a.amountSar === null));
  assert.ok(!supervisor.some((a) => a.kind === 'payroll_pending_approval'));
  const accountant = alertsForRole(alerts, 'accountant');
  assert.ok(accountant.length > 0);
  assert.ok(accountant.every((a) => a.finance));
  assert.equal(alertsForRole(alerts, 'general_manager').length, alerts.length);
  assert.equal(alertsForRole(alerts, 'admin').length, alerts.length);
});

test('read-state: apply, unread count, prune stale ids', () => {
  const alerts = generateAlerts(seedInput());
  const withRead = applyReadState(alerts, [alerts[0].id, 'stale-id']);
  assert.equal(withRead[0].read, true);
  assert.equal(unreadCount(withRead), alerts.length - 1);
  assert.deepEqual(
    pruneReadIds([alerts[0].id, 'stale-id', alerts[0].id], alerts),
    [alerts[0].id],
  );
});

const AUDIT = [
  {
    id: 'a1',
    timestamp: '2026-12-31T10:00:00.000Z',
    actorRole: 'general_manager',
    actorEmail: 'gm@example.invalid',
    module: 'payroll',
    entityId: 'run-1',
    action: 'payroll_run_approved',
    detailAr: 'اعتماد مسيرة رواتب 2026-12',
    detailEn: 'GM approved demo payroll run 2026-12, iqama 2000000101',
  },
  {
    id: 'a2',
    timestamp: '2026-12-30T09:00:00.000Z',
    actorRole: 'accountant',
    actorEmail: 'acc@example.invalid',
    module: 'expenses',
    entityId: 'exp-1',
    action: 'expense_approved',
    detailAr: 'مصروف تجريبي',
    detailEn: 'Demo expense approved, IBAN SA00 0000 0000 0000 0000 0101',
  },
  {
    id: 'a3',
    timestamp: '2026-12-29T08:00:00.000Z',
    actorRole: 'supervisor',
    actorEmail: 'sup@example.invalid',
    module: 'violations',
    entityId: 'vio-1',
    action: 'violation_added',
    detailAr: 'مخالفة',
    detailEn: 'Added demo violation',
  },
];

test('RBAC audit: Admin/GM only, accountant/supervisor none (Part 10)', () => {
  assert.equal(canViewAuditLog('general_manager'), true);
  assert.equal(canViewAuditLog('admin'), true);
  assert.equal(canViewAuditLog('accountant'), false);
  assert.equal(canViewAuditLog('supervisor'), false);
  assert.equal(auditCsv(AUDIT, 'accountant'), null);
  assert.equal(auditCsv(AUDIT, 'supervisor'), null);
});

test('audit filtering: search, role, action, module, date range', () => {
  assert.equal(filterAudit(AUDIT, {}).length, 3);
  assert.equal(filterAudit(AUDIT, { query: 'payroll' }).length, 1);
  assert.equal(filterAudit(AUDIT, { query: 'مخالفة' }).length, 1);
  assert.equal(filterAudit(AUDIT, { actorRole: 'accountant' }).length, 1);
  assert.equal(filterAudit(AUDIT, { action: 'expense_approved' }).length, 1);
  assert.equal(filterAudit(AUDIT, { module: 'violations' }).length, 1);
  assert.equal(
    filterAudit(AUDIT, { dateFrom: '2026-12-30', dateTo: '2026-12-30' }).length,
    1,
  );
  assert.equal(filterAudit(AUDIT, { dateFrom: '2027-01-01' }).length, 0);
  const facets = auditFacets(AUDIT);
  assert.deepEqual(facets.modules, ['expenses', 'payroll', 'violations']);
  assert.equal(facets.actions.length, 3);
});

test('audit CSV: DEMO header, masked email/iqama/IBAN, escaped cells', () => {
  const csv = auditCsv(AUDIT, 'admin');
  assert.ok(csv.includes('DEMO DATA'));
  assert.ok(!csv.includes('2000000101'));
  assert.ok(!csv.includes('SA00 0000'));
  assert.ok(!csv.includes('gm@example.invalid'));
  assert.ok(csv.includes('g•••@example.invalid'));
  assert.equal(maskActorEmail('not-an-email'), '••••••');
  assert.ok(maskSensitiveText('amount 1500 SAR').includes('1500'));
});

test('print registry: exactly 21 unique templates, groups 5/3/8/5', () => {
  assert.equal(PRINT_TEMPLATES.length, 21);
  assert.equal(new Set(PRINT_TEMPLATES.map((t) => t.id)).size, 21);
  const count = (g) => PRINT_TEMPLATES.filter((t) => t.group === g).length;
  assert.equal(count('vehicle'), 5);
  assert.equal(count('gear'), 3);
  assert.equal(count('hr'), 8);
  assert.equal(count('operations'), 5);
  assert.ok(PRINT_TEMPLATES.every((t) => t.ar && t.en && t.entity));
  assert.equal(QUICK_PRINTS.length, 5);
  assert.equal(searchTemplates('pay', 'all').length >= 1, true);
  assert.equal(searchTemplates('', 'gear').length, 3);
  assert.equal(searchTemplates('قسيمة', 'all')[0].id, 'pay_slip');
});

test('RBAC print: supervisor no finance, accountant finance only, GM/Admin all', () => {
  for (const tpl of PRINT_TEMPLATES) {
    assert.equal(canPrintTemplate(tpl, 'general_manager'), true);
    assert.equal(canPrintTemplate(tpl, 'admin'), true);
    assert.equal(canPrintTemplate(tpl, 'supervisor'), !tpl.finance);
    assert.equal(canPrintTemplate(tpl, 'accountant'), tpl.finance);
  }
  const financeIds = PRINT_TEMPLATES.filter((t) => t.finance).map((t) => t.id);
  assert.deepEqual(financeIds.sort(), [
    'advance_approval',
    'pay_slip',
    'payment_voucher',
    'receipt_voucher',
    'salary_certificate',
  ]);
  // Masking: supervisor no salary/IBAN/full iqama; accountant no full iqama.
  assert.deepEqual(printMasking('supervisor'), {
    salary: false,
    iban: false,
    fullIqama: false,
  });
  assert.deepEqual(printMasking('accountant'), {
    salary: true,
    iban: true,
    fullIqama: false,
  });
  assert.deepEqual(printMasking('admin'), {
    salary: true,
    iban: true,
    fullIqama: true,
  });
});

test('print placeholders: REQUIRED company fields, none invented; doc numbers', () => {
  assert.deepEqual(companyPlaceholders(DEFAULT_SETTINGS.company), [
    'cr_number',
    'vat_number',
    'address',
    'phone',
    'email',
  ]);
  const contract = PRINT_TEMPLATES.find((t) => t.id === 'employment_contract');
  const required = requiredPlaceholdersFor(contract, DEFAULT_SETTINGS.company);
  assert.ok(required.includes('legal_text'));
  assert.ok(required.includes('cr_number'));
  const filled = requiredPlaceholdersFor(contract, {
    crNumber: 'DEMO-CR',
    vatNumber: 'DEMO-VAT',
    addressAr: 'x',
    addressEn: 'x',
    phone: 'x',
    email: 'x',
  });
  assert.deepEqual(filled, ['legal_text', 'contract_terms']);
  assert.equal(
    docNumberFor('pay_slip', 'VN-001', '2026-12-31'),
    'DOC-2026-VN00114',
  );
});

/**
 * Phase 6 dashboard / documents / settings logic tests.
 * Run: node --test apps/web/lib/drivers/overview.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { expenseTotals, platformSummaries, seedFinance } from './finance.ts';
import {
  buildDocumentRegistry,
  canEditSettings,
  canExportDocuments,
  canUploadDocuments,
  canVerifyDocuments,
  canViewAudit,
  canViewFinanceAmounts,
  canViewPayrollRules,
  changedSections,
  classifyExpiry,
  dashboardSummary,
  DEFAULT_SETTINGS,
  documentCounts,
  filterDocuments,
  maskDocumentNumber,
  mergeSettings,
  payrollRuleFor,
  payrollRulesCustomized,
  saveSettings,
  validateCustomDocument,
  validateSettings,
} from './overview.ts';
import { calculateDriverPayroll } from './payroll-engine.ts';
import {
  calculateRun,
  createRun,
  isLocked,
  transitionRun,
} from './payroll-runs.ts';

const clone = (v) => JSON.parse(JSON.stringify(v));

test('RBAC: settings edit Admin/GM only; supervisor masked; documents per Part 10', () => {
  assert.equal(canEditSettings('general_manager'), true);
  assert.equal(canEditSettings('admin'), true);
  assert.equal(canEditSettings('accountant'), false);
  assert.equal(canEditSettings('supervisor'), false);
  // Payroll figures / finance amounts follow view_salary.
  assert.equal(canViewPayrollRules('supervisor'), false);
  assert.equal(canViewFinanceAmounts('supervisor'), false);
  assert.equal(canViewPayrollRules('accountant'), true);
  assert.equal(canViewFinanceAmounts('accountant'), true);
  // Audit log Admin/GM only.
  assert.equal(canViewAudit('admin'), true);
  assert.equal(canViewAudit('general_manager'), true);
  assert.equal(canViewAudit('accountant'), false);
  assert.equal(canViewAudit('supervisor'), false);
  // Documents: upload Supervisor/Admin/GM, verify Admin/GM,
  // download/export Supervisor/Admin/GM; Accountant none of the three.
  assert.equal(canUploadDocuments('supervisor'), true);
  assert.equal(canUploadDocuments('accountant'), false);
  assert.equal(canVerifyDocuments('supervisor'), false);
  assert.equal(canVerifyDocuments('admin'), true);
  assert.equal(canExportDocuments('supervisor'), true);
  assert.equal(canExportDocuments('accountant'), false);
});

test('settings defaults are founder rules; company facts REQUIRED (empty)', () => {
  const s = DEFAULT_SETTINGS;
  assert.equal(s.company.nameEn, 'Vivantia Nova');
  assert.equal(s.company.crNumber, '');
  assert.equal(s.company.vatNumber, '');
  assert.equal(s.company.phone, '');
  assert.equal(s.company.email, '');
  assert.deepEqual(
    [
      s.payroll.t1.baseAmount,
      s.payroll.t1.targetOrders,
      s.payroll.t1.extraOrderRate,
      s.payroll.t1.underTargetRate,
    ],
    [2000, 450, 9, 7],
  );
  assert.deepEqual(
    [
      s.payroll.t2.packageAmount,
      s.payroll.t2.thresholdOrders,
      s.payroll.t2.carRentDeduction,
    ],
    [3200, 400, 1700],
  );
  assert.equal(payrollRulesCustomized(s), false);
  assert.deepEqual(validateSettings(s), []);
  // Corrupt persisted state merges back to defaults.
  assert.deepEqual(mergeSettings(null), s);
  assert.equal(
    mergeSettings({ payroll: { t1: { baseAmount: 'x' } } }).payroll.t1
      .baseAmount,
    2000,
  );
});

test('saveSettings: forbidden roles, validation, version bump, changed sections', () => {
  const next = clone(DEFAULT_SETTINGS);
  next.payroll.t1.extraOrderRate = 12;
  assert.equal(saveSettings(next, 'accountant', 'A', '2026-12-29').ok, false);
  assert.equal(saveSettings(next, 'supervisor', 'S', '2026-12-29').ok, false);
  const saved = saveSettings(
    next,
    'admin',
    'Admin (demo)',
    '2026-12-29T00:00:00Z',
  );
  assert.equal(saved.ok, true);
  assert.equal(saved.settings.version, DEFAULT_SETTINGS.version + 1);
  assert.equal(saved.settings.updatedBy, 'Admin (demo)');
  assert.deepEqual(changedSections(DEFAULT_SETTINGS, saved.settings), [
    'payroll_rules',
  ]);
  assert.equal(payrollRulesCustomized(saved.settings), true);
  const bad = clone(DEFAULT_SETTINGS);
  bad.payroll.t1.targetOrders = 0;
  bad.alerts.expiryThresholdDays = 999;
  bad.company.email = 'not-an-email';
  const errors = validateSettings(bad);
  assert.ok(errors.includes('payroll_value_invalid'));
  assert.ok(errors.includes('threshold_invalid'));
  assert.ok(errors.includes('email_invalid'));
});

test('payroll engine reads configured rules for new calculations', () => {
  const t1 = (settings, orders) =>
    calculateDriverPayroll({
      category: 'sponsored_t1',
      ordersAchieved: orders,
      deductions: [],
      rule: payrollRuleFor(settings, 'sponsored_t1'),
    });
  assert.equal(t1(DEFAULT_SETTINGS, 460).netPayroll, 2000 + 10 * 9);
  const custom = clone(DEFAULT_SETTINGS);
  custom.payroll.t1.extraOrderRate = 12;
  assert.equal(t1(custom, 460).netPayroll, 2000 + 10 * 12);
  // T2: car-rent deduction only below threshold, configured amount.
  const t2 = (settings, orders) =>
    calculateDriverPayroll({
      category: 'sponsored_t2',
      ordersAchieved: orders,
      deductions: [],
      rule: payrollRuleFor(settings, 'sponsored_t2'),
    });
  assert.equal(t2(DEFAULT_SETTINGS, 399).netPayroll, 3200 - 1700);
  assert.equal(t2(DEFAULT_SETTINGS, 400).netPayroll, 3200);
  custom.payroll.t2.carRentDeduction = 1500;
  assert.equal(t2(custom, 399).netPayroll, 3200 - 1500);
  assert.equal(t2(custom, 399).ordersDeduction, 0);
});

test('settings change affects new run calculation, never locked runs', () => {
  const inputFor = (settings) => [
    {
      driverId: 'drv-001',
      code: 'VN-001',
      nameAr: 'سائق تجريبي',
      nameEn: 'Demo Driver',
      category: 'sponsored_t1',
      platform: 'jahez',
      orders: 460,
      deductions: [],
      rule: payrollRuleFor(settings, 'sponsored_t1'),
      attendance: null,
      vehiclePlate: null,
      supervisorAr: '',
      supervisorEn: '',
      joinDate: '2026-01-01',
      iqamaMasked: '2••••••001',
      ibanMasked: 'SA00 •••••• 0001',
    },
  ];
  // Build + approve (lock) a run under founder defaults.
  let run = createRun([], '2026-12', 'accountant', 'Acc', 't0').run;
  run = calculateRun(
    run,
    inputFor(DEFAULT_SETTINGS),
    calculateDriverPayroll,
    'accountant',
    'Acc',
    't1',
  ).run;
  assert.equal(run.totals.netPayroll, 2090);
  run = transitionRun(run, 'submit', 'accountant', 'Acc', 't2').run;
  // Payroll approval is GM/Admin (founder decision 2026-12-31);
  // Accountant/Supervisor still refused. Admin approval locks the run.
  assert.equal(
    transitionRun(run, 'approve', 'supervisor', 'Sup', 't3').ok,
    false,
  );
  assert.equal(
    transitionRun(run, 'approve', 'accountant', 'Acc', 't3').ok,
    false,
  );
  run = transitionRun(run, 'approve', 'admin', 'Adm', 't3').run;
  assert.equal(isLocked(run), true);

  // Change the bonus rate, then try to recalculate the locked run.
  const custom = clone(DEFAULT_SETTINGS);
  custom.payroll.t1.extraOrderRate = 12;
  const recalc = calculateRun(
    run,
    inputFor(custom),
    calculateDriverPayroll,
    'admin',
    'Adm',
    't4',
  );
  assert.equal(recalc.ok, false);
  assert.equal(recalc.error, 'locked');
  assert.equal(run.totals.netPayroll, 2090); // immutable snapshot

  // A NEW run under the new settings uses the new rate.
  let next = createRun([run], '2027-01', 'accountant', 'Acc', 't5').run;
  next = calculateRun(
    next,
    inputFor(custom),
    calculateDriverPayroll,
    'accountant',
    'Acc',
    't6',
  ).run;
  assert.equal(next.totals.netPayroll, 2120);
});

const driverFixture = (over = {}) => ({
  id: 'drv-001',
  code: 'VN-001',
  nameAr: 'سائق تجريبي',
  nameEn: 'Demo Driver',
  iqamaMasked: '2••••••001',
  documents: [
    { id: 'iqama', nameAr: 'الإقامة', nameEn: 'Iqama', expiryInDays: 20 },
    {
      id: 'license',
      nameAr: 'رخصة القيادة',
      nameEn: 'Driving licence',
      expiryInDays: -5,
    },
    {
      id: 'contract',
      nameAr: 'عقد العمل',
      nameEn: 'Employment contract',
      expiryInDays: 200,
    },
    {
      id: 'health',
      nameAr: 'البطاقة الصحية',
      nameEn: 'Health card',
      expiryInDays: null,
    },
  ],
  ...over,
});
const vehicleFixture = {
  id: 'veh-001',
  plateAr: 'ق ص م ١٢٣٤',
  plateEn: 'QSM 1234',
  make: 'Toyota',
  model: 'Yaris',
  chassisMasked: 'JTDB••••••1001',
  insuranceExpiryInDays: 10,
  inspectionExpiryInDays: 90,
  registrationExpiryInDays: 300,
};

test('document expiry classification boundaries', () => {
  assert.equal(classifyExpiry(-1, 30), 'expired');
  assert.equal(classifyExpiry(0, 30), 'expiring');
  assert.equal(classifyExpiry(30, 30), 'expiring');
  assert.equal(classifyExpiry(31, 30), 'valid');
  assert.equal(classifyExpiry(null, 30), 'missing');
  assert.equal(classifyExpiry(null, 30, true), 'required');
  assert.equal(classifyExpiry(45, 60), 'expiring'); // threshold is configurable
});

test('registry derives driver/vehicle/company docs; CR/VAT REQUIRED, passport missing', () => {
  const docs = buildDocumentRegistry({
    drivers: [driverFixture()],
    vehicles: [vehicleFixture],
    company: clone(DEFAULT_SETTINGS.company),
    custom: [],
    today: '2026-12-29',
    thresholdDays: 30,
  });
  const byType = Object.fromEntries(docs.map((d) => [d.type, d]));
  assert.equal(byType.iqama.status, 'expiring');
  assert.equal(byType.iqama.numberMasked, '2••••••001');
  assert.equal(byType.iqama.expiryDate, '2027-01-18');
  assert.equal(byType.licence.status, 'expired');
  assert.equal(byType.contract.status, 'valid');
  assert.equal(byType.health_card.status, 'missing');
  assert.equal(byType.passport.status, 'missing');
  assert.equal(byType.vehicle_insurance.status, 'expiring');
  assert.equal(byType.vehicle_registration.numberMasked, 'JTDB••••••1001');
  assert.equal(byType.company_cr.status, 'required');
  assert.equal(byType.company_cr.numberMasked, null);
  assert.equal(byType.company_vat.status, 'required');
  const counts = documentCounts(docs);
  assert.equal(counts.total, docs.length);
  assert.equal(counts.attention, counts.expired + counts.expiring);
  assert.equal(counts.required, 2);
  // Most urgent first: expired licence leads.
  assert.equal(docs[0].type, 'licence');
});

test('custom passport replaces missing; entered CR clears REQUIRED; filters work', () => {
  const company = {
    ...clone(DEFAULT_SETTINGS.company),
    crNumber: '1010XXXXXX',
  };
  const docs = buildDocumentRegistry({
    drivers: [driverFixture()],
    vehicles: [vehicleFixture],
    company,
    custom: [
      {
        id: 'doc-custom-1',
        type: 'passport',
        ownerKind: 'driver',
        ownerId: 'drv-001',
        ownerAr: 'سائق تجريبي',
        ownerEn: 'Demo Driver',
        nameAr: 'Passport',
        nameEn: 'Passport',
        numberMasked: 'A••••••123',
        expiryDate: '2027-01-10',
        fileName: 'passport.pdf',
        verified: false,
        createdBy: 'supervisor (demo)',
        createdAt: '2026-12-29T00:00:00Z',
      },
    ],
    today: '2026-12-29',
    thresholdDays: 30,
  });
  const passports = docs.filter((d) => d.type === 'passport');
  assert.equal(passports.length, 1);
  assert.equal(passports[0].source, 'custom');
  assert.equal(passports[0].status, 'expiring');
  assert.equal(passports[0].expiryInDays, 12);
  const cr = docs.find((d) => d.type === 'company_cr');
  assert.equal(cr.status, 'valid');
  assert.equal(cr.numberMasked, '1010XXXXXX');
  // Filters: within 30 includes expired + expiring, excludes valid/missing.
  const within30 = filterDocuments(docs, { withinDays: 30 });
  assert.ok(
    within30.every((d) => d.expiryInDays !== null && d.expiryInDays <= 30),
  );
  assert.ok(within30.some((d) => d.status === 'expired'));
  assert.equal(filterDocuments(docs, { ownerKind: 'vehicle' }).length, 3);
  assert.equal(filterDocuments(docs, { status: 'required' }).length, 1);
  assert.equal(filterDocuments(docs, { query: 'passport' }).length, 1);
  assert.equal(filterDocuments(docs, { type: 'iqama' }).length, 1);
  // Validation + masking helpers.
  assert.equal(
    validateCustomDocument(
      { nameEn: 'X', ownerId: 'drv-001', expiryDate: null },
      'accountant',
    ),
    'forbidden',
  );
  assert.equal(
    validateCustomDocument(
      { nameEn: 'X', ownerId: 'drv-001', expiryDate: '2027-01-01' },
      'supervisor',
    ),
    null,
  );
  assert.equal(maskDocumentNumber('A12345678'), 'A••••••678');
  assert.equal(maskDocumentNumber(''), null);
});

test('dashboard aggregation reconciles with source modules', () => {
  const finance = seedFinance('2026-12-29');
  const drivers = [
    {
      category: 'sponsored_t1',
      platform: 'jahez',
      status: 'active',
      ordersThisMonth: 460,
      deductions: [
        { status: 'pending', amount: 100 },
        { status: 'approved', amount: 50 },
      ],
    },
    {
      category: 'sponsored_t2',
      platform: 'jahez',
      status: 'active',
      ordersThisMonth: 410,
      deductions: [{ status: 'pending', amount: 200 }],
    },
    {
      category: 'freelancer',
      platform: 'ninja',
      status: 'suspended',
      ordersThisMonth: 100,
      deductions: [],
    },
  ];
  const documents = buildDocumentRegistry({
    drivers: [driverFixture()],
    vehicles: [vehicleFixture],
    company: clone(DEFAULT_SETTINGS.company),
    custom: [],
    today: '2026-12-29',
    thresholdDays: 30,
  });
  const summary = dashboardSummary({
    drivers,
    vehicles: [
      { id: 'veh-001', status: 'in_maintenance', odometerKm: 90000 },
      { id: 'veh-002', status: 'assigned', odometerKm: 50000 },
    ],
    runs: [
      {
        period: '2026-11',
        status: 'paid',
        totals: { netPayroll: 5000, orders: 900, drivers: 3 },
      },
      {
        period: '2026-12',
        status: 'pending_approval',
        totals: { netPayroll: 6000, orders: 970, drivers: 3 },
      },
    ],
    expenses: finance.expenses,
    maintenance: [
      ...finance.maintenance,
      {
        id: 'mnt-overdue',
        vehicleId: 'veh-002',
        status: 'completed',
        nextServiceDate: '2026-12-01',
        nextServiceKm: null,
      },
    ],
    documents,
    today: '2026-12-29',
  });

  assert.equal(summary.totalDrivers, 3);
  assert.equal(summary.activeDrivers, 2);
  assert.equal(summary.totalOrders, 970);
  assert.equal(
    summary.ordersByPlatform.reduce((s, r) => s + r.value, 0),
    summary.totalOrders,
  );
  assert.equal(summary.latestRun.period, '2026-12');
  assert.equal(summary.latestRun.netPayroll, 6000);
  assert.equal(summary.pendingPayrollApprovals, 1);
  assert.deepEqual(summary.pendingDeductions, { count: 2, total: 300 });
  // Expense figures reconcile with finance.ts totals/summaries.
  const totals = expenseTotals(finance.expenses);
  assert.equal(summary.countedExpensesTotal, totals.countedTotal);
  assert.equal(summary.pendingExpenses.count, totals.pendingCount);
  assert.equal(summary.pendingExpenses.total, totals.pendingTotal);
  const platforms = platformSummaries(
    drivers,
    finance.expenses,
    finance.platformSettings,
  );
  for (const row of summary.expensesByPlatform) {
    const match = platforms.find((p) => p.code === row.key);
    if (match) assert.equal(row.value, match.expenseTotal);
  }
  assert.equal(summary.vehiclesInMaintenance, 1);
  assert.ok(summary.overdueMaintenance >= 1);
  assert.equal(
    summary.documents.attention,
    documentCounts(documents).attention,
  );
  // Alerts cover documents, overdue maintenance and pending approvals.
  const kinds = new Set(summary.alerts.map((a) => a.kind));
  assert.ok(kinds.has('document_expired'));
  assert.ok(kinds.has('document_expiring'));
  assert.ok(kinds.has('document_required'));
  assert.ok(kinds.has('maintenance_overdue'));
  assert.ok(kinds.has('pending_deductions'));
  assert.ok(kinds.has('pending_payroll'));
  // Critical alerts sort before info alerts.
  assert.equal(summary.alerts[0].severity, 'critical');
});

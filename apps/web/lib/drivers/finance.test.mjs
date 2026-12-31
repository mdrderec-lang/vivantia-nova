/**
 * Phase 5 expenses / maintenance / platforms logic tests.
 * Run: node --test apps/web/lib/drivers/finance.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  advisoryDeductionFor,
  canApproveExpense,
  canAssignPlatform,
  canCreateExpense,
  canEditPlatformSettings,
  canExportFinance,
  canManageMaintenance,
  canViewAmounts,
  completeMaintenance,
  expenseTotals,
  filterExpenses,
  maintenanceCostByVehicle,
  maintenanceDue,
  nextServiceRecord,
  platformSummaries,
  seedFinance,
  transitionExpense,
  validateExpense,
} from './finance.ts';
import { calculateDriverPayroll } from './payroll-engine.ts';

const exp = (over = {}) => ({
  id: 'exp-x',
  date: '2026-12-10',
  category: 'fuel',
  amount: 300,
  driverId: 'drv-001',
  vehicleId: 'veh-001',
  platform: 'jahez',
  status: 'pending',
  bearer: 'company',
  noteAr: 'تجريبي',
  noteEn: 'Demo',
  receiptName: null,
  maintenanceId: null,
  createdBy: 'demo',
  ...over,
});

test('RBAC: supervisor masked/no create/no approve/no export; accountant finance', () => {
  assert.equal(canViewAmounts('supervisor'), false);
  assert.equal(canCreateExpense('supervisor'), false);
  assert.equal(canApproveExpense('supervisor'), false);
  assert.equal(canExportFinance('supervisor'), false);
  assert.equal(canCreateExpense('accountant'), true);
  assert.equal(canApproveExpense('accountant'), true);
  assert.equal(canExportFinance('accountant'), true);
  // Maintenance is operations; accountant read-only.
  assert.equal(canManageMaintenance('supervisor'), true);
  assert.equal(canManageMaintenance('accountant'), false);
  // Platform assignment mirrors assign_vehicle; settings Admin/GM only.
  assert.equal(canAssignPlatform('supervisor'), true);
  assert.equal(canAssignPlatform('accountant'), false);
  assert.equal(canEditPlatformSettings('accountant'), false);
  assert.equal(canEditPlatformSettings('supervisor'), false);
  assert.equal(canEditPlatformSettings('admin'), true);
  assert.equal(canEditPlatformSettings('general_manager'), true);
});

test('expense workflow: pending→approved→paid, role + transition guards', () => {
  const pending = exp();
  assert.equal(transitionExpense(pending, 'approve', 'supervisor').ok, false);
  const approved = transitionExpense(pending, 'approve', 'accountant');
  assert.equal(approved.ok, true);
  assert.equal(approved.expense.status, 'approved');
  // Cannot approve twice or pay a pending expense.
  assert.equal(
    transitionExpense(approved.expense, 'approve', 'admin').ok,
    false,
  );
  assert.equal(transitionExpense(pending, 'mark_paid', 'admin').ok, false);
  const paid = transitionExpense(approved.expense, 'mark_paid', 'accountant');
  assert.equal(paid.expense.status, 'paid');
  const rejected = transitionExpense(pending, 'reject', 'general_manager');
  assert.equal(rejected.expense.status, 'rejected');
});

test('expense validation', () => {
  const base = {
    amount: 100,
    date: '2026-12-10',
    noteEn: 'Fuel',
    category: 'fuel',
    bearer: 'company',
    driverId: null,
  };
  assert.equal(validateExpense(base), null);
  assert.equal(validateExpense({ ...base, amount: 0 }), 'amount_invalid');
  assert.equal(validateExpense({ ...base, amount: -5 }), 'amount_invalid');
  assert.equal(
    validateExpense({ ...base, date: '10/12/2026' }),
    'date_invalid',
  );
  assert.equal(validateExpense({ ...base, noteEn: ' ' }), 'note_required');
  assert.equal(
    validateExpense({ ...base, category: 'advance' }),
    'driver_required',
  );
  assert.equal(
    validateExpense({ ...base, bearer: 'driver' }),
    'driver_required',
  );
});

test('no silent payroll deduction: advisory is pending and engine ignores it', () => {
  const advance = exp({
    category: 'advance',
    bearer: 'driver',
    status: 'approved',
    amount: 200,
  });
  const advisory = advisoryDeductionFor(advance);
  assert.equal(advisory.status, 'pending');
  assert.equal(advisory.source, 'advance');
  const base = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 450,
    deductions: [],
  });
  const withAdvisory = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 450,
    deductions: [advisory],
  });
  assert.equal(withAdvisory.netPayroll, base.netPayroll);
  assert.equal(withAdvisory.advisoryDeductions.length, 1);
  // Company-borne, pending, and unsupported categories never create one.
  assert.equal(advisoryDeductionFor(exp({ status: 'approved' })), null);
  assert.equal(
    advisoryDeductionFor(
      exp({ category: 'advance', bearer: 'driver', status: 'pending' }),
    ),
    null,
  );
  assert.equal(
    advisoryDeductionFor(
      exp({ category: 'fuel', bearer: 'driver', status: 'approved' }),
    ),
    null,
  );
  const maint = advisoryDeductionFor(
    exp({ category: 'maintenance', bearer: 'driver', status: 'paid' }),
  );
  assert.equal(maint.source, 'maintenance');
  assert.equal(maint.status, 'pending');
});

test('expense totals: counted = approved+paid only, grouped sums reconcile', () => {
  const rows = [
    exp({ id: 'a', amount: 100, status: 'paid', category: 'fuel' }),
    exp({ id: 'b', amount: 50, status: 'approved', category: 'fuel' }),
    exp({ id: 'c', amount: 999, status: 'pending', category: 'rent' }),
    exp({ id: 'd', amount: 888, status: 'rejected', category: 'rent' }),
    exp({
      id: 'e',
      amount: 70,
      status: 'paid',
      category: 'insurance',
      date: '2026-11-05',
      vehicleId: 'veh-002',
      platform: 'ninja',
    }),
  ];
  const t = expenseTotals(rows);
  assert.equal(t.countedTotal, 220);
  assert.equal(t.pendingTotal, 999);
  assert.equal(
    t.byCategory.reduce((s, r) => s + r.total, 0),
    t.countedTotal,
  );
  assert.equal(
    t.byMonth.reduce((s, r) => s + r.total, 0),
    t.countedTotal,
  );
  assert.equal(t.byCategory.find((r) => r.key === 'fuel').total, 150);
  assert.equal(filterExpenses(rows, { category: 'fuel' }).length, 2);
  assert.equal(filterExpenses(rows, { month: '2026-11' }).length, 1);
  assert.equal(filterExpenses(rows, { platform: 'ninja' }).length, 1);
  assert.equal(filterExpenses(rows, { vehicleId: 'veh-002' }).length, 1);
  assert.equal(filterExpenses(rows, { status: 'pending' }).length, 1);
});

test('maintenance due: overdue/upcoming/ok by date and km', () => {
  const rec = { nextServiceDate: '2026-12-20', nextServiceKm: 90000 };
  assert.equal(maintenanceDue(rec, '2026-12-29', 80000).state, 'overdue');
  assert.equal(maintenanceDue(rec, '2026-12-10', 90500).state, 'overdue');
  assert.equal(maintenanceDue(rec, '2026-12-10', 89500).state, 'upcoming');
  assert.equal(maintenanceDue(rec, '2026-12-15', 80000).state, 'upcoming');
  assert.equal(maintenanceDue(rec, '2026-11-01', 80000).state, 'ok');
  assert.equal(
    maintenanceDue(
      { nextServiceDate: null, nextServiceKm: null },
      '2026-12-29',
      80000,
    ).state,
    'none',
  );
  assert.equal(maintenanceDue(rec, '2026-12-10', 89500).kmLeft, 500);
});

test('complete maintenance auto-logs a pending expense; guards hold', () => {
  const seed = seedFinance('2026-12-29');
  const open = seed.maintenance.find((m) => m.id === 'mnt-003');
  assert.equal(
    completeMaintenance(
      open,
      { date: '2026-12-29', cost: 1850, odometerKm: 196730 },
      'accountant',
    ).ok,
    false,
  );
  const done = completeMaintenance(
    open,
    { date: '2026-12-29', cost: 1850, odometerKm: 196730 },
    'supervisor',
  );
  assert.equal(done.ok, true);
  assert.equal(done.record.status, 'completed');
  assert.equal(done.expense.category, 'maintenance');
  assert.equal(done.expense.status, 'pending'); // finance still approves
  assert.equal(done.expense.bearer, 'company');
  assert.equal(done.record.expenseId, done.expense.id);
  // Completing twice is invalid.
  assert.equal(
    completeMaintenance(
      done.record,
      { date: '2026-12-30', cost: 1, odometerKm: 1 },
      'admin',
    ).ok,
    false,
  );
});

test('maintenance cost by vehicle + next service record', () => {
  const seed = seedFinance('2026-12-29');
  const byVehicle = maintenanceCostByVehicle(seed.maintenance);
  assert.equal(byVehicle.find((r) => r.vehicleId === 'veh-001').total, 450);
  assert.equal(nextServiceRecord(seed.maintenance, 'veh-001').id, 'mnt-001');
  assert.equal(nextServiceRecord(seed.maintenance, 'veh-008'), null);
});

test('platform aggregation: drivers/orders/expenses; rates REQUIRED by default', () => {
  const seed = seedFinance('2026-12-29');
  const drivers = [
    {
      platform: 'hungerstation',
      status: 'active',
      ordersThisMonth: 512,
      category: 'sponsored_t1',
    },
    {
      platform: 'hungerstation',
      status: 'active',
      ordersThisMonth: 430,
      category: 'freelancer',
    },
    {
      platform: 'jahez',
      status: 'on_leave',
      ordersThisMonth: 120,
      category: 'freelancer',
    },
  ];
  const rows = platformSummaries(drivers, seed.expenses, seed.platformSettings);
  assert.equal(rows.length, 4);
  const hs = rows.find((r) => r.code === 'hungerstation');
  assert.equal(hs.drivers, 2);
  assert.equal(hs.activeDrivers, 2);
  assert.equal(hs.orders, 942);
  assert.equal(hs.avgOrdersPerActive, 471);
  // No invented rates: estimate is null until configured.
  assert.equal(hs.settings.ratePerDriverSar, null);
  assert.equal(hs.estimatedCycleValue, null);
  const configured = platformSummaries(drivers, seed.expenses, [
    {
      code: 'hungerstation',
      ratePerDriverSar: 1000,
      commissionPercent: null,
      billingCycle: 'monthly',
    },
  ]).find((r) => r.code === 'hungerstation');
  assert.equal(configured.estimatedCycleValue, 2000);
});

test('seed shape: categories/statuses/platforms present, deterministic', () => {
  const a = seedFinance('2026-12-29');
  const b = seedFinance('2026-12-29');
  assert.deepEqual(a, b);
  assert.ok(a.expenses.length >= 12);
  assert.ok(a.maintenance.some((m) => m.status === 'in_progress'));
  assert.ok(a.maintenance.some((m) => m.status === 'scheduled'));
  assert.ok(a.expenses.some((e) => e.status === 'pending'));
  assert.equal(a.platformSettings.length, 4);
  assert.ok(a.platformSettings.every((s) => s.ratePerDriverSar === null));
  // Seed contains an overdue and an upcoming next-service marker.
  const states = a.maintenance.map(
    (m) => maintenanceDue(m, '2026-12-29', m.odometerKm).state,
  );
  assert.ok(states.includes('overdue'));
  assert.ok(states.includes('upcoming'));
});

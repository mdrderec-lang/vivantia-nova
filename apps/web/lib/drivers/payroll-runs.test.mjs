/**
 * Phase 4 payroll runs / payslips / reports logic tests.
 * Run: node --test apps/web/lib/drivers/payroll-runs.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calculateDriverPayroll } from './payroll-engine.ts';
import {
  aggregateByCategory,
  aggregateByMonth,
  aggregateByPlatform,
  buildPayslip,
  buildRunLine,
  calculateRun,
  canApproveRun,
  createRun,
  deductionTotalsBySource,
  isLocked,
  replaceRunLines,
  seedDemoRuns,
  transitionRun,
} from './payroll-runs.ts';

const input = (over = {}) => ({
  driverId: 'drv-x',
  code: 'VN-DRV-099',
  nameAr: 'سائق تجريبي',
  nameEn: 'Demo Driver',
  category: 'sponsored_t1',
  platform: 'hungerstation',
  orders: 500,
  deductions: [],
  rule: { minimumNetFloor: 500 },
  attendance: { present: 24, absent: 1, late: 2, rate: 96 },
  vehiclePlate: 'ق ص م ١٢٣٤',
  supervisorAr: 'مشرف تجريبي',
  supervisorEn: 'Demo Supervisor',
  joinDate: '2026-01-05',
  iqamaMasked: '2••••••101',
  ibanMasked: 'SA00 •••••• •••••• 0101',
  ...over,
});

const ded = (over = {}) => ({
  id: 'd1',
  source: 'violations',
  amount: 150,
  reason: 'Approved violation (demo)',
  status: 'approved',
  sourceRecordId: 'vio-001',
  ...over,
});

function draftRun(period = '2026-12') {
  const r = createRun([], period, 'accountant', 'Acc', `${period}-01T09:00:00`);
  assert.equal(r.ok, true);
  return r.run;
}

function calculatedRun(inputs = [input()], period = '2026-12') {
  const r = calculateRun(
    draftRun(period),
    inputs,
    calculateDriverPayroll,
    'accountant',
    'Acc',
    `${period}-15T10:00:00`,
  );
  assert.equal(r.ok, true);
  return r.run;
}

test('T1 above target line: 2000 + 50×9 bonus, net 2450', () => {
  const line = buildRunLine(input({ orders: 500 }), calculateDriverPayroll);
  assert.equal(line.baseAmount, 2000);
  assert.equal(line.ordersBonus, 450);
  assert.equal(line.ordersDeduction, 0);
  assert.equal(line.netPayroll, 2450);
  assert.equal(line.targetOrders, 450);
});

test('T1 below target line: 2000 - 52×7, approved deduction subtracted', () => {
  const line = buildRunLine(
    input({ orders: 398, deductions: [ded()] }),
    calculateDriverPayroll,
  );
  assert.equal(line.ordersDeduction, 364);
  assert.equal(line.otherDeductionsTotal, 150);
  assert.equal(line.netPayroll, 2000 - 364 - 150);
});

test('T2 below threshold: single 1700 car-rent only, no per-order term', () => {
  const line = buildRunLine(
    input({ category: 'sponsored_t2', orders: 362 }),
    calculateDriverPayroll,
  );
  assert.equal(line.baseAmount, 3200);
  assert.equal(line.packageDeduction, 1700);
  assert.equal(line.ordersDeduction, 0);
  assert.equal(line.netPayroll, 1500);
  assert.equal(line.targetOrders, 400);
});

test('T2 at threshold: no rent deduction', () => {
  const line = buildRunLine(
    input({ category: 'sponsored_t2', orders: 400 }),
    calculateDriverPayroll,
  );
  assert.equal(line.packageDeduction, 0);
  assert.equal(line.netPayroll, 3200);
});

test('freelancer line uses configurable rule; advance subset tracked', () => {
  const line = buildRunLine(
    input({
      category: 'freelancer',
      orders: 430,
      deductions: [ded({ id: 'adv', source: 'advance', amount: 200 })],
      rule: {
        freelancer: {
          payType: 'hybrid',
          baseAmount: 1200,
          perOrderRate: 4,
          targetOrders: 350,
          extraOrderRate: 6,
          bonusCap: 900,
          minimumNetFloor: 500,
          apply: {
            violations: true,
            penalties: true,
            vehicle_damage: true,
            maintenance: false,
            advance: true,
            absence: true,
            misc: true,
          },
          petrolResponsibility: 'driver',
          accommodationIncluded: false,
          vehicleProvided: false,
        },
      },
    }),
    calculateDriverPayroll,
  );
  // 1200 + 430×4 = 2920 base; bonus min(80×6, 900) = 480; -200 advance.
  assert.equal(line.baseAmount, 2920);
  assert.equal(line.ordersBonus, 480);
  assert.equal(line.advancesTotal, 200);
  assert.equal(line.netPayroll, 2920 + 480 - 200);
});

test('pending deductions are advisory only in run lines', () => {
  const line = buildRunLine(
    input({ deductions: [ded({ status: 'pending', amount: 300 })] }),
    calculateDriverPayroll,
  );
  assert.equal(line.advisoryTotal, 300);
  assert.equal(line.otherDeductionsTotal, 0);
  assert.equal(line.netPayroll, 2450);
});

test('workflow: draft -> calculated -> pending -> approved -> paid', () => {
  let run = calculatedRun();
  assert.equal(run.status, 'calculated');
  let r = transitionRun(
    run,
    'submit',
    'accountant',
    'Acc',
    '2026-12-16T09:00:00',
  );
  assert.equal(r.ok, true);
  run = r.run;
  assert.equal(run.status, 'pending_approval');
  r = transitionRun(
    run,
    'approve',
    'general_manager',
    'GM',
    '2026-12-17T09:00:00',
  );
  assert.equal(r.ok, true);
  run = r.run;
  assert.equal(run.status, 'approved');
  assert.equal(isLocked(run), true);
  r = transitionRun(run, 'mark_paid', 'admin', 'Admin', '2026-12-18T09:00:00');
  assert.equal(r.ok, true);
  assert.equal(r.run.status, 'paid');
  assert.equal(r.run.history.length, 5); // create, calculate, submit, approve, pay
});

test('role gating: GM/Admin can approve (founder decision 2026-12-31), Accountant/Supervisor cannot; Supervisor cannot calculate', () => {
  assert.equal(canApproveRun('general_manager'), true);
  assert.equal(canApproveRun('admin'), true);
  assert.equal(canApproveRun('accountant'), false);
  assert.equal(canApproveRun('supervisor'), false);
  const pending = transitionRun(
    calculatedRun(),
    'submit',
    'accountant',
    'Acc',
    '2026-12-16T09:00:00',
  ).run;
  for (const role of ['accountant', 'supervisor']) {
    const r = transitionRun(
      pending,
      'approve',
      role,
      'X',
      '2026-12-17T09:00:00',
    );
    assert.deepEqual(r, { ok: false, error: 'forbidden_role' });
  }
  const adminApproved = transitionRun(
    pending,
    'approve',
    'admin',
    'Admin',
    '2026-12-17T10:00:00',
  );
  assert.equal(adminApproved.ok, true);
  assert.equal(adminApproved.run.status, 'approved');
  assert.equal(adminApproved.run.approvedBy, 'Admin');
  // Admin-approved run is locked like a GM-approved one.
  assert.deepEqual(
    calculateRun(
      adminApproved.run,
      [input()],
      calculateDriverPayroll,
      'admin',
      'Admin',
      '2026-12-18T09:00:00',
    ),
    { ok: false, error: 'locked' },
  );
  const supCalc = calculateRun(
    draftRun(),
    [input()],
    calculateDriverPayroll,
    'supervisor',
    'Sup',
    '2026-12-15T10:00:00',
  );
  assert.deepEqual(supCalc, { ok: false, error: 'forbidden_role' });
  // Accountant cannot mark paid either.
  const approved = transitionRun(
    pending,
    'approve',
    'general_manager',
    'GM',
    '2026-12-17T09:00:00',
  ).run;
  assert.deepEqual(
    transitionRun(
      approved,
      'mark_paid',
      'accountant',
      'Acc',
      '2026-12-18T09:00:00',
    ),
    { ok: false, error: 'forbidden_role' },
  );
});

test('invalid transitions rejected (approve before submit, pay before approve)', () => {
  const run = calculatedRun();
  assert.deepEqual(
    transitionRun(
      run,
      'approve',
      'general_manager',
      'GM',
      '2026-12-17T09:00:00',
    ),
    { ok: false, error: 'invalid_transition' },
  );
  assert.deepEqual(
    transitionRun(
      run,
      'mark_paid',
      'general_manager',
      'GM',
      '2026-12-17T09:00:00',
    ),
    { ok: false, error: 'invalid_transition' },
  );
});

test('locked immutability: approved/paid runs reject recalc and line replacement', () => {
  const pending = transitionRun(
    calculatedRun(),
    'submit',
    'accountant',
    'Acc',
    '2026-12-16T09:00:00',
  ).run;
  const approved = transitionRun(
    pending,
    'approve',
    'general_manager',
    'GM',
    '2026-12-17T09:00:00',
  ).run;
  assert.deepEqual(
    calculateRun(
      approved,
      [input({ orders: 900 })],
      calculateDriverPayroll,
      'admin',
      'A',
      '2026-12-19T09:00:00',
    ),
    { ok: false, error: 'locked' },
  );
  assert.deepEqual(replaceRunLines(approved, []), {
    ok: false,
    error: 'locked',
  });
  const paid = transitionRun(
    approved,
    'mark_paid',
    'general_manager',
    'GM',
    '2026-12-18T09:00:00',
  ).run;
  assert.deepEqual(replaceRunLines(paid, []), { ok: false, error: 'locked' });
});

test('recalculation pre-approval changes totals; pending returns to calculated', () => {
  const run = calculatedRun([input({ orders: 500 })]);
  assert.equal(run.totals.netPayroll, 2450);
  const pending = transitionRun(
    run,
    'submit',
    'accountant',
    'Acc',
    '2026-12-16T09:00:00',
  ).run;
  const recalculated = calculateRun(
    pending,
    [input({ orders: 450 })],
    calculateDriverPayroll,
    'accountant',
    'Acc',
    '2026-12-16T11:00:00',
  );
  assert.equal(recalculated.ok, true);
  assert.equal(recalculated.run.status, 'calculated');
  assert.equal(recalculated.run.totals.netPayroll, 2000);
  assert.equal(recalculated.run.submittedBy, undefined);
});

test('duplicate period and invalid period guards', () => {
  const existing = [draftRun('2026-12')];
  assert.deepEqual(
    createRun(existing, '2026-12', 'admin', 'A', '2026-12-01T09:00:00'),
    { ok: false, error: 'duplicate_period' },
  );
  assert.deepEqual(
    createRun([], '2026-13', 'admin', 'A', '2026-12-01T09:00:00'),
    { ok: false, error: 'invalid_period' },
  );
  assert.deepEqual(
    createRun([], '2027-01', 'supervisor', 'S', '2027-01-01T09:00:00'),
    { ok: false, error: 'forbidden_role' },
  );
});

test('payslip totals equal engine/run line totals (incl. floor case)', () => {
  const inputs = [
    input({
      deductions: [ded(), ded({ id: 'adv', source: 'advance', amount: 200 })],
    }),
    // Suspended T1, 0 orders, big penalty -> floor 500 applies.
    input({
      driverId: 'drv-y',
      code: 'VN-DRV-100',
      orders: 0,
      deductions: [ded({ id: 'pen', source: 'penalties', amount: 500 })],
    }),
  ];
  const run = calculatedRun(inputs);
  for (const line of run.lines) {
    const engine = calculateDriverPayroll({
      category: line.category,
      ordersAchieved: line.orders,
      deductions: inputs.find((i) => i.driverId === line.driverId).deductions,
      rule: { minimumNetFloor: 500 },
    });
    const slip = buildPayslip(run, line);
    assert.equal(slip.netPayable, engine.netPayroll);
    assert.equal(slip.netPayable, line.netPayroll);
    assert.equal(
      slip.totalEarnings - slip.totalDeductions,
      slip.netPayable,
      'printed payslip arithmetic reconciles',
    );
    assert.equal(slip.docNumber, `PAY-202612-${line.code}`);
  }
  const floorSlip = buildPayslip(run, run.lines[1]);
  assert.equal(floorSlip.netPayable, 500);
  assert.ok(floorSlip.earnings.some((l) => l.key === 'floor_adjustment'));
  const refSlip = buildPayslip(run, run.lines[0]);
  assert.ok(refSlip.deductions.some((l) => l.reference === 'vio-001'));
});

test('aggregates by category/platform sum to run total; by-month rows', () => {
  const inputs = [
    input({ driverId: 'a', platform: 'jahez' }),
    input({
      driverId: 'b',
      category: 'sponsored_t2',
      platform: 'ninja',
      orders: 362,
    }),
    input({
      driverId: 'c',
      category: 'freelancer',
      platform: 'jahez',
      orders: 300,
      rule: undefined,
    }),
  ];
  const run = calculatedRun(inputs);
  for (const rows of [
    aggregateByCategory(run.lines),
    aggregateByPlatform(run.lines),
  ]) {
    assert.equal(
      rows.reduce((s, r) => s + r.netPayroll, 0),
      run.totals.netPayroll,
    );
    assert.equal(
      rows.reduce((s, r) => s + r.drivers, 0),
      3,
    );
  }
  const months = aggregateByMonth([run, draftRun('2026-11')]);
  assert.deepEqual(
    months.map((m) => m.period),
    ['2026-11', '2026-12'],
  );
  const dedTotals = deductionTotalsBySource(run.lines);
  assert.ok(
    dedTotals.some((r) => r.source === 'car_rent_t2' && r.amount === 1700),
  );
});

test('seed: prior run paid+locked, current calculated, deterministic', () => {
  const runs = seedDemoRuns(
    '2026-12',
    [input({ orders: 498 })],
    [input({ orders: 512 })],
    calculateDriverPayroll,
  );
  assert.equal(runs.length, 2);
  assert.equal(runs[0].period, '2026-11');
  assert.equal(runs[0].status, 'paid');
  assert.equal(isLocked(runs[0]), true);
  assert.equal(runs[1].period, '2026-12');
  assert.equal(runs[1].status, 'calculated');
  assert.equal(runs[1].lines[0].netPayroll, 2000 + 62 * 9);
});

/**
 * Phase 12 analytics & forecasting tests: period math, orders trend,
 * attainment buckets, payroll cost, cost trend, operational rates,
 * linear projection + what-if with the exact payroll engine, RBAC gating
 * and RBAC-safe CSV (Supervisor export has no finance rows).
 * Run: node --test apps/web/lib/drivers/analytics.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  analyticsCsv,
  attendanceAnalytics,
  buildAnalytics,
  canViewAnalyticsFinance,
  canViewAnalyticsOperations,
  costTrend,
  documentCompliance,
  forecastMonthEnd,
  ordersTrend,
  payrollCostByType,
  periodsForRange,
  shiftPeriod,
  targetAttainment,
  vehicleUtilization,
} from './analytics.ts';
import { calculateDriverPayroll } from './payroll-engine.ts';

const driver = (partial) => ({
  id: 'drv-x',
  code: 'VN-X',
  nameAr: 'سائق تجريبي',
  nameEn: 'Demo Driver',
  category: 'sponsored_t1',
  platform: 'hungerstation',
  status: 'active',
  ordersThisMonth: 0,
  activeDays: 0,
  deductions: [],
  ...partial,
});

const run = (period, lines) => ({
  id: `run-${period}`,
  period,
  status: 'paid',
  lines,
  totals: {
    drivers: lines.length,
    orders: 0,
    grossEarnings: 0,
    totalDeductions: 0,
    netPayroll: 0,
  },
  createdBy: 'demo',
  createdAt: `${period}-01T00:00:00`,
  history: [],
});

const line = (partial) => ({
  driverId: 'drv-1',
  category: 'sponsored_t1',
  platform: 'hungerstation',
  orders: 0,
  grossEarnings: 0,
  totalDeductions: 0,
  netPayroll: 0,
  ...partial,
});

test('period math: month and quarter ranges across year boundary', () => {
  assert.deepEqual(periodsForRange('2027-01-01', 'month'), ['2027-01']);
  assert.deepEqual(periodsForRange('2027-01-01', 'quarter'), [
    '2026-11',
    '2026-12',
    '2027-01',
  ]);
  assert.equal(shiftPeriod('2026-12', 1), '2027-01');
  assert.equal(shiftPeriod('2027-01', -2), '2026-11');
});

test('orders trend: current from live drivers, prior from runs, missing = no data', () => {
  const drivers = [
    driver({ id: 'a', platform: 'jahez', ordersThisMonth: 100 }),
    driver({ id: 'b', platform: 'jahez', ordersThisMonth: 50 }),
    driver({
      id: 'c',
      platform: 'ninja',
      ordersThisMonth: 999,
      status: 'archived',
    }),
  ];
  const runs = [
    run('2026-12', [
      line({ platform: 'keeta', orders: 300 }),
      line({ driverId: 'drv-2', platform: 'keeta', orders: 200 }),
    ]),
  ];
  const trend = ordersTrend(
    drivers,
    runs,
    ['2026-11', '2026-12', '2027-01'],
    '2027-01-15',
  );
  assert.equal(trend[0].hasData, false);
  assert.equal(trend[0].total, 0);
  assert.equal(trend[1].byPlatform.keeta, 500);
  assert.equal(trend[2].byPlatform.jahez, 150);
  assert.equal(trend[2].total, 150); // archived excluded
});

test('target attainment buckets use exact T1/T2/freelancer targets', () => {
  const drivers = [
    driver({ id: 'a', ordersThisMonth: 450 }), // T1 100%
    driver({ id: 'b', ordersThisMonth: 225 }), // T1 50%
    driver({ id: 'c', category: 'sponsored_t2', ordersThisMonth: 440 }), // 110%
    driver({
      id: 'd',
      category: 'freelancer',
      ordersThisMonth: 100,
      freelancerRule: { targetOrders: 200 },
    }), // 50%
    driver({ id: 'e', category: 'freelancer', ordersThisMonth: 100 }), // no target
  ];
  const a = targetAttainment(drivers);
  assert.equal(a.measured, 4);
  assert.equal(a.excludedNoTarget, 1);
  assert.equal(a.atOrAboveTarget, 2);
  assert.equal(a.buckets.find((b) => b.key === 'lt70').count, 2);
  assert.equal(a.buckets.find((b) => b.key === '100_109').count, 1);
  assert.equal(a.buckets.find((b) => b.key === 'gte110').count, 1);
});

test('payroll cost by type sums run lines inside selected periods only', () => {
  const runs = [
    run('2026-12', [
      line({
        orders: 500,
        grossEarnings: 2450,
        totalDeductions: 0,
        netPayroll: 2450,
      }),
      line({
        driverId: 'drv-2',
        category: 'sponsored_t2',
        orders: 380,
        grossEarnings: 3200,
        totalDeductions: 1700,
        netPayroll: 1500,
      }),
    ]),
    run('2026-10', [line({ orders: 999, netPayroll: 9999 })]),
  ];
  const slices = payrollCostByType(runs, ['2026-12']);
  const t1 = slices.find((s) => s.category === 'sponsored_t1');
  const t2 = slices.find((s) => s.category === 'sponsored_t2');
  assert.equal(t1.net, 2450);
  assert.equal(t1.drivers, 1);
  assert.equal(t2.net, 1500);
  assert.equal(t2.deductions, 1700);
});

test('cost trend counts approved/paid expenses; maintenance is a separate series', () => {
  const expenses = [
    { date: '2026-12-03', amount: 300, status: 'paid' },
    { date: '2026-12-04', amount: 200, status: 'approved' },
    { date: '2026-12-05', amount: 999, status: 'pending' },
    { date: '2026-12-06', amount: 888, status: 'rejected' },
  ];
  const maintenance = [
    { status: 'completed', completedDate: '2026-12-10', cost: 450 },
    { status: 'scheduled', completedDate: null, cost: 700 },
  ];
  const [point] = costTrend(expenses, maintenance, ['2026-12']);
  assert.equal(point.expenses, 500);
  assert.equal(point.maintenance, 450);
});

test('operational rates: attendance, documents, vehicles', () => {
  const att = attendanceAnalytics(
    [
      { driverId: 'a', date: '2027-01-01', status: 'present' },
      { driverId: 'a', date: '2027-01-02', status: 'late' },
      { driverId: 'a', date: '2027-01-03', status: 'absent' },
      { driverId: 'a', date: '2027-01-04', status: 'holiday' },
      { driverId: 'a', date: '2026-11-04', status: 'absent' },
    ],
    ['2027-01'],
  );
  assert.equal(att.scheduled, 3);
  assert.equal(att.rate, 67);

  const docs = documentCompliance([
    { status: 'valid' },
    { status: 'valid' },
    { status: 'expiring' },
    { status: 'expired' },
    { status: 'required' },
  ]);
  assert.equal(docs.compliancePercent, 60);

  const vehicles = vehicleUtilization([
    { status: 'assigned' },
    { status: 'assigned' },
    { status: 'available' },
    { status: 'retired' },
  ]);
  assert.equal(vehicles.utilizationPercent, 67);
});

test('forecast: linear pace projection with exact T1 engine math', () => {
  // 2027-01-16: elapsed 16, remaining 15, pace 240/16 = 15/day.
  // Projected = 240 + 225 = 465 orders. T1 net = 2000 + 15*9 = 2135.
  const drivers = [driver({ id: 'a', ordersThisMonth: 240, activeDays: 16 })];
  const f = forecastMonthEnd({
    drivers,
    today: '2027-01-16',
    whatIfPercent: 0,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });
  assert.equal(f.elapsedDays, 16);
  assert.equal(f.remainingDays, 15);
  assert.equal(f.drivers[0].pacePerDay, 15);
  assert.equal(f.drivers[0].projectedOrders, 465);
  assert.equal(f.drivers[0].projectedNet, 2135);
  assert.equal(f.drivers[0].onTrack, true);
  assert.equal(f.totalProjectedNet, 2135);
});

test('forecast: T2 below threshold keeps single 1700 car-rent deduction', () => {
  // Elapsed 10 of 31, orders 100 → pace 10, projected 100 + 210 = 310 < 400.
  // T2 net = 3200 − 1700 = 1500 (never per-order).
  const drivers = [
    driver({
      id: 'a',
      category: 'sponsored_t2',
      ordersThisMonth: 100,
      activeDays: 10,
    }),
  ];
  const f = forecastMonthEnd({
    drivers,
    today: '2027-01-10',
    whatIfPercent: 0,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });
  assert.equal(f.drivers[0].projectedOrders, 310);
  assert.equal(f.drivers[0].projectedNet, 1500);
  assert.equal(f.drivers[0].onTrack, false);
});

test('forecast: what-if slider scales projected orders and payroll', () => {
  const drivers = [driver({ id: 'a', ordersThisMonth: 240, activeDays: 16 })];
  const f = forecastMonthEnd({
    drivers,
    today: '2027-01-16',
    whatIfPercent: 20,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });
  // 465 * 1.2 = 558 orders; T1 net = 2000 + 108*9 = 2972.
  assert.equal(f.drivers[0].whatIfOrders, 558);
  assert.equal(f.drivers[0].whatIfNet, 2972);
  assert.ok(f.totalWhatIfNet > f.totalProjectedNet);

  const down = forecastMonthEnd({
    drivers,
    today: '2027-01-16',
    whatIfPercent: -50,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });
  assert.equal(down.drivers[0].whatIfOrders, 233); // round(465 * 0.5)
  // 2000 − (450−233)*7 = 2000 − 1519 = 481.
  assert.equal(down.drivers[0].whatIfNet, 481);
});

test('forecast: month-end day projects to actuals; archived excluded', () => {
  const drivers = [
    driver({ id: 'a', ordersThisMonth: 450 }),
    driver({ id: 'b', ordersThisMonth: 999, status: 'archived' }),
  ];
  const f = forecastMonthEnd({
    drivers,
    today: '2027-01-31',
    whatIfPercent: 0,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });
  assert.equal(f.remainingDays, 0);
  assert.equal(f.drivers.length, 1);
  assert.equal(f.drivers[0].projectedOrders, 450);
  assert.equal(f.drivers[0].projectedNet, 2000);
});

test('RBAC: supervisor operational only, accountant finance, GM/Admin all', () => {
  assert.equal(canViewAnalyticsFinance('supervisor'), false);
  assert.equal(canViewAnalyticsFinance('accountant'), true);
  assert.equal(canViewAnalyticsFinance('admin'), true);
  assert.equal(canViewAnalyticsFinance('general_manager'), true);
  assert.equal(canViewAnalyticsOperations('supervisor'), true);
  assert.equal(canViewAnalyticsOperations('accountant'), false);
  assert.equal(canViewAnalyticsOperations('general_manager'), true);
});

test('CSV export is RBAC-safe: supervisor file has no finance rows', () => {
  const summary = buildAnalytics({
    drivers: [driver({ id: 'a', ordersThisMonth: 240 })],
    runs: [
      run('2026-12', [
        line({ orders: 500, grossEarnings: 2450, netPayroll: 2450 }),
      ]),
    ],
    expenses: [{ date: '2026-12-03', amount: 300, status: 'paid' }],
    maintenance: [],
    attendance: [{ driverId: 'a', date: '2027-01-01', status: 'present' }],
    documents: [{ status: 'valid' }],
    vehicles: [{ status: 'assigned' }],
    today: '2027-01-16',
    range: 'quarter',
  });
  const forecast = forecastMonthEnd({
    drivers: [driver({ id: 'a', ordersThisMonth: 240 })],
    today: '2027-01-16',
    whatIfPercent: 10,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });

  const supervisorCsv = analyticsCsv(summary, forecast, 'supervisor');
  assert.match(supervisorCsv, /DEMO DATA/);
  assert.match(supervisorCsv, /orders_trend/);
  assert.doesNotMatch(supervisorCsv, /payroll_cost_by_type/);
  assert.doesNotMatch(supervisorCsv, /cost_trend_sar/);
  assert.doesNotMatch(supervisorCsv, /2450/);

  const accountantCsv = analyticsCsv(summary, forecast, 'accountant');
  assert.match(accountantCsv, /payroll_cost_by_type_sar/);
  assert.doesNotMatch(accountantCsv, /orders_trend/);

  const gmCsv = analyticsCsv(summary, forecast, 'general_manager');
  assert.match(gmCsv, /orders_trend/);
  assert.match(gmCsv, /payroll_cost_by_type_sar/);
  assert.match(gmCsv, /forecast_payroll/);
});

test('forecast: pace basis is active days, sane on calendar day 1', () => {
  // Demo seed shape: 512 orders over 24 active days, opened on Jan 1.
  // Pace 21.3/day x 31 days = 661 projected (not 512 x 31).
  const drivers = [driver({ id: 'a', ordersThisMonth: 512, activeDays: 24 })];
  const f = forecastMonthEnd({
    drivers,
    today: '2027-01-01',
    whatIfPercent: 0,
    engine: calculateDriverPayroll,
    ruleFor: () => ({}),
  });
  assert.equal(f.drivers[0].paceBasisDays, 24);
  assert.equal(f.drivers[0].projectedOrders, 661);
});

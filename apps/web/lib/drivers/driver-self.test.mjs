/**
 * Phase 10 driver self-service logic tests: isolation selectors, own
 * payslip/estimate reconciliation with the payroll engine, check-in
 * state transitions, request inbox RBAC.
 * Run: node --test apps/web/lib/drivers/driver-self.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  checkTransition,
  createDriverRequest,
  estimateOwnPay,
  isPlausiblePhone,
  latestOwnPayslip,
  maskOwnIban,
  ownAlerts,
  ownAttendance,
  ownDriver,
  ownRequests,
  ownVehicle,
  ownViolations,
  requestsForAdmin,
  targetFor,
  targetProgress,
  todayCheckState,
} from './driver-self.ts';
import { calculateDriverPayroll } from './payroll-engine.ts';
import { buildPayslip, buildRunLine } from './payroll-runs.ts';

const drivers = [
  {
    id: 'drv-001',
    code: 'VN-DRV-001',
    category: 'sponsored_t1',
    ordersThisMonth: 512,
    deductions: [
      {
        id: 'd1',
        source: 'violations',
        amount: 150,
        reason: 'demo',
        status: 'approved',
      },
      {
        id: 'd2',
        source: 'violations',
        amount: 300,
        reason: 'demo',
        status: 'pending',
      },
    ],
  },
  {
    id: 'drv-002',
    code: 'VN-DRV-002',
    category: 'sponsored_t2',
    ordersThisMonth: 350,
    deductions: [],
  },
];

const attendance = [
  {
    id: 'a1',
    driverId: 'drv-001',
    date: '2026-12-30',
    status: 'present',
    checkIn: '07:50',
    checkOut: '18:00',
  },
  {
    id: 'a2',
    driverId: 'drv-002',
    date: '2026-12-30',
    status: 'absent',
    checkIn: null,
    checkOut: null,
    unexcused: true,
  },
  {
    id: 'a3',
    driverId: 'drv-001',
    date: '2026-12-31',
    status: 'present',
    checkIn: '07:51',
    checkOut: '18:01',
  },
];
const violations = [
  {
    id: 'v1',
    driverId: 'drv-001',
    date: '2026-12-10',
    amount: 150,
    status: 'approved',
  },
  {
    id: 'v2',
    driverId: 'drv-002',
    date: '2026-12-11',
    amount: 999,
    status: 'pending',
  },
];
const vehicles = [
  { id: 'veh-1', driverId: 'drv-001', plateEn: 'AAA 1111' },
  { id: 'veh-2', driverId: 'drv-002', plateEn: 'BBB 2222' },
  { id: 'veh-3', driverId: null, plateEn: 'CCC 3333' },
];

test('isolation: selectors return only the signed-in driver records', () => {
  assert.equal(ownDriver(drivers, 'drv-001').code, 'VN-DRV-001');
  assert.equal(ownDriver(drivers, null), null);
  assert.equal(ownDriver(drivers, 'drv-999'), null);
  assert.deepEqual(
    ownAttendance(attendance, 'drv-001').map((r) => r.id),
    ['a3', 'a1'],
  );
  assert.deepEqual(
    ownViolations(violations, 'drv-001').map((v) => v.id),
    ['v1'],
  );
  assert.equal(ownVehicle(vehicles, 'drv-001').id, 'veh-1');
  assert.equal(ownVehicle(vehicles, 'drv-999'), null);
});

test('isolation: ownAlerts excludes other drivers, company, payroll totals', () => {
  const alerts = [
    { id: '1', kind: 'document_expiry', entityId: 'doc-drv-001-iqama' },
    { id: '2', kind: 'document_expiry', entityId: 'doc-drv-002-iqama' },
    { id: '3', kind: 'document_expiry', entityId: 'doc-company-cr' },
    { id: '4', kind: 'vehicle_expiry', entityId: 'veh-1' },
    { id: '5', kind: 'vehicle_expiry', entityId: 'veh-2' },
    { id: '6', kind: 'deduction_pending', entityId: 'drv-001' },
    { id: '7', kind: 'deduction_pending', entityId: 'drv-002' },
    { id: '8', kind: 'unexcused_absence', entityId: 'drv-002' },
    { id: '9', kind: 'payroll_pending_approval', entityId: 'run-1' },
    { id: '10', kind: 'expense_pending', entityId: 'exp-1' },
    { id: '11', kind: 'maintenance_due', entityId: 'mnt-1' },
  ];
  assert.deepEqual(
    ownAlerts(alerts, 'drv-001', 'veh-1').map((a) => a.id),
    ['1', '4', '6'],
  );
  // No assigned vehicle → no vehicle alerts leak.
  assert.deepEqual(
    ownAlerts(alerts, 'drv-001', null).map((a) => a.id),
    ['1', '6'],
  );
});

test('estimate matches payroll engine exactly (T1 bonus, advisory unsubtracted)', () => {
  const est = estimateOwnPay(drivers[0], undefined, calculateDriverPayroll);
  const direct = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 512,
    deductions: drivers[0].deductions,
  });
  assert.equal(est.netPayroll, direct.netPayroll);
  // 2000 + (512-450)*9 - 150 approved = 2408; pending 300 advisory only.
  assert.equal(est.netPayroll, 2408);
  assert.equal(est.advisoryDeductions.length, 1);
});

test('estimate T2 below threshold: car-rent deduction only', () => {
  const est = estimateOwnPay(drivers[1], undefined, calculateDriverPayroll);
  assert.equal(est.netPayroll, 3200 - 1700);
  assert.equal(est.ordersDeduction, 0);
});

test('target progress per category', () => {
  assert.equal(targetFor('sponsored_t1'), 450);
  assert.equal(targetFor('sponsored_t2'), 400);
  assert.deepEqual(targetProgress(512, 450), {
    orders: 512,
    target: 450,
    percent: 100,
    remaining: 0,
    reached: true,
  });
  assert.equal(targetProgress(225, 450).percent, 50);
  assert.equal(targetProgress(225, 450).remaining, 225);
  assert.equal(targetProgress(100, null).percent, null);
});

function runWith(period, status, inputs) {
  return {
    id: `run-${period}`,
    period,
    status,
    lines: inputs.map((i) => buildRunLine(i, calculateDriverPayroll)),
    totals: {
      drivers: inputs.length,
      orders: 0,
      grossEarnings: 0,
      totalDeductions: 0,
      netPayroll: 0,
    },
    createdBy: 'demo',
    createdAt: `${period}-01T00:00:00.000Z`,
    history: [],
  };
}
const lineInput = (driverId, code, orders) => ({
  driverId,
  code,
  nameAr: 'تجريبي',
  nameEn: 'Demo',
  category: 'sponsored_t1',
  platform: 'jahez',
  orders,
  deductions: [
    {
      id: 'x',
      source: 'advance',
      amount: 100,
      reason: 'demo',
      status: 'approved',
    },
  ],
  attendance: null,
  vehiclePlate: null,
  supervisorAr: 'مشرف',
  supervisorEn: 'Sup',
  joinDate: '2025-01-01',
  iqamaMasked: '2••••••101',
  ibanMasked: 'SA00 •••• 0101',
});

test('latest own payslip: approved preferred, totals reconcile, no other driver', () => {
  const runs = [
    runWith('2026-11', 'paid', [
      lineInput('drv-001', 'VN-DRV-001', 498),
      lineInput('drv-002', 'VN-DRV-002', 433),
    ]),
    runWith('2026-12', 'calculated', [
      lineInput('drv-001', 'VN-DRV-001', 512),
      lineInput('drv-002', 'VN-DRV-002', 350),
    ]),
  ];
  const own = latestOwnPayslip(runs, 'drv-001', buildPayslip);
  assert.equal(own.period, '2026-11'); // approved/paid beats newer calculated
  assert.equal(own.payslip.driverCode, 'VN-DRV-001');
  const engine = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 498,
    deductions: lineInput('drv-001', 'VN-DRV-001', 498).deductions,
  });
  assert.equal(own.payslip.netPayable, engine.netPayroll);
  assert.equal(
    own.payslip.totalEarnings - own.payslip.totalDeductions,
    own.payslip.netPayable,
  );
  assert.equal(latestOwnPayslip(runs, 'drv-999', buildPayslip), null);
  assert.equal(latestOwnPayslip([], 'drv-001', buildPayslip), null);
});

test('check-in/out state machine + isolation of other rows', () => {
  const date = '2026-12-31';
  // Seeded present row can be taken over by self check-in.
  const inRes = checkTransition(
    attendance,
    'drv-001',
    date,
    '08:05',
    'check_in',
  );
  assert.equal(inRes.ok, true);
  assert.equal(inRes.record.checkIn, '08:05');
  assert.equal(inRes.record.checkOut, null);
  assert.equal(inRes.record.selfService, true);

  const after = attendance.map((r) =>
    r.id === inRes.record.id ? inRes.record : r,
  );
  assert.equal(todayCheckState(after, 'drv-001', date), 'checked_in');
  // Double check-in blocked; other driver's row untouched by transitions.
  assert.deepEqual(
    checkTransition(after, 'drv-001', date, '08:06', 'check_in'),
    {
      ok: false,
      error: 'already_checked_in',
    },
  );
  const outRes = checkTransition(after, 'drv-001', date, '17:30', 'check_out');
  assert.equal(outRes.ok, true);
  assert.equal(outRes.record.checkOut, '17:30');
  const done = after.map((r) =>
    r.id === outRes.record.id ? outRes.record : r,
  );
  assert.equal(todayCheckState(done, 'drv-001', date), 'checked_out');
  assert.equal(
    checkTransition(done, 'drv-001', date, '18:00', 'check_in').ok,
    false,
  );
  assert.equal(
    checkTransition(done, 'drv-001', date, '18:00', 'check_out').ok,
    false,
  );
  assert.deepEqual(
    done.find((r) => r.id === 'a2'),
    attendance[1],
  );
});

test('check-in guards: checkout before check-in, leave day, fresh day', () => {
  assert.deepEqual(
    checkTransition([], 'drv-001', '2027-01-01', '08:00', 'check_out'),
    {
      ok: false,
      error: 'not_checked_in',
    },
  );
  const fresh = checkTransition(
    [],
    'drv-001',
    '2027-01-01',
    '08:00',
    'check_in',
  );
  assert.equal(fresh.ok, true);
  assert.equal(fresh.record.id, 'att-drv-001-2027-01-01');
  const leave = [
    {
      id: 'l1',
      driverId: 'drv-001',
      date: '2027-01-02',
      status: 'annual_leave',
      checkIn: null,
      checkOut: null,
    },
  ];
  assert.deepEqual(
    checkTransition(leave, 'drv-001', '2027-01-02', '08:00', 'check_in'),
    {
      ok: false,
      error: 'on_leave',
    },
  );
  assert.equal(todayCheckState(leave, 'drv-001', '2027-01-02'), 'on_leave');
});

test('requests: own list isolated, admin inbox GM/Admin only', () => {
  const req = createDriverRequest({
    id: 'req-1',
    driver: drivers[0],
    kind: 'document_renewal',
    documentId: 'iqama',
    titleAr: 'تجديد الإقامة',
    titleEn: 'Iqama renewal',
    detail: '  please  ',
    createdAt: '2026-12-31T10:00:00.000Z',
  });
  const other = createDriverRequest({
    id: 'req-2',
    driver: drivers[1],
    kind: 'contact_update',
    titleAr: 'تحديث الجوال',
    titleEn: 'Phone update',
    detail: '+966500000000',
    createdAt: '2026-12-31T11:00:00.000Z',
  });
  assert.equal(req.detail, 'please');
  assert.equal(req.status, 'open');
  assert.deepEqual(
    ownRequests([req, other], 'drv-001').map((r) => r.id),
    ['req-1'],
  );
  assert.equal(requestsForAdmin([req, other], 'admin').length, 2);
  assert.equal(requestsForAdmin([req, other], 'general_manager').length, 2);
  assert.equal(requestsForAdmin([req, other], 'supervisor').length, 0);
  assert.equal(requestsForAdmin([req, other], 'accountant').length, 0);
  assert.equal(requestsForAdmin([req, other], 'driver').length, 0);
});

test('masking + phone validation', () => {
  assert.equal(
    maskOwnIban('SA00 0000 0000 0000 0000 0101'),
    'SA00 •••• •••• 0101',
  );
  assert.equal(maskOwnIban('short'), '••••••');
  assert.equal(isPlausiblePhone('+966 5X XXX 0101'), false);
  assert.equal(isPlausiblePhone('+966500000101'), true);
  assert.equal(isPlausiblePhone('0500000101'), true);
  assert.equal(isPlausiblePhone('12345'), false);
});

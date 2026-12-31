/**
 * Phase 3 operations logic tests — zero new dependencies.
 * Run: node --test apps/web/lib/drivers/operations.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  attendanceHeatmap,
  DEMO_VEHICLES,
  seedAttendance,
  summarizeAttendance,
  vehicleExpiryRisk,
  warningLevel,
  warningLevelFor,
} from './operations.ts';

const rec = (driverId, date, status, unexcused) => ({
  id: `att-${driverId}-${date}`,
  driverId,
  date,
  status,
  checkIn: null,
  checkOut: null,
  unexcused,
});

test('warning level: 1st / 2nd / 3rd+ offense', () => {
  assert.equal(warningLevel(0), 1);
  assert.equal(warningLevel(1), 2);
  assert.equal(warningLevel(2), 3);
  assert.equal(warningLevel(9), 3);
});

test('warningLevelFor ignores rejected and later violations', () => {
  const vs = [
    {
      id: 'a',
      driverId: 'd1',
      date: '2026-11-01',
      type: 'traffic',
      source: 'manual',
      amount: 10,
      status: 'approved',
      noteAr: '',
      noteEn: '',
    },
    {
      id: 'b',
      driverId: 'd1',
      date: '2026-11-10',
      type: 'traffic',
      source: 'manual',
      amount: 10,
      status: 'rejected',
      noteAr: '',
      noteEn: '',
    },
    {
      id: 'c',
      driverId: 'd1',
      date: '2027-01-01',
      type: 'traffic',
      source: 'manual',
      amount: 10,
      status: 'approved',
      noteAr: '',
      noteEn: '',
    },
    {
      id: 'd',
      driverId: 'd2',
      date: '2026-11-01',
      type: 'traffic',
      source: 'manual',
      amount: 10,
      status: 'approved',
      noteAr: '',
      noteEn: '',
    },
  ];
  assert.equal(warningLevelFor(vs, 'd1', '2026-12-01'), 2);
  assert.equal(warningLevelFor(vs, 'd2', '2026-12-01'), 2);
  assert.equal(warningLevelFor(vs, 'd3', '2026-12-01'), 1);
});

test('vehicle expiry risk uses the soonest document', () => {
  const base = DEMO_VEHICLES[0];
  assert.equal(
    vehicleExpiryRisk({
      ...base,
      insuranceExpiryInDays: 90,
      inspectionExpiryInDays: 90,
      registrationExpiryInDays: 90,
    }).risk,
    'ok',
  );
  assert.equal(
    vehicleExpiryRisk({ ...base, insuranceExpiryInDays: 30 }).risk,
    'warning',
  );
  assert.equal(
    vehicleExpiryRisk({ ...base, inspectionExpiryInDays: 15 }).risk,
    'critical',
  );
  const expired = vehicleExpiryRisk({ ...base, registrationExpiryInDays: -4 });
  assert.equal(expired.risk, 'expired');
  assert.equal(expired.minDays, -4);
});

test('attendance summary counts and rate exclude leave/holiday', () => {
  const rows = [
    rec('d1', '2026-12-01', 'present'),
    rec('d1', '2026-12-02', 'present'),
    rec('d1', '2026-12-03', 'late'),
    rec('d1', '2026-12-04', 'absent', true),
    rec('d1', '2026-12-05', 'annual_leave'),
    rec('d1', '2026-12-06', 'holiday'),
    rec('d1', '2026-11-30', 'absent', true),
    rec('d2', '2026-12-01', 'absent', true),
  ];
  const s = summarizeAttendance(rows, 'd1', '2026-12');
  assert.deepEqual(
    [s.present, s.late, s.absent, s.annual, s.holiday, s.unexcusedAbsences],
    [2, 1, 1, 1, 1, 1],
  );
  assert.equal(s.rate, 75);
  assert.equal(summarizeAttendance(rows, 'nobody', '2026-12').rate, 0);
});

test('heatmap has one cell per day of month, null when no record', () => {
  const cells = attendanceHeatmap(
    [rec('d1', '2026-02-01', 'present'), rec('d1', '2026-02-28', 'late')],
    'd1',
    '2026-02',
  );
  assert.equal(cells.length, 28);
  assert.equal(cells[0], 'present');
  assert.equal(cells[1], null);
  assert.equal(cells[27], 'late');
});

test('seed attendance is deterministic and covers roster date', () => {
  const drivers = [
    { id: 'drv-001', status: 'active', attendanceRate: 96 },
    { id: 'drv-007', status: 'suspended', attendanceRate: 0 },
  ];
  const a = seedAttendance(drivers, '2026-12-29');
  const b = seedAttendance(drivers, '2026-12-29');
  assert.deepEqual(a, b);
  assert.ok(a.some((r) => r.date === '2026-12-29' && r.driverId === 'drv-001'));
  assert.ok(
    a
      .filter((r) => r.driverId === 'drv-007' && r.date.startsWith('2026-12'))
      .every((r) => r.status === 'absent' || r.status === 'holiday'),
  );
});

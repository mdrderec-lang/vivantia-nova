/**
 * Phase 7 import / export logic tests.
 * Run: node --test apps/web/lib/drivers/import-export.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildPortalExport,
  canImportExport,
  DRIVERS_CSV_TEMPLATE,
  importDriversCsv,
  importVehiclesCsv,
  parseCsv,
  parsePortalImport,
  portalExportCounts,
  validatePortalExport,
  VEHICLES_CSV_TEMPLATE,
} from './import-export.ts';

const TODAY = '2026-12-31';

const state = () => ({
  drivers: [
    {
      id: 'drv-001',
      code: 'VN-DRV-001',
      nameAr: 'أحمد الشمري (تجريبي)',
      nameEn: 'Ahmed Alshammari (Demo)',
      category: 'sponsored_t1',
      platform: 'hungerstation',
      status: 'active',
      iqamaMasked: '2••••••101',
    },
  ],
  ops: {
    vehicles: [
      {
        id: 'veh-001',
        plateAr: 'ق ص م ١٢٣٤',
        plateEn: 'QSM 1234',
        status: 'assigned',
        driverId: 'drv-001',
      },
    ],
    attendance: [{ id: 'att-1', driverId: 'drv-001', date: '2026-12-01' }],
    violations: [],
  },
  runs: [
    {
      id: 'run-2026-12',
      period: '2026-12',
      status: 'calculated',
      lines: [{ driverId: 'drv-001' }],
      totals: { drivers: 1, orders: 450, netPayroll: 2000 },
    },
  ],
  finance: {
    expenses: [
      { id: 'exp-1', driverId: 'drv-001', vehicleId: 'veh-001', amount: 100 },
    ],
    maintenance: [],
    platformSettings: [
      {
        code: 'hungerstation',
        ratePerDriverSar: null,
        commissionPercent: null,
        billingCycle: null,
      },
    ],
  },
  settings: {
    company: { nameAr: 'فيفانتيا نوفا', nameEn: 'Vivantia Nova' },
    payroll: { t1: {}, t2: {} },
  },
  customDocuments: [],
});

test('RBAC: import/export is Admin/GM only', () => {
  assert.equal(canImportExport('general_manager'), true);
  assert.equal(canImportExport('admin'), true);
  assert.equal(canImportExport('supervisor'), false);
  assert.equal(canImportExport('accountant'), false);
});

test('export/import round-trip preserves the envelope and state', () => {
  const envelope = buildPortalExport(state(), '2026-12-31T00:00:00.000Z');
  assert.equal(envelope.app, 'vivantia-nova-drivers-portal');
  assert.equal(envelope.version, 1);
  assert.equal(envelope.demo, true);
  const parsed = parsePortalImport(JSON.stringify(envelope));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.envelope.state, state());
  assert.equal(portalExportCounts(parsed.envelope.state).drivers, 1);
  assert.equal(portalExportCounts(parsed.envelope.state).runs, 1);
});

test('invalid envelopes are rejected with structured errors', () => {
  assert.equal(parsePortalImport('not json').ok, false);
  assert.equal(parsePortalImport('not json').errors[0].code, 'json_invalid');
  assert.equal(validatePortalExport(null).ok, false);
  assert.equal(validatePortalExport({}).ok, false);

  const wrongApp = buildPortalExport(state());
  wrongApp.app = 'something-else';
  assert.ok(
    validatePortalExport(wrongApp).errors.some(
      (e) => e.code === 'app_mismatch',
    ),
  );

  const wrongVersion = buildPortalExport(state());
  wrongVersion.version = 2;
  assert.ok(
    validatePortalExport(wrongVersion).errors.some(
      (e) => e.code === 'version_unsupported',
    ),
  );

  const notDemo = buildPortalExport(state());
  notDemo.demo = false;
  assert.ok(
    validatePortalExport(notDemo).errors.some(
      (e) => e.code === 'demo_flag_missing',
    ),
  );

  const missingArrays = buildPortalExport(state());
  delete missingArrays.state.runs;
  delete missingArrays.state.ops.vehicles;
  const missing = validatePortalExport(missingArrays);
  assert.equal(missing.ok, false);
  assert.ok(
    missing.errors.filter((e) => e.code === 'array_missing').length >= 2,
  );
});

test('envelope checks: duplicate codes/periods, dangling refs, full iqama', () => {
  const dupCode = buildPortalExport(state());
  dupCode.state.drivers.push({ ...dupCode.state.drivers[0], id: 'drv-002' });
  assert.ok(
    validatePortalExport(dupCode).errors.some(
      (e) => e.code === 'driver_code_duplicate',
    ),
  );

  const dupPeriod = buildPortalExport(state());
  dupPeriod.state.runs.push({ ...dupPeriod.state.runs[0], id: 'run-2' });
  assert.ok(
    validatePortalExport(dupPeriod).errors.some(
      (e) => e.code === 'run_period_duplicate',
    ),
  );

  const dangling = buildPortalExport(state());
  dangling.state.ops.vehicles[0].driverId = 'drv-ghost';
  dangling.state.finance.expenses[0].vehicleId = 'veh-ghost';
  const danglingResult = validatePortalExport(dangling);
  assert.ok(
    danglingResult.errors.some((e) => e.code === 'vehicle_driver_unknown'),
  );
  assert.ok(danglingResult.errors.some((e) => e.code === 'reference_unknown'));

  const sensitive = buildPortalExport(state());
  sensitive.state.drivers[0].iqamaMasked = '2000000101';
  assert.ok(
    validatePortalExport(sensitive).errors.some(
      (e) => e.code === 'iqama_not_masked',
    ),
  );
});

test('CSV parser: quoted fields, escaped quotes, CRLF, BOM, blank lines', () => {
  const rows = parseCsv(
    '\uFEFFcode,name_en,note\r\n' +
      'VN-1,"Driver, One","said ""hello"""\r\n' +
      'VN-2,Plain,"line one\nline two"\n' +
      '\r\n',
  );
  assert.deepEqual(rows, [
    ['code', 'name_en', 'note'],
    ['VN-1', 'Driver, One', 'said "hello"'],
    ['VN-2', 'Plain', 'line one\nline two'],
  ]);
  assert.deepEqual(parseCsv(''), []);
});

const DRIVER_HEADER =
  'code,name_ar,name_en,category,platform,phone,city_ar,city_en,join_date,iqama_expiry_days';

test('driver CSV: valid rows become DemoDriver-shaped records', () => {
  const csv =
    `${DRIVER_HEADER}\n` +
    'VN-DRV-101,سائق جديد,New Driver,sponsored_t2,jahez,+966 5X XXX 0101,بريدة,Buraydah,2026-06-01,180\n' +
    'VN-DRV-102,حر,Free Driver,freelancer,keeta,,عنيزة,Unaizah,,90\n';
  const result = importDriversCsv(csv, [], { today: TODAY });
  assert.deepEqual(result.errors, []);
  assert.equal(result.records.length, 2);
  const [first, second] = result.records;
  assert.equal(first.code, 'VN-DRV-101');
  assert.equal(first.category, 'sponsored_t2');
  assert.equal(first.iqamaMasked, '••••••'); // placeholder, never a full number
  assert.equal(first.iqamaExpiryInDays, 180);
  assert.equal(first.documents.length, 4);
  assert.equal(first.documents[0].status, 'valid');
  assert.equal(second.joinDate, TODAY); // defaults to import day
  assert.equal(second.phone, '—');
  assert.equal(
    result.preview.every((r) => r.ok),
    true,
  );
});

test('driver CSV: row errors for bad category/platform, missing name, duplicates', () => {
  const csv =
    `${DRIVER_HEADER}\r\n` +
    'VN-DRV-001,موجود,Existing,sponsored_t1,jahez,,,,,365\r\n' + // dup vs existing
    'VN-DRV-201,,No Arabic Name,unknown_cat,jahez,,,,,365\r\n' + // missing name + bad category
    'VN-DRV-202,اسم,Bad Platform,sponsored_t1,unknown,,,,,365\r\n' + // bad platform
    'VN-DRV-203,اسم,First,sponsored_t1,ninja,,,,,365\r\n' + // valid
    'VN-DRV-203,اسم,Duplicate In File,sponsored_t1,ninja,,,,,365\r\n'; // dup in file
  const result = importDriversCsv(
    csv,
    [{ id: 'drv-001', code: 'VN-DRV-001' }],
    { today: TODAY },
  );
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].nameEn, 'First');
  const codes = result.errors.map((e) => e.code);
  assert.ok(codes.includes('code_duplicate_existing'));
  assert.ok(codes.includes('name_required'));
  assert.ok(codes.includes('category_invalid'));
  assert.ok(codes.includes('platform_invalid'));
  assert.ok(codes.includes('code_duplicate_in_file'));
  // Row numbers are 1-based file rows (header = 1).
  assert.equal(
    result.errors.find((e) => e.code === 'code_duplicate_existing').row,
    2,
  );
  assert.equal(result.preview.filter((r) => !r.ok).length, 4);
});

test('driver CSV: full iqama / IBAN columns are rejected, nothing imports', () => {
  for (const column of ['iqama_number', 'iban']) {
    const csv =
      `${DRIVER_HEADER},${column}\n` +
      'VN-DRV-301,اسم,Name,sponsored_t1,jahez,,,,,365,2000000301\n';
    const result = importDriversCsv(csv, [], { today: TODAY });
    assert.equal(result.records.length, 0);
    const error = result.errors.find(
      (e) => e.code === 'forbidden_sensitive_column',
    );
    assert.ok(error, `expected forbidden column error for ${column}`);
    assert.equal(error.field, column);
    assert.match(error.messageEn, /masked values only/);
  }
  // An unmasked value in iqama_masked is also rejected per row.
  const unmasked = importDriversCsv(
    'code,name_ar,name_en,category,platform,iqama_masked\n' +
      'VN-DRV-302,اسم,Name,sponsored_t1,jahez,2000000302\n',
    [],
    { today: TODAY },
  );
  assert.equal(unmasked.records.length, 0);
  assert.ok(unmasked.errors.some((e) => e.code === 'iqama_not_masked'));
});

test('driver CSV: missing required header blocks the file; iqama_expiry_date works', () => {
  const missing = importDriversCsv('code,name_en\nVN-1,Name\n', [], {
    today: TODAY,
  });
  assert.equal(missing.records.length, 0);
  assert.ok(missing.errors.some((e) => e.code === 'missing_header'));

  const byDate = importDriversCsv(
    'code,name_ar,name_en,category,platform,iqama_expiry_date\n' +
      'VN-DRV-401,اسم,Name,t1,hungerstation,2027-01-30\n',
    [],
    { today: TODAY },
  );
  assert.deepEqual(byDate.errors, []);
  assert.equal(byDate.records[0].category, 'sponsored_t1'); // alias t1
  assert.equal(byDate.records[0].iqamaExpiryInDays, 30);
  assert.equal(byDate.records[0].documents[0].status, 'expiring');
});

const VEHICLE_HEADER = 'plate_ar,plate_en,make,model,year,status,driver_code';

test('vehicle CSV: valid rows, driver link forces assigned', () => {
  const csv =
    `${VEHICLE_HEADER}\n` +
    'ق ص م ١١١١,QSM 1111,Toyota,Yaris,2023,available,\n' +
    'ق ص م ٢٢٢٢,QSM 2222,Kia,Rio,2024,,VN-DRV-001\n';
  const result = importVehiclesCsv(
    csv,
    [],
    [{ id: 'drv-001', code: 'VN-DRV-001' }],
    { today: TODAY },
  );
  assert.deepEqual(result.errors, []);
  assert.equal(result.records.length, 2);
  assert.equal(result.records[0].status, 'available');
  assert.equal(result.records[0].driverId, null);
  assert.equal(result.records[1].status, 'assigned');
  assert.equal(result.records[1].driverId, 'drv-001');
  assert.equal(result.records[1].assignmentHistory.length, 1);
  assert.equal(result.records[1].chassisMasked, '••••••');
});

test('vehicle CSV: duplicate plate, unknown driver_code, bad year/status', () => {
  const csv =
    `${VEHICLE_HEADER}\n` +
    'ق ص م ١٢٣٤,QSM 1234,Toyota,Yaris,2023,available,\n' + // dup vs existing
    'جديد ١,NEW 1,Kia,Rio,2024,available,VN-DRV-999\n' + // unknown driver
    'جديد ٢,NEW 2,Kia,Rio,1800,broken,\n' + // bad year + status
    'جديد ٣,NEW 3,Kia,Rio,2024,assigned,\n' + // assigned w/o driver
    'جديد ٤,NEW 4,Kia,Rio,2024,available,\n' + // valid
    'جديد ٥,new-4,Kia,Rio,2024,available,\n'; // dup plate in file (normalized)
  const result = importVehiclesCsv(
    csv,
    [{ id: 'veh-001', plateAr: 'ق ص م ١٢٣٤', plateEn: 'QSM 1234' }],
    [{ id: 'drv-001', code: 'VN-DRV-001' }],
    { today: TODAY },
  );
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].plateEn, 'NEW 4');
  const codes = result.errors.map((e) => e.code);
  assert.ok(codes.includes('plate_duplicate_existing'));
  assert.ok(codes.includes('driver_code_unknown'));
  assert.ok(codes.includes('number_invalid'));
  assert.ok(codes.includes('status_invalid'));
  assert.ok(codes.includes('assigned_without_driver'));
  assert.ok(codes.includes('plate_duplicate_in_file'));
});

test('templates parse cleanly and import as labelled DEMO rows', () => {
  const drivers = importDriversCsv(DRIVERS_CSV_TEMPLATE, [], {
    today: TODAY,
  });
  assert.deepEqual(drivers.errors, []);
  assert.equal(drivers.records.length, 1);
  assert.match(drivers.records[0].code, /DEMO/);
  assert.match(drivers.records[0].nameEn, /Demo/);

  const vehicles = importVehiclesCsv(VEHICLES_CSV_TEMPLATE, [], [], {
    today: TODAY,
  });
  assert.deepEqual(vehicles.errors, []);
  assert.equal(vehicles.records.length, 1);
  assert.match(vehicles.records[0].plateEn, /DEMO/);
});

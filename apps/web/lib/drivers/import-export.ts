/**
 * VIVANTIA NOVA — Phase 7 (production readiness): import / export.
 * Pure TypeScript, no React, no I/O, no runtime imports (type-only
 * imports are erased, so this module is unit-testable under
 * `node --test` exactly like finance.ts / overview.ts).
 *
 * - Full-state export: versioned JSON envelope of the whole demo portal
 *   state, explicitly labelled `demo: true`. Import validates the
 *   envelope structurally (arrays present, unique driver codes, unique
 *   run periods, referential spot checks) before anything is applied.
 * - CSV import for drivers / vehicles with row-level bilingual errors.
 *   Sensitive identifiers are NEVER imported or stored: columns named
 *   like `iqama_number` / `iban` are rejected outright with an error
 *   telling the user to remove them and use masked values only
 *   (`iqama_masked`). Imported records carry a masked placeholder.
 * - No company/contact/platform-rate facts are invented here; imported
 *   values come from the file, everything else is an empty/neutral
 *   placeholder ('—', 0, or a far-future expiry the user can edit).
 *
 * RBAC: full-state export/import and CSV import are Admin/GM only
 * (bulk_export_drivers / create_driver are management actions in
 * Part 10). Client-side gating is demo-only; production must re-check
 * server-side (Supabase RLS/API) before any real data moves.
 */
import type { DemoDriver, DriverStatus, Platform } from './demo-data';
import type { FinanceState } from './finance';
import type {
  AttendanceRecord,
  DemoVehicle,
  VehicleStatus,
  ViolationRecord,
} from './operations';
import type { CustomDocument, PortalSettings } from './overview';
import type { DriverCategory } from './payroll-engine';
import type { PayrollRun } from './payroll-runs';
import type { Role } from './permissions';

/** Full-state export/import + CSV import: Admin/GM only. */
export const canImportExport = (role: Role): boolean =>
  role === 'admin' || role === 'general_manager';

/* ── Shared issue shape (bilingual, row/field aware) ────────────────── */

export interface ImportIssue {
  /** Stable machine-readable code (tests + UI keys). */
  code: string;
  /** CSV row number (1 = header) or undefined for envelope issues. */
  row?: number;
  /** CSV column / JSON path the issue belongs to, when known. */
  field?: string;
  messageAr: string;
  messageEn: string;
}

const issue = (
  code: string,
  messageAr: string,
  messageEn: string,
  extra: { row?: number; field?: string } = {},
): ImportIssue => ({ code, messageAr, messageEn, ...extra });

/* ── Full-state export envelope ─────────────────────────────────────── */

export interface PortalStateSnapshot {
  drivers: DemoDriver[];
  ops: {
    vehicles: DemoVehicle[];
    attendance: AttendanceRecord[];
    violations: ViolationRecord[];
  };
  runs: PayrollRun[];
  finance: FinanceState;
  settings: PortalSettings;
  customDocuments: CustomDocument[];
}

export interface PortalExportEnvelope {
  app: 'vivantia-nova-drivers-portal';
  version: 1;
  exportedAt: string;
  demo: true;
  state: PortalStateSnapshot;
}

export const PORTAL_EXPORT_APP = 'vivantia-nova-drivers-portal' as const;
export const PORTAL_EXPORT_VERSION = 1 as const;

export function buildPortalExport(
  state: PortalStateSnapshot,
  exportedAt: string = new Date().toISOString(),
): PortalExportEnvelope {
  return {
    app: PORTAL_EXPORT_APP,
    version: PORTAL_EXPORT_VERSION,
    exportedAt,
    demo: true,
    state,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';

const DRIVER_CATEGORIES: DriverCategory[] = [
  'sponsored_t1',
  'sponsored_t2',
  'freelancer',
];
const PLATFORMS: Platform[] = ['hungerstation', 'jahez', 'keeta', 'ninja'];
const DRIVER_STATUSES: DriverStatus[] = [
  'active',
  'suspended',
  'on_leave',
  'inactive',
  'archived',
];
const VEHICLE_STATUSES: VehicleStatus[] = [
  'available',
  'assigned',
  'in_maintenance',
  'retired',
];

/** True when a value looks like an unmasked identifier (9+ digits). */
const looksUnmasked = (v: string): boolean =>
  v.replace(/[\s-]/g, '').replace(/\D/g, '').length >= 9 && !/[•*Xx]/.test(v);

/**
 * Structural validation of an export envelope. Returns every problem
 * found (not just the first) so the UI preview can list them all.
 * Referential spot checks: vehicle/attendance/violation/expense/
 * maintenance/custom-document owner ids must resolve inside the file.
 * Payroll-run lines are historical snapshots and may reference drivers
 * who have since left, so they are deliberately not spot-checked.
 */
export function validatePortalExport(data: unknown): {
  ok: boolean;
  errors: ImportIssue[];
} {
  const errors: ImportIssue[] = [];
  const bad = (
    code: string,
    field: string,
    messageAr: string,
    messageEn: string,
  ) => errors.push(issue(code, messageAr, messageEn, { field }));

  if (!isRecord(data)) {
    bad(
      'envelope_not_object',
      '',
      'الملف ليس كائن JSON صالحاً.',
      'File is not a valid JSON object.',
    );
    return { ok: false, errors };
  }
  if (data.app !== PORTAL_EXPORT_APP)
    bad(
      'app_mismatch',
      'app',
      'هذا الملف ليس تصديراً من بوابة سائقي فيفانتيا نوفا.',
      'This file is not a Vivantia Nova Drivers Portal export.',
    );
  if (data.version !== PORTAL_EXPORT_VERSION)
    bad(
      'version_unsupported',
      'version',
      `إصدار التصدير غير مدعوم (المدعوم: ${PORTAL_EXPORT_VERSION}).`,
      `Unsupported export version (supported: ${PORTAL_EXPORT_VERSION}).`,
    );
  if (data.demo !== true)
    bad(
      'demo_flag_missing',
      'demo',
      'التصدير غير موسوم كبيانات تجريبية — تم الرفض.',
      'Export is not labelled demo — rejected.',
    );
  if (!isString(data.exportedAt) || Number.isNaN(Date.parse(data.exportedAt)))
    bad(
      'exported_at_invalid',
      'exportedAt',
      'تاريخ التصدير مفقود أو غير صالح.',
      'Export timestamp is missing or invalid.',
    );

  const state = data.state;
  if (!isRecord(state)) {
    bad(
      'state_missing',
      'state',
      'حالة البوابة (state) مفقودة.',
      'Portal state (state) is missing.',
    );
    return { ok: false, errors };
  }

  const arrayAt = (value: unknown, field: string): unknown[] => {
    if (!Array.isArray(value)) {
      bad(
        'array_missing',
        field,
        `القائمة ${field} مفقودة أو ليست مصفوفة.`,
        `List ${field} is missing or not an array.`,
      );
      return [];
    }
    return value;
  };

  const drivers = arrayAt(state.drivers, 'state.drivers');
  const ops = isRecord(state.ops) ? state.ops : {};
  if (!isRecord(state.ops))
    bad(
      'ops_missing',
      'state.ops',
      'بيانات العمليات (ops) مفقودة.',
      'Operations data (ops) is missing.',
    );
  const vehicles = arrayAt(ops.vehicles, 'state.ops.vehicles');
  const attendance = arrayAt(ops.attendance, 'state.ops.attendance');
  const violations = arrayAt(ops.violations, 'state.ops.violations');
  const runs = arrayAt(state.runs, 'state.runs');
  const finance = isRecord(state.finance) ? state.finance : {};
  if (!isRecord(state.finance))
    bad(
      'finance_missing',
      'state.finance',
      'بيانات المالية (finance) مفقودة.',
      'Finance data (finance) is missing.',
    );
  const expenses = arrayAt(finance.expenses, 'state.finance.expenses');
  const maintenance = arrayAt(finance.maintenance, 'state.finance.maintenance');
  arrayAt(finance.platformSettings, 'state.finance.platformSettings');
  const customDocuments = arrayAt(
    state.customDocuments,
    'state.customDocuments',
  );

  /* Settings: shape only — mergeSettings() defends values on apply. */
  const settings = state.settings;
  if (
    !isRecord(settings) ||
    !isRecord(settings.company) ||
    !isRecord(settings.payroll)
  )
    bad(
      'settings_invalid',
      'state.settings',
      'الإعدادات مفقودة أو ناقصة البنية.',
      'Settings are missing or structurally incomplete.',
    );

  /* Drivers: required fields, enums, unique code/id, masked iqama. */
  const driverIds = new Set<string>();
  const driverCodes = new Set<string>();
  drivers.forEach((raw, i) => {
    const at = `state.drivers[${i}]`;
    if (!isRecord(raw)) {
      bad('driver_invalid', at, 'سجل سائق غير صالح.', 'Invalid driver record.');
      return;
    }
    for (const key of ['id', 'code', 'nameAr', 'nameEn'] as const) {
      if (!isString(raw[key]) || !(raw[key] as string).trim())
        bad(
          'driver_field_missing',
          `${at}.${key}`,
          `حقل السائق ${key} مفقود.`,
          `Driver field ${key} is missing.`,
        );
    }
    if (isString(raw.id)) {
      if (driverIds.has(raw.id))
        bad(
          'driver_id_duplicate',
          `${at}.id`,
          `معرّف سائق مكرر: ${raw.id}`,
          `Duplicate driver id: ${raw.id}`,
        );
      driverIds.add(raw.id);
    }
    if (isString(raw.code)) {
      const code = raw.code.trim().toUpperCase();
      if (driverCodes.has(code))
        bad(
          'driver_code_duplicate',
          `${at}.code`,
          `كود سائق مكرر: ${raw.code}`,
          `Duplicate driver code: ${raw.code}`,
        );
      driverCodes.add(code);
    }
    if (!DRIVER_CATEGORIES.includes(raw.category as DriverCategory))
      bad(
        'driver_category_invalid',
        `${at}.category`,
        `فئة سائق غير صالحة: ${String(raw.category)}`,
        `Invalid driver category: ${String(raw.category)}`,
      );
    if (!PLATFORMS.includes(raw.platform as Platform))
      bad(
        'driver_platform_invalid',
        `${at}.platform`,
        `منصة غير صالحة: ${String(raw.platform)}`,
        `Invalid platform: ${String(raw.platform)}`,
      );
    if (
      raw.status !== undefined &&
      !DRIVER_STATUSES.includes(raw.status as DriverStatus)
    )
      bad(
        'driver_status_invalid',
        `${at}.status`,
        `حالة سائق غير صالحة: ${String(raw.status)}`,
        `Invalid driver status: ${String(raw.status)}`,
      );
    if ('iqamaFull' in raw || 'iqamaNumber' in raw || 'iban' in raw)
      bad(
        'sensitive_field_present',
        at,
        'يحتوي السجل على رقم إقامة/آيبان كامل — لا يُستورد أبداً. استخدم القيم المقنّعة فقط.',
        'Record contains a full iqama/IBAN — never imported. Use masked values only.',
      );
    if (isString(raw.iqamaMasked) && looksUnmasked(raw.iqamaMasked))
      bad(
        'iqama_not_masked',
        `${at}.iqamaMasked`,
        'قيمة الإقامة تبدو غير مقنّعة — تم الرفض.',
        'Iqama value looks unmasked — rejected.',
      );
  });

  /* Vehicles: unique plate, driver reference resolves. */
  const vehicleIds = new Set<string>();
  const plates = new Set<string>();
  vehicles.forEach((raw, i) => {
    const at = `state.ops.vehicles[${i}]`;
    if (!isRecord(raw)) {
      bad(
        'vehicle_invalid',
        at,
        'سجل مركبة غير صالح.',
        'Invalid vehicle record.',
      );
      return;
    }
    if (isString(raw.id)) vehicleIds.add(raw.id);
    const plate = isString(raw.plateEn)
      ? raw.plateEn.replace(/[\s-]/g, '').toUpperCase()
      : '';
    if (!plate)
      bad(
        'vehicle_plate_missing',
        `${at}.plateEn`,
        'لوحة المركبة (EN) مفقودة.',
        'Vehicle plate (EN) is missing.',
      );
    else if (plates.has(plate))
      bad(
        'vehicle_plate_duplicate',
        `${at}.plateEn`,
        `لوحة مركبة مكررة: ${raw.plateEn as string}`,
        `Duplicate vehicle plate: ${raw.plateEn as string}`,
      );
    plates.add(plate);
    if (
      raw.status !== undefined &&
      !VEHICLE_STATUSES.includes(raw.status as VehicleStatus)
    )
      bad(
        'vehicle_status_invalid',
        `${at}.status`,
        `حالة مركبة غير صالحة: ${String(raw.status)}`,
        `Invalid vehicle status: ${String(raw.status)}`,
      );
    if (
      raw.driverId !== null &&
      raw.driverId !== undefined &&
      !(isString(raw.driverId) && driverIds.has(raw.driverId))
    )
      bad(
        'vehicle_driver_unknown',
        `${at}.driverId`,
        `المركبة مرتبطة بسائق غير موجود: ${String(raw.driverId)}`,
        `Vehicle references unknown driver: ${String(raw.driverId)}`,
      );
  });

  /* Referential spot checks for ops / finance / documents. */
  const checkRef = (
    rows: unknown[],
    field: string,
    key: string,
    known: Set<string>,
    labelAr: string,
    labelEn: string,
  ) => {
    rows.forEach((raw, i) => {
      if (!isRecord(raw)) return;
      const ref = raw[key];
      if (ref === null || ref === undefined) return;
      if (!(isString(ref) && known.has(ref)))
        bad(
          'reference_unknown',
          `${field}[${i}].${key}`,
          `${labelAr} يشير إلى سجل غير موجود: ${String(ref)}`,
          `${labelEn} references unknown record: ${String(ref)}`,
        );
    });
  };
  checkRef(
    attendance,
    'state.ops.attendance',
    'driverId',
    driverIds,
    'سجل الحضور',
    'Attendance record',
  );
  checkRef(
    violations,
    'state.ops.violations',
    'driverId',
    driverIds,
    'سجل المخالفة',
    'Violation record',
  );
  checkRef(
    expenses,
    'state.finance.expenses',
    'driverId',
    driverIds,
    'المصروف',
    'Expense',
  );
  checkRef(
    expenses,
    'state.finance.expenses',
    'vehicleId',
    vehicleIds,
    'المصروف',
    'Expense',
  );
  checkRef(
    maintenance,
    'state.finance.maintenance',
    'vehicleId',
    vehicleIds,
    'سجل الصيانة',
    'Maintenance record',
  );
  checkRef(
    maintenance,
    'state.finance.maintenance',
    'driverId',
    driverIds,
    'سجل الصيانة',
    'Maintenance record',
  );
  customDocuments.forEach((raw, i) => {
    if (!isRecord(raw)) return;
    if (raw.ownerKind === 'driver')
      checkRef(
        [raw],
        `state.customDocuments[${i}]`,
        'ownerId',
        driverIds,
        'المستند',
        'Document',
      );
    else if (raw.ownerKind === 'vehicle')
      checkRef(
        [raw],
        `state.customDocuments[${i}]`,
        'ownerId',
        vehicleIds,
        'المستند',
        'Document',
      );
  });

  /* Payroll runs: YYYY-MM period, unique, lines/totals present. */
  const periods = new Set<string>();
  runs.forEach((raw, i) => {
    const at = `state.runs[${i}]`;
    if (!isRecord(raw)) {
      bad('run_invalid', at, 'مسيرة رواتب غير صالحة.', 'Invalid payroll run.');
      return;
    }
    if (!isString(raw.period) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw.period))
      bad(
        'run_period_invalid',
        `${at}.period`,
        `فترة رواتب غير صالحة: ${String(raw.period)}`,
        `Invalid payroll period: ${String(raw.period)}`,
      );
    else if (periods.has(raw.period))
      bad(
        'run_period_duplicate',
        `${at}.period`,
        `فترة رواتب مكررة: ${raw.period}`,
        `Duplicate payroll period: ${raw.period}`,
      );
    else periods.add(raw.period);
    if (!Array.isArray(raw.lines))
      bad(
        'run_lines_missing',
        `${at}.lines`,
        'بنود مسيرة الرواتب مفقودة.',
        'Payroll run lines are missing.',
      );
    if (!isRecord(raw.totals))
      bad(
        'run_totals_missing',
        `${at}.totals`,
        'إجماليات مسيرة الرواتب مفقودة.',
        'Payroll run totals are missing.',
      );
  });

  return { ok: errors.length === 0, errors };
}

export interface PortalImportResult {
  ok: boolean;
  errors: ImportIssue[];
  envelope: PortalExportEnvelope | null;
}

/** Parse + validate an exported JSON file's text. Never throws. */
export function parsePortalImport(text: string): PortalImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return {
      ok: false,
      envelope: null,
      errors: [
        issue(
          'json_invalid',
          'الملف ليس JSON صالحاً.',
          'File is not valid JSON.',
        ),
      ],
    };
  }
  const { ok, errors } = validatePortalExport(data);
  return {
    ok,
    errors,
    envelope: ok ? (data as PortalExportEnvelope) : null,
  };
}

/** Counts shown in the import preview before the user confirms. */
export function portalExportCounts(state: PortalStateSnapshot) {
  return {
    drivers: state.drivers.length,
    vehicles: state.ops.vehicles.length,
    attendance: state.ops.attendance.length,
    violations: state.ops.violations.length,
    runs: state.runs.length,
    expenses: state.finance.expenses.length,
    maintenance: state.finance.maintenance.length,
    customDocuments: state.customDocuments.length,
  };
}

/* ── CSV parsing ────────────────────────────────────────────────────── */

/**
 * Minimal RFC-4180-style parser: BOM, quoted fields, escaped quotes
 * (""), commas and newlines inside quotes, CRLF / LF / CR endings.
 * Fully blank trailing rows are dropped.
 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i] as string;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  while (
    rows.length > 0 &&
    (rows[rows.length - 1] as string[]).every((c) => c.trim() === '')
  )
    rows.pop();
  return rows;
}

export interface CsvPreviewRow {
  /** 1-based file row (header = 1, first data row = 2). */
  row: number;
  /** Human label for the preview table (code / plate + name). */
  label: string;
  ok: boolean;
  errors: ImportIssue[];
}

export interface CsvImportResult<T> {
  records: T[];
  /** File-level + row-level errors (row set on row errors). */
  errors: ImportIssue[];
  warnings: ImportIssue[];
  preview: CsvPreviewRow[];
  totalRows: number;
}

const FORBIDDEN_COLUMNS = new Set([
  'iqama',
  'iqama_number',
  'iqama_full',
  'iqama_no',
  'national_id',
  'id_number',
  'iban',
  'iban_number',
  'bank_account',
  'bank_account_number',
  'chassis_number',
  'vin',
  'engine_number',
]);

interface CsvTable {
  headers: string[];
  /** Data rows with their 1-based file row numbers. */
  rows: { row: number; cells: Record<string, string> }[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
}

function readCsvTable(
  text: string,
  required: string[],
  known: string[],
): CsvTable {
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const parsed = parseCsv(text);
  if (parsed.length === 0) {
    errors.push(
      issue('csv_empty', 'ملف CSV فارغ.', 'CSV file is empty.', { row: 1 }),
    );
    return { headers: [], rows: [], errors, warnings };
  }
  const headers = (parsed[0] as string[]).map((h) =>
    h.trim().toLowerCase().replace(/\s+/g, '_'),
  );
  for (const h of headers) {
    if (FORBIDDEN_COLUMNS.has(h))
      errors.push(
        issue(
          'forbidden_sensitive_column',
          `العمود «${h}» ممنوع: لا تستورد أرقام إقامة/آيبان/هيكل كاملة أبداً. احذف العمود واستخدم القيم المقنّعة فقط (مثل iqama_masked).`,
          `Column "${h}" is forbidden: never import full iqama/IBAN/chassis numbers. Remove the column and use masked values only (e.g. iqama_masked).`,
          { row: 1, field: h },
        ),
      );
    else if (h && !known.includes(h))
      warnings.push(
        issue(
          'unknown_column',
          `عمود غير معروف سيتم تجاهله: ${h}`,
          `Unknown column will be ignored: ${h}`,
          { row: 1, field: h },
        ),
      );
  }
  for (const req of required) {
    if (!headers.includes(req))
      errors.push(
        issue(
          'missing_header',
          `العمود المطلوب مفقود: ${req}`,
          `Required column is missing: ${req}`,
          { row: 1, field: req },
        ),
      );
  }
  const rows: CsvTable['rows'] = [];
  parsed.slice(1).forEach((cells, i) => {
    if (cells.every((c) => c.trim() === '')) return; // blank line
    const record: Record<string, string> = {};
    headers.forEach((h, j) => {
      if (h) record[h] = (cells[j] ?? '').trim();
    });
    rows.push({ row: i + 2, cells: record });
  });
  return { headers, rows, errors, warnings };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isValidDate = (v: string): boolean =>
  DATE_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round(
    (Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) /
      86_400_000,
  );
}

function parseIntField(
  value: string,
  row: number,
  field: string,
  errors: ImportIssue[],
  opts: { min: number; max: number; fallback: number },
): number {
  if (value === '') return opts.fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < opts.min || n > opts.max) {
    errors.push(
      issue(
        'number_invalid',
        `القيمة «${value}» ليست عدداً صحيحاً بين ${opts.min} و ${opts.max}.`,
        `Value "${value}" is not an integer between ${opts.min} and ${opts.max}.`,
        { row, field },
      ),
    );
    return opts.fallback;
  }
  return n;
}

const slug = (v: string): string =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'row';

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}-${n++}`;
  taken.add(id);
  return id;
}

const todayLocal = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ── Drivers CSV ────────────────────────────────────────────────────── */

export const DRIVER_CSV_HEADERS = [
  'code',
  'name_ar',
  'name_en',
  'category',
  'platform',
  'phone',
  'city_ar',
  'city_en',
  'join_date',
  'iqama_expiry_days',
  'license_expiry_days',
  'contract_expiry_days',
  'status',
  'nationality_ar',
  'nationality_en',
  'supervisor_ar',
  'supervisor_en',
  'iqama_masked',
] as const;

const DRIVER_CSV_KNOWN: string[] = [
  ...DRIVER_CSV_HEADERS,
  'city',
  'iqama_expiry_date',
];

export const DRIVERS_CSV_TEMPLATE =
  'code,name_ar,name_en,category,platform,phone,city_ar,city_en,join_date,iqama_expiry_days,license_expiry_days,contract_expiry_days,status,nationality_ar,nationality_en,supervisor_ar,supervisor_en,iqama_masked\n' +
  'VN-DRV-DEMO-001,سائق تجريبي,Demo Driver,sponsored_t1,hungerstation,+966 5X XXX 0000,بريدة,Buraydah,2026-01-01,365,365,365,active,—,—,—,—,••••••\n';

const CATEGORY_ALIASES: Record<string, DriverCategory> = {
  sponsored_t1: 'sponsored_t1',
  t1: 'sponsored_t1',
  sponsored_t2: 'sponsored_t2',
  t2: 'sponsored_t2',
  freelancer: 'freelancer',
};

const docStatus = (days: number | null) =>
  days === null
    ? ('missing' as const)
    : days < 0
      ? ('expired' as const)
      : days <= 30
        ? ('expiring' as const)
        : ('valid' as const);

export function importDriversCsv(
  text: string,
  existing: { id: string; code: string }[],
  opts: { today?: string } = {},
): CsvImportResult<DemoDriver> {
  const today = opts.today ?? todayLocal();
  const table = readCsvTable(
    text,
    ['code', 'name_ar', 'name_en', 'category', 'platform'],
    DRIVER_CSV_KNOWN,
  );
  const errors: ImportIssue[] = [...table.errors];
  const records: DemoDriver[] = [];
  const preview: CsvPreviewRow[] = [];
  const takenIds = new Set(existing.map((d) => d.id));
  const existingCodes = new Set(
    existing.map((d) => d.code.trim().toUpperCase()),
  );
  const seenCodes = new Set<string>();
  // A forbidden sensitive column or missing header blocks the whole file:
  // nothing is imported until the file is fixed.
  const fileBlocked = table.errors.length > 0;

  for (const { row, cells } of table.rows) {
    const rowErrors: ImportIssue[] = [];
    const err = (
      code: string,
      field: string,
      messageAr: string,
      messageEn: string,
    ) => rowErrors.push(issue(code, messageAr, messageEn, { row, field }));

    const code = cells.code ?? '';
    if (!code)
      err(
        'code_required',
        'code',
        'كود السائق مطلوب.',
        'Driver code is required.',
      );
    else if (existingCodes.has(code.toUpperCase()))
      err(
        'code_duplicate_existing',
        'code',
        `الكود موجود مسبقاً في البوابة: ${code}`,
        `Code already exists in the portal: ${code}`,
      );
    else if (seenCodes.has(code.toUpperCase()))
      err(
        'code_duplicate_in_file',
        'code',
        `الكود مكرر داخل الملف: ${code}`,
        `Code is duplicated within the file: ${code}`,
      );
    if (code) seenCodes.add(code.toUpperCase());

    const nameAr = cells.name_ar ?? '';
    const nameEn = cells.name_en ?? '';
    if (!nameAr)
      err(
        'name_required',
        'name_ar',
        'الاسم بالعربية مطلوب.',
        'Arabic name is required.',
      );
    if (!nameEn)
      err(
        'name_required',
        'name_en',
        'الاسم بالإنجليزية مطلوب.',
        'English name is required.',
      );

    const category =
      CATEGORY_ALIASES[(cells.category ?? '').toLowerCase()] ?? null;
    if (!category)
      err(
        'category_invalid',
        'category',
        `فئة غير صالحة: «${cells.category ?? ''}» (المسموح: sponsored_t1 / sponsored_t2 / freelancer).`,
        `Invalid category: "${cells.category ?? ''}" (allowed: sponsored_t1 / sponsored_t2 / freelancer).`,
      );
    const platformRaw = (cells.platform ?? '').toLowerCase();
    const platform = PLATFORMS.includes(platformRaw as Platform)
      ? (platformRaw as Platform)
      : null;
    if (!platform)
      err(
        'platform_invalid',
        'platform',
        `منصة غير صالحة: «${cells.platform ?? ''}» (المسموح: ${PLATFORMS.join(' / ')}).`,
        `Invalid platform: "${cells.platform ?? ''}" (allowed: ${PLATFORMS.join(' / ')}).`,
      );

    const statusRaw = (cells.status ?? '').toLowerCase();
    const status: DriverStatus = statusRaw
      ? (statusRaw as DriverStatus)
      : 'active';
    if (statusRaw && !DRIVER_STATUSES.includes(status))
      err(
        'status_invalid',
        'status',
        `حالة غير صالحة: «${cells.status}» (المسموح: ${DRIVER_STATUSES.join(' / ')}).`,
        `Invalid status: "${cells.status}" (allowed: ${DRIVER_STATUSES.join(' / ')}).`,
      );

    const joinDate = cells.join_date || today;
    if (cells.join_date && !isValidDate(cells.join_date))
      err(
        'date_invalid',
        'join_date',
        `تاريخ الانضمام غير صالح: «${cells.join_date}» (الصيغة YYYY-MM-DD).`,
        `Invalid join date: "${cells.join_date}" (format YYYY-MM-DD).`,
      );

    let iqamaExpiryInDays = parseIntField(
      cells.iqama_expiry_days ?? '',
      row,
      'iqama_expiry_days',
      rowErrors,
      { min: -3650, max: 3650, fallback: 365 },
    );
    if (cells.iqama_expiry_date) {
      if (!isValidDate(cells.iqama_expiry_date))
        err(
          'date_invalid',
          'iqama_expiry_date',
          `تاريخ انتهاء الإقامة غير صالح: «${cells.iqama_expiry_date}» (الصيغة YYYY-MM-DD).`,
          `Invalid iqama expiry date: "${cells.iqama_expiry_date}" (format YYYY-MM-DD).`,
        );
      else iqamaExpiryInDays = daysBetween(today, cells.iqama_expiry_date);
    }
    const licenseExpiryInDays = parseIntField(
      cells.license_expiry_days ?? '',
      row,
      'license_expiry_days',
      rowErrors,
      { min: -3650, max: 3650, fallback: 365 },
    );
    const contractExpiryInDays = parseIntField(
      cells.contract_expiry_days ?? '',
      row,
      'contract_expiry_days',
      rowErrors,
      { min: -3650, max: 3650, fallback: 365 },
    );

    const iqamaMasked = cells.iqama_masked || '••••••';
    if (cells.iqama_masked && looksUnmasked(cells.iqama_masked))
      err(
        'iqama_not_masked',
        'iqama_masked',
        'قيمة الإقامة تبدو كاملة غير مقنّعة — استخدم قيمة مقنّعة فقط (مثل 2••••••101).',
        'Iqama value looks like a full number — use a masked value only (e.g. 2••••••101).',
      );

    const ok = !fileBlocked && rowErrors.length === 0;
    preview.push({
      row,
      label:
        [code, nameEn || nameAr].filter(Boolean).join(' — ') || `Row ${row}`,
      ok,
      errors: rowErrors,
    });
    errors.push(...rowErrors);
    if (!ok || !category || !platform) continue;

    const cityAr = cells.city_ar || cells.city || '—';
    const cityEn = cells.city_en || cells.city || '—';
    records.push({
      id: uniqueId(`drv-import-${slug(code)}`, takenIds),
      code,
      nameAr,
      nameEn,
      category,
      platform,
      status,
      phone: cells.phone || '—',
      nationalityAr: cells.nationality_ar || '—',
      nationalityEn: cells.nationality_en || '—',
      cityAr,
      cityEn,
      joinDate,
      supervisorAr: cells.supervisor_ar || '—',
      supervisorEn: cells.supervisor_en || '—',
      iqamaMasked,
      iqamaExpiryInDays,
      licenseExpiryInDays,
      contractExpiryInDays,
      vehiclePlate: null,
      vehicleModel: null,
      ordersThisMonth: 0,
      activeDays: 0,
      attendanceRate: 0,
      openTasks: 0,
      // Freelancer rule intentionally unset: the payroll engine applies
      // DEFAULT_FREELANCER_RULE until a rule is configured per driver.
      deductions: [],
      violations: [],
      documents: [
        {
          id: 'iqama',
          nameAr: 'الإقامة',
          nameEn: 'Iqama',
          status: docStatus(iqamaExpiryInDays),
          expiryInDays: iqamaExpiryInDays,
        },
        {
          id: 'license',
          nameAr: 'رخصة القيادة',
          nameEn: 'Driving licence',
          status: docStatus(licenseExpiryInDays),
          expiryInDays: licenseExpiryInDays,
        },
        {
          id: 'contract',
          nameAr: 'عقد العمل',
          nameEn: 'Employment contract',
          status: docStatus(contractExpiryInDays),
          expiryInDays: contractExpiryInDays,
        },
        {
          id: 'health',
          nameAr: 'البطاقة الصحية',
          nameEn: 'Health card',
          status: 'missing',
          expiryInDays: null,
        },
      ],
      timeline: [
        {
          id: 'imported',
          date: today,
          titleAr: 'تم الاستيراد عبر CSV (تجريبي)',
          titleEn: 'Imported via CSV (demo)',
          detailAr: 'أُضيف من ملف CSV في الإعدادات — بيانات تجريبية',
          detailEn: 'Added from a CSV file in Settings — demo data',
        },
        {
          id: 'joined',
          date: joinDate,
          titleAr: 'انضم إلى فيفانتيا نوفا',
          titleEn: 'Joined Vivantia Nova',
          detailAr: 'تم إنشاء ملف السائق (بيانات تجريبية)',
          detailEn: 'Driver record created (demo data)',
        },
      ],
      payrollHistory: [],
    });
  }

  return {
    records,
    errors,
    warnings: table.warnings,
    preview,
    totalRows: table.rows.length,
  };
}

/* ── Vehicles CSV ───────────────────────────────────────────────────── */

export const VEHICLE_CSV_HEADERS = [
  'plate_ar',
  'plate_en',
  'make',
  'model',
  'year',
  'status',
  'driver_code',
  'color_ar',
  'color_en',
  'insurance_expiry_days',
  'inspection_expiry_days',
  'registration_expiry_days',
  'odometer_km',
  'chassis_masked',
] as const;

export const VEHICLES_CSV_TEMPLATE =
  'plate_ar,plate_en,make,model,year,status,driver_code,color_ar,color_en,insurance_expiry_days,inspection_expiry_days,registration_expiry_days,odometer_km,chassis_masked\n' +
  'تجريبي ٠٠٠٠,DEMO 0000,Demo,Example,2024,available,,أبيض,White,365,365,365,0,••••••\n';

const plateKey = (v: string): string => v.replace(/[\s-]/g, '').toUpperCase();

export function importVehiclesCsv(
  text: string,
  existingVehicles: { id: string; plateAr: string; plateEn: string }[],
  existingDrivers: { id: string; code: string }[],
  opts: { today?: string } = {},
): CsvImportResult<DemoVehicle> {
  const today = opts.today ?? todayLocal();
  const table = readCsvTable(
    text,
    ['plate_ar', 'plate_en', 'make', 'model', 'year'],
    [...VEHICLE_CSV_HEADERS],
  );
  const errors: ImportIssue[] = [...table.errors];
  const warnings: ImportIssue[] = [...table.warnings];
  const records: DemoVehicle[] = [];
  const preview: CsvPreviewRow[] = [];
  const takenIds = new Set(existingVehicles.map((v) => v.id));
  const existingPlates = new Set<string>();
  for (const v of existingVehicles) {
    existingPlates.add(plateKey(v.plateEn));
    existingPlates.add(plateKey(v.plateAr));
  }
  const seenPlates = new Set<string>();
  const driverByCode = new Map(
    existingDrivers.map((d) => [d.code.trim().toUpperCase(), d.id]),
  );
  const fileBlocked = table.errors.length > 0;
  const maxYear = Number(today.slice(0, 4)) + 1;

  for (const { row, cells } of table.rows) {
    const rowErrors: ImportIssue[] = [];
    const err = (
      code: string,
      field: string,
      messageAr: string,
      messageEn: string,
    ) => rowErrors.push(issue(code, messageAr, messageEn, { row, field }));

    const plateAr = cells.plate_ar ?? '';
    const plateEn = cells.plate_en ?? '';
    if (!plateAr)
      err(
        'plate_required',
        'plate_ar',
        'اللوحة بالعربية مطلوبة.',
        'Arabic plate is required.',
      );
    if (!plateEn)
      err(
        'plate_required',
        'plate_en',
        'اللوحة بالإنجليزية مطلوبة.',
        'English plate is required.',
      );
    for (const [field, plate] of [
      ['plate_ar', plateAr],
      ['plate_en', plateEn],
    ] as const) {
      if (!plate) continue;
      const key = plateKey(plate);
      if (existingPlates.has(key))
        err(
          'plate_duplicate_existing',
          field,
          `اللوحة موجودة مسبقاً في البوابة: ${plate}`,
          `Plate already exists in the portal: ${plate}`,
        );
      else if (seenPlates.has(key))
        err(
          'plate_duplicate_in_file',
          field,
          `اللوحة مكررة داخل الملف: ${plate}`,
          `Plate is duplicated within the file: ${plate}`,
        );
      seenPlates.add(key);
    }

    const make = cells.make ?? '';
    const model = cells.model ?? '';
    if (!make)
      err(
        'make_required',
        'make',
        'الشركة المصنّعة مطلوبة.',
        'Make is required.',
      );
    if (!model)
      err('model_required', 'model', 'الموديل مطلوب.', 'Model is required.');

    const year = parseIntField(cells.year ?? '', row, 'year', rowErrors, {
      min: 1980,
      max: maxYear,
      fallback: 0,
    });
    if (!cells.year)
      err('year_required', 'year', 'سنة الصنع مطلوبة.', 'Year is required.');

    const statusRaw = (cells.status ?? '').toLowerCase();
    let status: VehicleStatus = statusRaw
      ? (statusRaw as VehicleStatus)
      : 'available';
    if (statusRaw && !VEHICLE_STATUSES.includes(status))
      err(
        'status_invalid',
        'status',
        `حالة غير صالحة: «${cells.status}» (المسموح: ${VEHICLE_STATUSES.join(' / ')}).`,
        `Invalid status: "${cells.status}" (allowed: ${VEHICLE_STATUSES.join(' / ')}).`,
      );

    const driverCode = cells.driver_code ?? '';
    const driverId = driverCode
      ? (driverByCode.get(driverCode.toUpperCase()) ?? null)
      : null;
    if (driverCode && !driverId)
      err(
        'driver_code_unknown',
        'driver_code',
        `كود السائق غير موجود في البوابة: ${driverCode} (استورد السائقين أولاً).`,
        `Driver code not found in the portal: ${driverCode} (import drivers first).`,
      );
    if (driverId && status !== 'assigned') {
      if (statusRaw && status !== 'available')
        err(
          'status_driver_conflict',
          'status',
          'مركبة مرتبطة بسائق يجب أن تكون حالتها assigned.',
          'A vehicle with a driver must have status "assigned".',
        );
      else {
        status = 'assigned';
        warnings.push(
          issue(
            'status_set_assigned',
            `تم تعيين حالة المركبة ${plateEn} إلى assigned لوجود سائق.`,
            `Vehicle ${plateEn} status set to "assigned" because a driver is linked.`,
            { row, field: 'status' },
          ),
        );
      }
    }
    if (!driverCode && status === 'assigned')
      err(
        'assigned_without_driver',
        'driver_code',
        'الحالة assigned تتطلب driver_code لسائق موجود.',
        'Status "assigned" requires a driver_code of an existing driver.',
      );

    const insuranceExpiryInDays = parseIntField(
      cells.insurance_expiry_days ?? '',
      row,
      'insurance_expiry_days',
      rowErrors,
      { min: -3650, max: 3650, fallback: 365 },
    );
    const inspectionExpiryInDays = parseIntField(
      cells.inspection_expiry_days ?? '',
      row,
      'inspection_expiry_days',
      rowErrors,
      { min: -3650, max: 3650, fallback: 365 },
    );
    const registrationExpiryInDays = parseIntField(
      cells.registration_expiry_days ?? '',
      row,
      'registration_expiry_days',
      rowErrors,
      { min: -3650, max: 3650, fallback: 365 },
    );
    const odometerKm = parseIntField(
      cells.odometer_km ?? '',
      row,
      'odometer_km',
      rowErrors,
      { min: 0, max: 5_000_000, fallback: 0 },
    );

    const chassisMasked = cells.chassis_masked || '••••••';
    if (cells.chassis_masked && looksUnmasked(cells.chassis_masked))
      err(
        'chassis_not_masked',
        'chassis_masked',
        'رقم الهيكل يبدو كاملاً غير مقنّع — استخدم قيمة مقنّعة فقط.',
        'Chassis value looks like a full number — use a masked value only.',
      );

    const ok = !fileBlocked && rowErrors.length === 0;
    preview.push({
      row,
      label:
        [plateEn || plateAr, make, model].filter(Boolean).join(' — ') ||
        `Row ${row}`,
      ok,
      errors: rowErrors,
    });
    errors.push(...rowErrors);
    if (!ok) continue;

    records.push({
      id: uniqueId(`veh-import-${slug(plateEn)}`, takenIds),
      plateAr,
      plateEn,
      make,
      model,
      year,
      colorAr: cells.color_ar || '—',
      colorEn: cells.color_en || '—',
      chassisMasked,
      engineMasked: '••••••',
      status,
      driverId,
      insuranceExpiryInDays,
      inspectionExpiryInDays,
      registrationExpiryInDays,
      odometerKm,
      assignmentHistory: driverId
        ? [
            {
              date: today,
              driverId,
              noteAr: 'إسناد عبر استيراد CSV (تجريبي)',
              noteEn: 'Assigned via CSV import (demo)',
            },
          ]
        : [],
      maintenance: [],
      fuelExpenses: [],
    });
  }

  return {
    records,
    errors,
    warnings,
    preview,
    totalRows: table.rows.length,
  };
}

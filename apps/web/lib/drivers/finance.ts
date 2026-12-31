/**
 * VIVANTIA NOVA — Phase 5 finance/operations modules: Expenses (core
 * module 6), Maintenance (7), Platforms (9). Pure TypeScript logic +
 * fictional demo seed. Master prompt v3.0: expense types fuel | advance |
 * operational | platform_commission (extended here with the rent / fines /
 * insurance / maintenance / other categories the portal needs); maintenance
 * types preventive | emergency | periodic with cost auto-logged as an
 * expense and next-service alerts by km or date; platforms Hungerstation /
 * Jahez / Keeta / Ninja with rate-per-driver + billing cycle settings.
 *
 * Honesty rules enforced here:
 * - Platform rates/commissions are NOT in the spec, so they seed as `null`
 *   (REQUIRED / configurable) — never invented contractual figures. Any
 *   value an Admin/GM types in is a labelled demo setting.
 * - An approved driver-borne expense NEVER silently deducts pay. Where the
 *   spec supports recovery (advances, driver-caused maintenance
 *   chargebacks) it may create a *pending* (advisory) payroll deduction,
 *   which still needs its own deduction approval before the payroll engine
 *   subtracts anything. Payroll rules T1/T2/Freelancer are untouched.
 * - RBAC: Supervisor sees no amounts (view_salary = no) and cannot create,
 *   approve or export expenses; Accountant runs finance (create/approve/
 *   pay/export) but cannot approve payroll (GM/Admin only) and is
 *   read-only on maintenance/platform assignment; platform settings are
 *   Admin/GM only. Client-side gating is demo-only — production must
 *   re-check server-side (Supabase RLS/API).
 */
import type { PayrollDeduction } from './payroll-engine';
import type { Role } from './permissions';

// Role sets mirror the Part 10 matrix in permissions.ts (value imports
// would break `node --test`, which needs explicit .ts extensions that the
// Next/tsconfig setup forbids — same constraint as payroll-runs.ts).
const FINANCE_ROLES: Role[] = ['accountant', 'admin', 'general_manager'];

export type PlatformCode = 'hungerstation' | 'jahez' | 'keeta' | 'ninja';
export const PLATFORM_CODES: PlatformCode[] = [
  'hungerstation',
  'jahez',
  'keeta',
  'ninja',
];

export type ExpenseCategory =
  | 'fuel'
  | 'maintenance'
  | 'rent'
  | 'fines'
  | 'insurance'
  | 'advance'
  | 'operational'
  | 'platform_commission'
  | 'other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'fuel',
  'maintenance',
  'rent',
  'fines',
  'insurance',
  'advance',
  'operational',
  'platform_commission',
  'other',
];

export type ExpenseStatus = 'pending' | 'approved' | 'rejected' | 'paid';

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount: number; // SAR, positive
  driverId: string | null;
  vehicleId: string | null;
  platform: PlatformCode | null;
  status: ExpenseStatus;
  /** Who ultimately bears the cost. 'driver' + advance/maintenance may
   *  create an advisory (pending) payroll deduction — never a silent one. */
  bearer: 'company' | 'driver';
  noteAr: string;
  noteEn: string;
  /** Receipt file NAME only (demo): no file is uploaded or stored. */
  receiptName: string | null;
  maintenanceId: string | null;
  createdBy: string;
}

export type MaintenanceType = 'preventive' | 'emergency' | 'periodic';
export type MaintenanceStatus =
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  driverId: string | null; // reported by / assigned driver
  type: MaintenanceType;
  status: MaintenanceStatus;
  descriptionAr: string;
  descriptionEn: string;
  providerAr: string;
  providerEn: string;
  partsAr: string;
  partsEn: string;
  reportedDate: string;
  scheduledDate: string | null;
  completedDate: string | null;
  odometerKm: number;
  nextServiceKm: number | null;
  nextServiceDate: string | null;
  cost: number; // SAR (estimate while open, final when completed)
  driverCaused: boolean;
  expenseId: string | null; // auto-logged expense on completion
}

export interface PlatformSettings {
  code: PlatformCode;
  /** SAR per driver per billing cycle. null = REQUIRED (not in spec). */
  ratePerDriverSar: number | null;
  /** Percent. null = REQUIRED (not in spec). */
  commissionPercent: number | null;
  billingCycle: 'weekly' | 'monthly' | null;
}

export interface FinanceState {
  expenses: ExpenseRecord[];
  maintenance: MaintenanceRecord[];
  platformSettings: PlatformSettings[];
}

/* ── RBAC helpers (Part 10 matrix + Phase 5 decisions, documented) ──── */

/** Amounts follow view_salary: Supervisor never sees a figure. */
export function canViewAmounts(role: Role): boolean {
  return FINANCE_ROLES.includes(role); // view_salary: Supervisor = no
}
/** Finance creates/edits expenses; Supervisor is read-only (masked). */
export function canCreateExpense(role: Role): boolean {
  return FINANCE_ROLES.includes(role);
}
/** Expense approval follows approve_deductions (Accountant/Admin/GM). */
export function canApproveExpense(role: Role): boolean {
  return FINANCE_ROLES.includes(role); // approve_deductions
}
export function canMarkExpensePaid(role: Role): boolean {
  return FINANCE_ROLES.includes(role); // approve_deductions
}
/** Finance export follows export_payroll; Supervisor cannot export. */
export function canExportFinance(role: Role): boolean {
  return FINANCE_ROLES.includes(role); // export_payroll
}
/** Maintenance is operations: Supervisor/Admin/GM write, Accountant reads. */
export function canManageMaintenance(role: Role): boolean {
  return (
    role === 'supervisor' || role === 'admin' || role === 'general_manager'
  );
}
/** Platform assignment mirrors assign_vehicle (Supervisor/Admin/GM). */
export function canAssignPlatform(role: Role): boolean {
  return role !== 'accountant'; // assign_vehicle
}
/** Rate/commission settings are management configuration: Admin/GM only. */
export function canEditPlatformSettings(role: Role): boolean {
  return role === 'admin' || role === 'general_manager';
}

/* ── Expense logic ──────────────────────────────────────────────────── */

export type ExpenseError =
  | 'amount_invalid'
  | 'date_invalid'
  | 'note_required'
  | 'driver_required'
  | 'forbidden'
  | 'invalid_transition';

export function validateExpense(input: {
  amount: number;
  date: string;
  noteEn: string;
  category: ExpenseCategory;
  bearer: 'company' | 'driver';
  driverId: string | null;
}): ExpenseError | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    return 'amount_invalid';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'date_invalid';
  if (!input.noteEn.trim()) return 'note_required';
  // Driver-borne recovery and advances must name the driver.
  if (
    (input.bearer === 'driver' || input.category === 'advance') &&
    !input.driverId
  )
    return 'driver_required';
  return null;
}

/** pending → approved/rejected; approved → paid. Everything else invalid. */
export function transitionExpense(
  expense: ExpenseRecord,
  action: 'approve' | 'reject' | 'mark_paid',
  role: Role,
): { ok: true; expense: ExpenseRecord } | { ok: false; error: ExpenseError } {
  const allowed =
    action === 'mark_paid' ? canMarkExpensePaid(role) : canApproveExpense(role);
  if (!allowed) return { ok: false, error: 'forbidden' };
  const next: Partial<Record<ExpenseStatus, ExpenseStatus>> =
    action === 'approve'
      ? { pending: 'approved' }
      : action === 'reject'
        ? { pending: 'rejected' }
        : { approved: 'paid' };
  const status = next[expense.status];
  if (!status) return { ok: false, error: 'invalid_transition' };
  return { ok: true, expense: { ...expense, status } };
}

/**
 * Advisory deduction for an approved/paid driver-borne expense, ONLY where
 * the spec supports recovery: advances ("auto-deducted from payroll") and
 * maintenance chargebacks (deduction_source maintenance_chargeback). The
 * deduction is created PENDING: the payroll engine reports pending
 * deductions as advisory and subtracts nothing until a separate deduction
 * approval. Returns null for everything else — no silent pay deduction.
 */
export function advisoryDeductionFor(
  expense: ExpenseRecord,
): PayrollDeduction | null {
  if (expense.status !== 'approved' && expense.status !== 'paid') return null;
  if (expense.bearer !== 'driver' || !expense.driverId) return null;
  if (expense.category !== 'advance' && expense.category !== 'maintenance')
    return null;
  return {
    id: `exp-${expense.id}`,
    source: expense.category === 'advance' ? 'advance' : 'maintenance',
    amount: expense.amount,
    reason: `Expense ${expense.id} (${expense.category}, demo) — pending deduction approval`,
    status: 'pending',
    sourceRecordId: expense.id,
  };
}

/** Counted in totals: approved + paid (pending is exposure, rejected never). */
export const isCounted = (e: ExpenseRecord) =>
  e.status === 'approved' || e.status === 'paid';

export interface ExpenseFilter {
  category?: ExpenseCategory | 'all';
  status?: ExpenseStatus | 'all';
  month?: string; // YYYY-MM
  vehicleId?: string | 'all';
  driverId?: string | 'all';
  platform?: PlatformCode | 'all';
}

export function filterExpenses(
  expenses: ExpenseRecord[],
  f: ExpenseFilter,
): ExpenseRecord[] {
  return expenses.filter(
    (e) =>
      (!f.category || f.category === 'all' || e.category === f.category) &&
      (!f.status || f.status === 'all' || e.status === f.status) &&
      (!f.month || e.date.startsWith(f.month)) &&
      (!f.vehicleId || f.vehicleId === 'all' || e.vehicleId === f.vehicleId) &&
      (!f.driverId || f.driverId === 'all' || e.driverId === f.driverId) &&
      (!f.platform || f.platform === 'all' || e.platform === f.platform),
  );
}

export interface ExpenseTotals {
  countedTotal: number;
  pendingTotal: number;
  countedCount: number;
  pendingCount: number;
  byCategory: { key: ExpenseCategory; count: number; total: number }[];
  byMonth: { key: string; count: number; total: number }[];
  byVehicle: { key: string; count: number; total: number }[];
  byPlatform: { key: string; count: number; total: number }[];
}

function groupTotals<K extends string>(
  rows: ExpenseRecord[],
  keyOf: (e: ExpenseRecord) => K | null,
): { key: K; count: number; total: number }[] {
  const map = new Map<K, { key: K; count: number; total: number }>();
  for (const e of rows) {
    const key = keyOf(e);
    if (!key) continue;
    const row = map.get(key) ?? { key, count: 0, total: 0 };
    row.count += 1;
    row.total += e.amount;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export function expenseTotals(expenses: ExpenseRecord[]): ExpenseTotals {
  const counted = expenses.filter(isCounted);
  const pending = expenses.filter((e) => e.status === 'pending');
  return {
    countedTotal: counted.reduce((s, e) => s + e.amount, 0),
    pendingTotal: pending.reduce((s, e) => s + e.amount, 0),
    countedCount: counted.length,
    pendingCount: pending.length,
    byCategory: groupTotals(counted, (e) => e.category),
    byMonth: groupTotals(counted, (e) => e.date.slice(0, 7)).sort((a, b) =>
      a.key.localeCompare(b.key),
    ),
    byVehicle: groupTotals(counted, (e) => e.vehicleId),
    byPlatform: groupTotals(counted, (e) => e.platform),
  };
}

/* ── Maintenance logic ──────────────────────────────────────────────── */

export type DueState = 'overdue' | 'upcoming' | 'ok' | 'none';

/**
 * Next-service due state from a record's nextServiceDate/Km against today
 * and the vehicle's current odometer. Upcoming = within 14 days or 1,000 km.
 */
export function maintenanceDue(
  record: Pick<MaintenanceRecord, 'nextServiceDate' | 'nextServiceKm'>,
  today: string,
  odometerKm: number,
): { state: DueState; daysLeft: number | null; kmLeft: number | null } {
  const daysLeft = record.nextServiceDate
    ? Math.round(
        (Date.parse(record.nextServiceDate) - Date.parse(today)) / 86_400_000,
      )
    : null;
  const kmLeft =
    record.nextServiceKm !== null ? record.nextServiceKm - odometerKm : null;
  if (daysLeft === null && kmLeft === null)
    return { state: 'none', daysLeft, kmLeft };
  if ((daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0))
    return { state: 'overdue', daysLeft, kmLeft };
  if (
    (daysLeft !== null && daysLeft <= 14) ||
    (kmLeft !== null && kmLeft <= 1000)
  )
    return { state: 'upcoming', daysLeft, kmLeft };
  return { state: 'ok', daysLeft, kmLeft };
}

/** Latest completed record carrying a next-service marker, per vehicle. */
export function nextServiceRecord(
  records: MaintenanceRecord[],
  vehicleId: string,
): MaintenanceRecord | null {
  const rows = records
    .filter(
      (r) =>
        r.vehicleId === vehicleId &&
        r.status === 'completed' &&
        (r.nextServiceDate || r.nextServiceKm !== null),
    )
    .sort((a, b) =>
      (b.completedDate ?? '').localeCompare(a.completedDate ?? ''),
    );
  return rows[0] ?? null;
}

export function maintenanceCostByVehicle(
  records: MaintenanceRecord[],
): { vehicleId: string; count: number; total: number }[] {
  const map = new Map<
    string,
    { vehicleId: string; count: number; total: number }
  >();
  for (const r of records.filter((x) => x.status === 'completed')) {
    const row = map.get(r.vehicleId) ?? {
      vehicleId: r.vehicleId,
      count: 0,
      total: 0,
    };
    row.count += 1;
    row.total += r.cost;
    map.set(r.vehicleId, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/**
 * Complete a maintenance job: cost is auto-logged as a PENDING expense
 * (spec module 7) for finance approval — driver-borne only when the job is
 * marked driver-caused, and even then recovery stays advisory (above).
 */
export function completeMaintenance(
  record: MaintenanceRecord,
  input: { date: string; cost: number; odometerKm: number },
  role: Role,
):
  | { ok: true; record: MaintenanceRecord; expense: ExpenseRecord }
  | { ok: false; error: ExpenseError } {
  if (!canManageMaintenance(role)) return { ok: false, error: 'forbidden' };
  if (record.status !== 'scheduled' && record.status !== 'in_progress')
    return { ok: false, error: 'invalid_transition' };
  if (!Number.isFinite(input.cost) || input.cost < 0)
    return { ok: false, error: 'amount_invalid' };
  const expense: ExpenseRecord = {
    id: `exp-mnt-${record.id}`,
    date: input.date,
    category: 'maintenance',
    amount: input.cost,
    driverId: record.driverId,
    vehicleId: record.vehicleId,
    platform: null,
    status: 'pending',
    bearer: record.driverCaused ? 'driver' : 'company',
    noteAr: `صيانة: ${record.descriptionAr} (تجريبي)`,
    noteEn: `Maintenance: ${record.descriptionEn} (demo)`,
    receiptName: null,
    maintenanceId: record.id,
    createdBy: 'maintenance-module (demo)',
  };
  return {
    ok: true,
    expense,
    record: {
      ...record,
      status: 'completed',
      completedDate: input.date,
      cost: input.cost,
      odometerKm: input.odometerKm,
      expenseId: expense.id,
    },
  };
}

/* ── Platform logic ─────────────────────────────────────────────────── */

export interface PlatformDriverLike {
  platform: PlatformCode;
  status: string;
  ordersThisMonth: number;
  category: string;
}

export interface PlatformSummary {
  code: PlatformCode;
  drivers: number;
  activeDrivers: number;
  orders: number;
  avgOrdersPerActive: number;
  expenseTotal: number; // counted expenses tagged to the platform
  settings: PlatformSettings;
  /** rate × active drivers, only when a rate is configured; else null. */
  estimatedCycleValue: number | null;
}

export function platformSummaries(
  drivers: PlatformDriverLike[],
  expenses: ExpenseRecord[],
  settings: PlatformSettings[],
): PlatformSummary[] {
  return PLATFORM_CODES.map((code) => {
    const rows = drivers.filter((d) => d.platform === code);
    const active = rows.filter((d) => d.status === 'active');
    const orders = rows.reduce((s, d) => s + d.ordersThisMonth, 0);
    const s =
      settings.find((x) => x.code === code) ??
      ({
        code,
        ratePerDriverSar: null,
        commissionPercent: null,
        billingCycle: null,
      } as PlatformSettings);
    return {
      code,
      drivers: rows.length,
      activeDrivers: active.length,
      orders,
      avgOrdersPerActive:
        active.length === 0 ? 0 : Math.round(orders / active.length),
      expenseTotal: expenses
        .filter((e) => e.platform === code && isCounted(e))
        .reduce((sum, e) => sum + e.amount, 0),
      settings: s,
      estimatedCycleValue:
        s.ratePerDriverSar === null ? null : s.ratePerDriverSar * active.length,
    };
  });
}

/* ── Demo seed (deterministic offsets from today; all fictional) ────── */

function isoOffset(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function seedFinance(today: string): FinanceState {
  const d = (offset: number) => isoOffset(today, offset);
  const exp = (
    partial: Partial<ExpenseRecord> &
      Pick<ExpenseRecord, 'id' | 'date' | 'category' | 'amount' | 'status'>,
  ): ExpenseRecord => ({
    driverId: null,
    vehicleId: null,
    platform: null,
    bearer: 'company',
    noteAr: 'مصروف تجريبي',
    noteEn: 'Demo expense',
    receiptName: null,
    maintenanceId: null,
    createdBy: 'Accountant (demo)',
    ...partial,
  });
  const expenses: ExpenseRecord[] = [
    exp({
      id: 'exp-001',
      date: d(-3),
      category: 'fuel',
      amount: 340,
      status: 'paid',
      driverId: 'drv-001',
      vehicleId: 'veh-001',
      platform: 'hungerstation',
      noteAr: 'وقود (تجريبي)',
      noteEn: 'Fuel (demo)',
      receiptName: 'fuel-receipt-demo.pdf',
    }),
    exp({
      id: 'exp-002',
      date: d(-5),
      category: 'fuel',
      amount: 295,
      status: 'approved',
      driverId: 'drv-002',
      vehicleId: 'veh-002',
      platform: 'jahez',
      noteAr: 'وقود (تجريبي)',
      noteEn: 'Fuel (demo)',
    }),
    exp({
      id: 'exp-003',
      date: d(-2),
      category: 'fuel',
      amount: 310,
      status: 'pending',
      driverId: 'drv-003',
      vehicleId: 'veh-003',
      platform: 'keeta',
      noteAr: 'وقود بانتظار الاعتماد (تجريبي)',
      noteEn: 'Fuel awaiting approval (demo)',
      receiptName: 'fuel-demo.jpg',
    }),
    exp({
      id: 'exp-004',
      date: d(-9),
      category: 'maintenance',
      amount: 450,
      status: 'paid',
      driverId: 'drv-001',
      vehicleId: 'veh-001',
      noteAr: 'صيانة دورية (تجريبية)',
      noteEn: 'Periodic service (demo)',
      maintenanceId: 'mnt-001',
    }),
    exp({
      id: 'exp-005',
      date: d(-14),
      category: 'rent',
      amount: 1700,
      status: 'approved',
      vehicleId: 'veh-004',
      platform: 'ninja',
      noteAr: 'إيجار مركبة (تجريبي)',
      noteEn: 'Vehicle rent (demo)',
    }),
    exp({
      id: 'exp-006',
      date: d(-6),
      category: 'insurance',
      amount: 1200,
      status: 'approved',
      vehicleId: 'veh-002',
      noteAr: 'تجديد تأمين (تجريبي)',
      noteEn: 'Insurance renewal (demo)',
    }),
    exp({
      id: 'exp-007',
      date: d(-4),
      category: 'fines',
      amount: 150,
      status: 'pending',
      driverId: 'drv-001',
      vehicleId: 'veh-001',
      platform: 'hungerstation',
      noteAr: 'مخالفة مرورية بانتظار المراجعة (تجريبية)',
      noteEn: 'Traffic fine under review (demo)',
    }),
    exp({
      id: 'exp-008',
      date: d(-11),
      category: 'advance',
      amount: 200,
      status: 'approved',
      driverId: 'drv-002',
      platform: 'jahez',
      bearer: 'driver',
      noteAr: 'سلفة سائق (تجريبية)',
      noteEn: 'Driver advance / salaf (demo)',
    }),
    exp({
      id: 'exp-009',
      date: d(-7),
      category: 'operational',
      amount: 480,
      status: 'paid',
      platform: 'keeta',
      noteAr: 'مصروفات تشغيلية (تجريبية)',
      noteEn: 'Operational costs (demo)',
    }),
    exp({
      id: 'exp-010',
      date: d(-8),
      category: 'platform_commission',
      amount: 0,
      status: 'rejected',
      platform: 'hungerstation',
      noteAr: 'عمولة منصة مرفوضة — بانتظار العقد (تجريبي)',
      noteEn: 'Platform commission rejected — awaiting contract (demo)',
    }),
    exp({
      id: 'exp-011',
      date: d(-38),
      category: 'fuel',
      amount: 365,
      status: 'paid',
      driverId: 'drv-008',
      vehicleId: 'veh-006',
      platform: 'ninja',
      noteAr: 'وقود الشهر الماضي (تجريبي)',
      noteEn: 'Prior-month fuel (demo)',
    }),
    exp({
      id: 'exp-012',
      date: d(-40),
      category: 'maintenance',
      amount: 120,
      status: 'paid',
      driverId: 'drv-004',
      vehicleId: 'veh-004',
      bearer: 'driver',
      noteAr: 'إصلاح بسبب السائق (تجريبي)',
      noteEn: 'Driver-caused repair (demo)',
      maintenanceId: 'mnt-002',
    }),
    exp({
      id: 'exp-013',
      date: d(-1),
      category: 'other',
      amount: 95,
      status: 'pending',
      platform: 'jahez',
      noteAr: 'مصروف آخر بانتظار الاعتماد (تجريبي)',
      noteEn: 'Other expense awaiting approval (demo)',
    }),
    exp({
      id: 'exp-014',
      date: d(-20),
      category: 'insurance',
      amount: 950,
      status: 'paid',
      vehicleId: 'veh-005',
      platform: 'keeta',
      noteAr: 'تأمين مركبة (تجريبي)',
      noteEn: 'Vehicle insurance (demo)',
    }),
  ];
  const mnt = (
    partial: Partial<MaintenanceRecord> &
      Pick<MaintenanceRecord, 'id' | 'vehicleId' | 'type' | 'status'>,
  ): MaintenanceRecord => ({
    driverId: null,
    descriptionAr: 'صيانة تجريبية',
    descriptionEn: 'Demo maintenance',
    providerAr: 'ورشة تجريبية',
    providerEn: 'Demo workshop',
    partsAr: '—',
    partsEn: '—',
    reportedDate: d(-10),
    scheduledDate: null,
    completedDate: null,
    odometerKm: 0,
    nextServiceKm: null,
    nextServiceDate: null,
    cost: 0,
    driverCaused: false,
    expenseId: null,
    ...partial,
  });
  const maintenance: MaintenanceRecord[] = [
    mnt({
      id: 'mnt-001',
      vehicleId: 'veh-001',
      driverId: 'drv-001',
      type: 'periodic',
      status: 'completed',
      descriptionAr: 'صيانة دورية (تجريبية)',
      descriptionEn: 'Periodic service (demo)',
      reportedDate: d(-12),
      completedDate: d(-9),
      odometerKm: 83500,
      nextServiceKm: 93500,
      nextServiceDate: d(80),
      cost: 450,
      partsAr: 'زيت وفلاتر (تجريبي)',
      partsEn: 'Oil + filters (demo)',
      expenseId: 'exp-004',
    }),
    mnt({
      id: 'mnt-002',
      vehicleId: 'veh-004',
      driverId: 'drv-004',
      type: 'emergency',
      status: 'completed',
      descriptionAr: 'إصلاح بسبب السائق (تجريبي)',
      descriptionEn: 'Driver-caused repair (demo)',
      reportedDate: d(-42),
      completedDate: d(-40),
      odometerKm: 157800,
      nextServiceKm: 167800,
      nextServiceDate: d(55),
      cost: 120,
      driverCaused: true,
      expenseId: 'exp-012',
    }),
    mnt({
      id: 'mnt-003',
      vehicleId: 'veh-008',
      type: 'emergency',
      status: 'in_progress',
      descriptionAr: 'عطل ناقل حركة (تجريبي)',
      descriptionEn: 'Transmission fault (demo)',
      reportedDate: d(-5),
      scheduledDate: d(-4),
      odometerKm: 196730,
      cost: 1850,
      partsAr: 'بانتظار قطع (تجريبي)',
      partsEn: 'Awaiting parts (demo)',
    }),
    mnt({
      id: 'mnt-004',
      vehicleId: 'veh-002',
      driverId: 'drv-002',
      type: 'periodic',
      status: 'scheduled',
      descriptionAr: 'صيانة دورية مجدولة (تجريبية)',
      descriptionEn: 'Scheduled periodic service (demo)',
      reportedDate: d(-3),
      scheduledDate: d(4),
      odometerKm: 121540,
      nextServiceKm: 121000,
      nextServiceDate: d(-2),
      cost: 420,
    }),
    mnt({
      id: 'mnt-005',
      vehicleId: 'veh-003',
      driverId: 'drv-003',
      type: 'preventive',
      status: 'scheduled',
      descriptionAr: 'فحص وقائي (تجريبي)',
      descriptionEn: 'Preventive inspection (demo)',
      reportedDate: d(-2),
      scheduledDate: d(9),
      odometerKm: 68930,
      nextServiceKm: 69500,
      nextServiceDate: d(10),
      cost: 250,
    }),
    mnt({
      id: 'mnt-006',
      vehicleId: 'veh-006',
      driverId: 'drv-008',
      type: 'periodic',
      status: 'completed',
      descriptionAr: 'صيانة دورية (تجريبية)',
      descriptionEn: 'Periodic service (demo)',
      reportedDate: d(-50),
      completedDate: d(-48),
      odometerKm: 28000,
      nextServiceKm: 38000,
      nextServiceDate: d(120),
      cost: 390,
      partsAr: 'زيت وفلاتر (تجريبي)',
      partsEn: 'Oil + filters (demo)',
    }),
    mnt({
      id: 'mnt-007',
      vehicleId: 'veh-005',
      driverId: 'drv-007',
      type: 'preventive',
      status: 'completed',
      descriptionAr: 'فحص إطارات (تجريبي)',
      descriptionEn: 'Tyre inspection (demo)',
      reportedDate: d(-18),
      completedDate: d(-17),
      odometerKm: 96800,
      nextServiceKm: 97500,
      nextServiceDate: d(6),
      cost: 180,
    }),
    mnt({
      id: 'mnt-008',
      vehicleId: 'veh-007',
      type: 'preventive',
      status: 'scheduled',
      descriptionAr: 'تجهيز مركبة متاحة (تجريبي)',
      descriptionEn: 'Prepare available vehicle (demo)',
      reportedDate: d(-1),
      scheduledDate: d(15),
      odometerKm: 12480,
      nextServiceKm: 20000,
      nextServiceDate: d(90),
      cost: 300,
    }),
  ];
  return {
    expenses,
    maintenance,
    // Spec gives no rates: REQUIRED/configurable, never invented.
    platformSettings: PLATFORM_CODES.map((code) => ({
      code,
      ratePerDriverSar: null,
      commissionPercent: null,
      billingCycle: null,
    })),
  };
}

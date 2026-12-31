/**
 * VIVANTIA NOVA — Drivers Portal Phase 4: payroll runs, payslips, reports.
 *
 * Pure TypeScript logic, no I/O, no runtime imports. The payroll engine is
 * injected (`PayrollEngine`) because this module is unit-tested directly
 * under `node --test` (which needs explicit `.ts` import extensions) while
 * the Next.js/tsconfig setup forbids them (TS5097); type-only imports are
 * erased in both worlds. Callers pass `calculateDriverPayroll`.
 *
 * Workflow: draft -> calculated -> pending_approval -> approved -> paid.
 * Approved/paid runs are LOCKED (immutable). Recalculation is allowed only
 * before approval; recalculating a pending-approval run returns it to
 * `calculated` so it must be submitted again.
 *
 * RBAC (master prompt Part 10 + founder instruction for Phase 4):
 * - calculate / submit / create: Accountant, Admin, GM (never Supervisor).
 * - approve payroll: GM or Admin (founder decision 2026-12-31, resolving
 *   the Part 10 discrepancy; previously enforced GM-only). Accountant and
 *   Supervisor can never approve.
 * - mark paid: GM or Admin (payment release is a management action;
 *   Accountant prepares/exports but does not release payment).
 * - Supervisor: period + orders only, no amounts, no export, no payslip.
 */
import type {
  DriverCategory,
  PayrollDeduction,
  PayrollInput,
  PayrollResult,
  PayrollRule,
} from './payroll-engine';
import type { Role } from './permissions';

export type PayrollEngine = (input: PayrollInput) => PayrollResult;

export type RunStatus =
  | 'draft'
  | 'calculated'
  | 'pending_approval'
  | 'approved'
  | 'paid';

export type RunAction = 'calculate' | 'submit' | 'approve' | 'mark_paid';

export type RunError =
  | 'forbidden_role'
  | 'invalid_transition'
  | 'locked'
  | 'duplicate_period'
  | 'invalid_period';

export type RunResult =
  | { ok: true; run: PayrollRun }
  | { ok: false; error: RunError };

export interface RunLineDeduction {
  id: string;
  source: PayrollDeduction['source'];
  amount: number;
  reason: string;
  sourceRecordId?: string;
}

export interface PayrollRunLine {
  driverId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  category: DriverCategory;
  platform: string;
  orders: number;
  /** T1 target / T2 threshold / freelancer target; null if none. */
  targetOrders: number | null;
  baseAmount: number;
  ordersBonus: number;
  ordersDeduction: number;
  /** T2 car-rent (or freelancer fixed package) deduction. */
  packageDeduction: number;
  deductionLines: RunLineDeduction[];
  /** Subset of deductionLines with source 'advance'. */
  advancesTotal: number;
  otherDeductionsTotal: number;
  grossEarnings: number;
  totalDeductions: number;
  netPayroll: number;
  minimumFloorApplied: boolean;
  /** Pending deductions total: advisory only, never subtracted. */
  advisoryTotal: number;
  attendance: {
    present: number;
    absent: number;
    late: number;
    rate: number;
  } | null;
  vehiclePlate: string | null;
  supervisorAr: string;
  supervisorEn: string;
  joinDate: string;
  /** Masked at rest — full identifiers never enter a run line. */
  iqamaMasked: string;
  ibanMasked: string;
}

export interface RunTotals {
  drivers: number;
  orders: number;
  grossEarnings: number;
  totalDeductions: number;
  netPayroll: number;
}

export interface RunHistoryEntry {
  action: RunAction | 'create';
  from: RunStatus | null;
  to: RunStatus;
  actorRole: Role;
  actorLabel: string;
  at: string; // ISO timestamp (demo clock in the demo UI)
}

export interface PayrollRun {
  id: string;
  period: string; // YYYY-MM
  status: RunStatus;
  lines: PayrollRunLine[];
  totals: RunTotals;
  createdBy: string;
  createdAt: string;
  calculatedBy?: string;
  calculatedAt?: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  paidBy?: string;
  paidAt?: string;
  history: RunHistoryEntry[];
}

/** Per-driver inputs assembled by the caller from shared demo state. */
export interface RunDriverInput {
  driverId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  category: DriverCategory;
  platform: string;
  orders: number;
  deductions: PayrollDeduction[];
  rule?: PayrollRule;
  attendance: PayrollRunLine['attendance'];
  vehiclePlate: string | null;
  supervisorAr: string;
  supervisorEn: string;
  joinDate: string;
  iqamaMasked: string;
  ibanMasked: string;
}

/* ── RBAC guards ─────────────────────────────────────────────────────── */

export const canCreateRun = (role: Role) => role !== 'supervisor';
export const canCalculateRun = (role: Role) => role !== 'supervisor';
export const canSubmitRun = (role: Role) => role !== 'supervisor';
/** GM or Admin — founder decision 2026-12-31. See header. */
export const canApproveRun = (role: Role) =>
  role === 'general_manager' || role === 'admin';
export const canMarkPaid = (role: Role) =>
  role === 'general_manager' || role === 'admin';
export const canExportPayroll = (role: Role) => role !== 'supervisor';
export const canViewPayslip = (role: Role) => role !== 'supervisor';
export const isLocked = (run: PayrollRun) =>
  run.status === 'approved' || run.status === 'paid';

export function canPerform(role: Role, action: RunAction): boolean {
  switch (action) {
    case 'calculate':
      return canCalculateRun(role);
    case 'submit':
      return canSubmitRun(role);
    case 'approve':
      return canApproveRun(role);
    case 'mark_paid':
      return canMarkPaid(role);
  }
}

/** Status a run moves to for an action, or null if not allowed from here. */
export function nextStatus(
  status: RunStatus,
  action: RunAction,
): RunStatus | null {
  switch (action) {
    case 'calculate':
      // Recalculation allowed pre-approval; pending -> back to calculated.
      return status === 'draft' ||
        status === 'calculated' ||
        status === 'pending_approval'
        ? 'calculated'
        : null;
    case 'submit':
      return status === 'calculated' ? 'pending_approval' : null;
    case 'approve':
      return status === 'pending_approval' ? 'approved' : null;
    case 'mark_paid':
      return status === 'approved' ? 'paid' : null;
  }
}

/* ── Line + run construction ─────────────────────────────────────────── */

const round2 = (n: number) => Math.round(n * 100) / 100;

function targetFor(input: RunDriverInput): number | null {
  if (input.category === 'sponsored_t1') return input.rule?.targetOrders ?? 450;
  if (input.category === 'sponsored_t2')
    return input.rule?.thresholdOrders ?? 400;
  return input.rule?.freelancer?.targetOrders ?? null;
}

export function buildRunLine(
  input: RunDriverInput,
  engine: PayrollEngine,
): PayrollRunLine {
  const r = engine({
    category: input.category,
    ordersAchieved: input.orders,
    deductions: input.deductions,
    rule: input.rule,
  });
  const deductionLines: RunLineDeduction[] = r.appliedDeductions.map((d) => ({
    id: d.id,
    source: d.source,
    amount: Math.max(0, d.amount),
    reason: d.reason,
    sourceRecordId: d.sourceRecordId,
  }));
  return {
    driverId: input.driverId,
    code: input.code,
    nameAr: input.nameAr,
    nameEn: input.nameEn,
    category: input.category,
    platform: input.platform,
    orders: r.ordersAchieved,
    targetOrders: targetFor(input),
    baseAmount: r.baseAmount,
    ordersBonus: r.ordersBonus,
    ordersDeduction: r.ordersDeduction,
    packageDeduction: r.packageDeduction,
    deductionLines,
    advancesTotal: round2(
      deductionLines
        .filter((d) => d.source === 'advance')
        .reduce((s, d) => s + d.amount, 0),
    ),
    otherDeductionsTotal: r.otherDeductionsTotal,
    grossEarnings: r.grossEarnings,
    totalDeductions: r.totalDeductions,
    netPayroll: r.netPayroll,
    minimumFloorApplied: r.minimumFloorApplied,
    advisoryTotal: round2(
      r.advisoryDeductions.reduce((s, d) => s + Math.max(0, d.amount), 0),
    ),
    attendance: input.attendance,
    vehiclePlate: input.vehiclePlate,
    supervisorAr: input.supervisorAr,
    supervisorEn: input.supervisorEn,
    joinDate: input.joinDate,
    iqamaMasked: input.iqamaMasked,
    ibanMasked: input.ibanMasked,
  };
}

export function totalsFor(lines: PayrollRunLine[]): RunTotals {
  return {
    drivers: lines.length,
    orders: lines.reduce((s, l) => s + l.orders, 0),
    grossEarnings: round2(lines.reduce((s, l) => s + l.grossEarnings, 0)),
    totalDeductions: round2(lines.reduce((s, l) => s + l.totalDeductions, 0)),
    netPayroll: round2(lines.reduce((s, l) => s + l.netPayroll, 0)),
  };
}

export const isValidPeriod = (period: string) =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(period);

export function previousPeriod(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function createRun(
  existing: PayrollRun[],
  period: string,
  role: Role,
  actorLabel: string,
  at: string,
): RunResult {
  if (!isValidPeriod(period)) return { ok: false, error: 'invalid_period' };
  if (!canCreateRun(role)) return { ok: false, error: 'forbidden_role' };
  if (existing.some((r) => r.period === period))
    return { ok: false, error: 'duplicate_period' };
  return {
    ok: true,
    run: {
      id: `run-${period}`,
      period,
      status: 'draft',
      lines: [],
      totals: totalsFor([]),
      createdBy: actorLabel,
      createdAt: at,
      history: [
        {
          action: 'create',
          from: null,
          to: 'draft',
          actorRole: role,
          actorLabel,
          at,
        },
      ],
    },
  };
}

/**
 * Calculate (or recalculate) a run's lines from current inputs.
 * Locked (approved/paid) runs can never be recalculated.
 */
export function calculateRun(
  run: PayrollRun,
  inputs: RunDriverInput[],
  engine: PayrollEngine,
  role: Role,
  actorLabel: string,
  at: string,
): RunResult {
  if (isLocked(run)) return { ok: false, error: 'locked' };
  if (!canCalculateRun(role)) return { ok: false, error: 'forbidden_role' };
  const to = nextStatus(run.status, 'calculate');
  if (!to) return { ok: false, error: 'invalid_transition' };
  const lines = inputs.map((i) => buildRunLine(i, engine));
  return {
    ok: true,
    run: {
      ...run,
      status: to,
      lines,
      totals: totalsFor(lines),
      calculatedBy: actorLabel,
      calculatedAt: at,
      // Recalculation invalidates any earlier submission.
      submittedBy: undefined,
      submittedAt: undefined,
      history: [
        ...run.history,
        {
          action: 'calculate',
          from: run.status,
          to,
          actorRole: role,
          actorLabel,
          at,
        },
      ],
    },
  };
}

/** Submit / approve / mark-paid transitions with role + status guards. */
export function transitionRun(
  run: PayrollRun,
  action: Exclude<RunAction, 'calculate'>,
  role: Role,
  actorLabel: string,
  at: string,
): RunResult {
  if (!canPerform(role, action)) return { ok: false, error: 'forbidden_role' };
  const to = nextStatus(run.status, action);
  if (!to) return { ok: false, error: 'invalid_transition' };
  const stamp =
    action === 'submit'
      ? { submittedBy: actorLabel, submittedAt: at }
      : action === 'approve'
        ? { approvedBy: actorLabel, approvedAt: at }
        : { paidBy: actorLabel, paidAt: at };
  return {
    ok: true,
    run: {
      ...run,
      status: to,
      ...stamp,
      history: [
        ...run.history,
        {
          action,
          from: run.status,
          to,
          actorRole: role,
          actorLabel,
          at,
        },
      ],
    },
  };
}

/** Guard for any direct line mutation: locked runs reject all changes. */
export function replaceRunLines(
  run: PayrollRun,
  lines: PayrollRunLine[],
): RunResult {
  if (isLocked(run)) return { ok: false, error: 'locked' };
  return { ok: true, run: { ...run, lines, totals: totalsFor(lines) } };
}

/* ── Aggregates (reports) ────────────────────────────────────────────── */

export interface AggregateRow {
  key: string;
  drivers: number;
  orders: number;
  grossEarnings: number;
  totalDeductions: number;
  netPayroll: number;
}

function aggregate(
  lines: PayrollRunLine[],
  keyOf: (l: PayrollRunLine) => string,
): AggregateRow[] {
  const map = new Map<string, AggregateRow>();
  for (const l of lines) {
    const key = keyOf(l);
    const row = map.get(key) ?? {
      key,
      drivers: 0,
      orders: 0,
      grossEarnings: 0,
      totalDeductions: 0,
      netPayroll: 0,
    };
    row.drivers += 1;
    row.orders += l.orders;
    row.grossEarnings = round2(row.grossEarnings + l.grossEarnings);
    row.totalDeductions = round2(row.totalDeductions + l.totalDeductions);
    row.netPayroll = round2(row.netPayroll + l.netPayroll);
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export const aggregateByCategory = (lines: PayrollRunLine[]) =>
  aggregate(lines, (l) => l.category);
export const aggregateByPlatform = (lines: PayrollRunLine[]) =>
  aggregate(lines, (l) => l.platform);

export interface MonthRow {
  period: string;
  status: RunStatus;
  drivers: number;
  orders: number;
  grossEarnings: number;
  totalDeductions: number;
  netPayroll: number;
}

export function aggregateByMonth(runs: PayrollRun[]): MonthRow[] {
  return [...runs]
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((r) => ({ period: r.period, status: r.status, ...r.totals }));
}

/** Deduction totals by source across run lines (applied only). */
export function deductionTotalsBySource(
  lines: PayrollRunLine[],
): { source: string; count: number; amount: number }[] {
  const map = new Map<
    string,
    { source: string; count: number; amount: number }
  >();
  const add = (source: string, amount: number) => {
    const row = map.get(source) ?? { source, count: 0, amount: 0 };
    row.count += 1;
    row.amount = round2(row.amount + amount);
    map.set(source, row);
  };
  for (const l of lines) {
    if (l.ordersDeduction > 0) add('orders_under_target', l.ordersDeduction);
    if (l.packageDeduction > 0)
      add(
        l.category === 'sponsored_t2' ? 'car_rent_t2' : 'package',
        l.packageDeduction,
      );
    for (const d of l.deductionLines) add(d.source, d.amount);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/* ── Payslip (master prompt 5.5) ─────────────────────────────────────── */

export interface PayslipLine {
  key: string;
  labelAr: string;
  labelEn: string;
  amount: number;
  /** Source reference, e.g. violation/deduction record id. */
  reference?: string;
}

export interface Payslip {
  docNumber: string;
  period: string;
  runStatus: RunStatus;
  driverCode: string;
  nameAr: string;
  nameEn: string;
  category: DriverCategory;
  joinDate: string;
  supervisorAr: string;
  supervisorEn: string;
  iqamaMasked: string;
  ibanMasked: string;
  orders: number;
  targetOrders: number | null;
  earnings: PayslipLine[];
  deductions: PayslipLine[];
  totalEarnings: number;
  totalDeductions: number;
  netPayable: number;
  preparedBy?: string;
  approvedBy?: string;
}

const DEDUCTION_LABELS: Record<string, [string, string]> = {
  violations: ['مخالفات', 'Violations'],
  penalties: ['جزاءات', 'Penalties'],
  vehicle_damage: ['أضرار مركبة', 'Vehicle damage'],
  maintenance: ['صيانة', 'Maintenance'],
  advance: ['سلفة', 'Advance recovery'],
  absence: ['غياب', 'Absence'],
  misc: ['خصم آخر', 'Other deduction'],
};

/**
 * Payslip figures come straight from the run line, which came straight
 * from the engine — totals therefore always reconcile with the run.
 * A floor adjustment earnings line is added when the minimum floor
 * lifted net above gross - deductions, so the printed arithmetic holds.
 */
export function buildPayslip(run: PayrollRun, line: PayrollRunLine): Payslip {
  const earnings: PayslipLine[] = [
    {
      key: 'base',
      labelAr:
        line.category === 'sponsored_t2'
          ? 'الباقة الكاملة'
          : line.category === 'freelancer'
            ? 'الأجر الأساسي / بالطلب'
            : 'الراتب الأساسي',
      labelEn:
        line.category === 'sponsored_t2'
          ? 'Full package'
          : line.category === 'freelancer'
            ? 'Base / per-order pay'
            : 'Base salary',
      amount: line.baseAmount,
    },
  ];
  if (line.ordersBonus > 0)
    earnings.push({
      key: 'orders_bonus',
      labelAr: 'مكافأة الطلبات الإضافية',
      labelEn: 'Orders bonus',
      amount: line.ordersBonus,
    });
  const floorAdjustment = round2(
    line.netPayroll - (line.grossEarnings - line.totalDeductions),
  );
  if (floorAdjustment > 0)
    earnings.push({
      key: 'floor_adjustment',
      labelAr: 'تسوية الحد الأدنى للصافي',
      labelEn: 'Minimum-net floor adjustment',
      amount: floorAdjustment,
    });

  const deductions: PayslipLine[] = [];
  if (line.ordersDeduction > 0)
    deductions.push({
      key: 'orders_deduction',
      labelAr: 'خصم عدم بلوغ هدف الطلبات',
      labelEn: 'Under-target orders deduction',
      amount: line.ordersDeduction,
    });
  if (line.packageDeduction > 0)
    deductions.push({
      key: 'package_deduction',
      labelAr:
        line.category === 'sponsored_t2'
          ? 'إيجار السيارة (دون حد الطلبات)'
          : 'خصم الباقة',
      labelEn:
        line.category === 'sponsored_t2'
          ? 'Car rent (below order threshold)'
          : 'Package deduction',
      amount: line.packageDeduction,
    });
  for (const d of line.deductionLines) {
    const [labelAr, labelEn] = DEDUCTION_LABELS[d.source] ?? [
      d.source,
      d.source,
    ];
    deductions.push({
      key: `deduction_${d.id}`,
      labelAr,
      labelEn,
      amount: d.amount,
      reference: d.sourceRecordId ?? d.id,
    });
  }

  return {
    docNumber: `PAY-${run.period.replace('-', '')}-${line.code}`,
    period: run.period,
    runStatus: run.status,
    driverCode: line.code,
    nameAr: line.nameAr,
    nameEn: line.nameEn,
    category: line.category,
    joinDate: line.joinDate,
    supervisorAr: line.supervisorAr,
    supervisorEn: line.supervisorEn,
    iqamaMasked: line.iqamaMasked,
    ibanMasked: line.ibanMasked,
    orders: line.orders,
    targetOrders: line.targetOrders,
    earnings,
    deductions,
    totalEarnings: round2(earnings.reduce((s, l) => s + l.amount, 0)),
    totalDeductions: round2(deductions.reduce((s, l) => s + l.amount, 0)),
    netPayable: line.netPayroll,
    preparedBy: run.calculatedBy,
    approvedBy: run.approvedBy,
  };
}

/* ── Demo seed ───────────────────────────────────────────────────────── */

/**
 * Deterministic demo seed: prior period run taken through the full
 * workflow to `paid`, current period run `calculated`. Actor labels and
 * timestamps are demo values derived from the period.
 */
export function seedDemoRuns(
  currentPeriod: string,
  priorInputs: RunDriverInput[],
  currentInputs: RunDriverInput[],
  engine: PayrollEngine,
): PayrollRun[] {
  const prior = previousPeriod(currentPeriod);
  const runs: PayrollRun[] = [];

  const must = (r: RunResult): PayrollRun => {
    if (!r.ok) throw new Error(`seed run failed: ${r.error}`);
    return r.run;
  };

  let priorRun = must(
    createRun(
      runs,
      prior,
      'accountant',
      'Demo Accountant',
      `${prior}-25T09:00:00`,
    ),
  );
  priorRun = must(
    calculateRun(
      priorRun,
      priorInputs,
      engine,
      'accountant',
      'Demo Accountant',
      `${prior}-26T10:00:00`,
    ),
  );
  priorRun = must(
    transitionRun(
      priorRun,
      'submit',
      'accountant',
      'Demo Accountant',
      `${prior}-27T09:00:00`,
    ),
  );
  priorRun = must(
    transitionRun(
      priorRun,
      'approve',
      'general_manager',
      'Demo GM',
      `${prior}-28T09:00:00`,
    ),
  );
  priorRun = must(
    transitionRun(
      priorRun,
      'mark_paid',
      'admin',
      'Demo Admin',
      `${prior}-28T12:00:00`,
    ),
  );
  runs.push(priorRun);

  let currentRun = must(
    createRun(
      runs,
      currentPeriod,
      'accountant',
      'Demo Accountant',
      `${currentPeriod}-01T09:00:00`,
    ),
  );
  currentRun = must(
    calculateRun(
      currentRun,
      currentInputs,
      engine,
      'accountant',
      'Demo Accountant',
      `${currentPeriod}-15T10:00:00`,
    ),
  );
  runs.push(currentRun);
  return runs;
}

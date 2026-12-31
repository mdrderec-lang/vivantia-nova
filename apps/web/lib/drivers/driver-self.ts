/**
 * VIVANTIA NOVA — Phase 10 driver self-service logic.
 *
 * Pure TypeScript, no I/O, no runtime imports (engine/payslip builders are
 * injected, same pattern as payroll-runs.ts, so this file is unit-testable
 * under `node --test`).
 *
 * ISOLATION CONTRACT: every selector takes the signed-in driver's id and
 * returns ONLY that driver's records. There is deliberately no selector
 * that returns fleet totals, other drivers, settings, audit entries or
 * expense approvals — the driver shell cannot render what it cannot read.
 * This is demo UI gating only; production must enforce the same isolation
 * server-side (Supabase Auth + RLS `driver_id = auth driver`), because
 * client-side filtering is never a security boundary.
 */
import type { DemoDriver } from './demo-data';
import type {
  AttendanceRecord,
  DemoVehicle,
  ViolationRecord,
} from './operations';
import type {
  DriverCategory,
  FreelancerRule,
  PayrollInput,
  PayrollResult,
  PayrollRule,
} from './payroll-engine';
import type { PayrollRun, Payslip } from './payroll-runs';
import type { Role } from './permissions';

export type { PayrollResult };

/** The 5th demo sign-in kind. NOT part of the Part 10 management matrix. */
export type DriverSessionRole = 'driver';
export type SessionRole = Role | DriverSessionRole;

/* ── Own-record selectors (isolation) ───────────────────────────────── */

export function ownDriver(
  drivers: DemoDriver[],
  driverId: string | null | undefined,
): DemoDriver | null {
  if (!driverId) return null;
  return drivers.find((d) => d.id === driverId) ?? null;
}

export function ownAttendance(
  records: AttendanceRecord[],
  driverId: string,
): AttendanceRecord[] {
  return records
    .filter((r) => r.driverId === driverId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function ownViolations(
  records: ViolationRecord[],
  driverId: string,
): ViolationRecord[] {
  return records
    .filter((v) => v.driverId === driverId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The single vehicle assigned to this driver, or null. Never others'. */
export function ownVehicle(
  vehicles: DemoVehicle[],
  driverId: string,
): DemoVehicle | null {
  return vehicles.find((v) => v.driverId === driverId) ?? null;
}

export interface OwnAlertLike {
  id: string;
  kind: string;
  entityId: string;
}

/**
 * Driver-visible alerts from the Phase 9 generated set: own documents
 * (`doc-<driverId>-…`), own assigned vehicle expiry, own pending
 * deductions and own unexcused absences. Company REQUIRED documents,
 * other drivers, expenses, maintenance fleet items and payroll-run
 * approval alerts (which carry fleet totals) are never returned.
 */
export function ownAlerts<T extends OwnAlertLike>(
  alerts: T[],
  driverId: string,
  vehicleId: string | null,
): T[] {
  return alerts.filter((a) => {
    switch (a.kind) {
      case 'document_expiry':
        return a.entityId.startsWith(`doc-${driverId}-`);
      case 'vehicle_expiry':
        return vehicleId !== null && a.entityId === vehicleId;
      case 'deduction_pending':
      case 'unexcused_absence':
        return a.entityId === driverId;
      default:
        return false;
    }
  });
}

/* ── Orders target + estimated net (own salary, visible to self) ────── */

/** Spec defaults (Part 5): T1 target 450, T2 threshold 400. */
export function targetFor(
  category: DriverCategory,
  rule?: PayrollRule,
  freelancerRule?: FreelancerRule,
): number | null {
  if (category === 'sponsored_t1') return rule?.targetOrders ?? 450;
  if (category === 'sponsored_t2') return rule?.thresholdOrders ?? 400;
  const target = rule?.freelancer?.targetOrders ?? freelancerRule?.targetOrders;
  return target && target > 0 ? target : null;
}

export interface TargetProgress {
  orders: number;
  target: number | null;
  /** 0–100, capped. Null when the category has no target. */
  percent: number | null;
  remaining: number | null;
  reached: boolean;
}

export function targetProgress(
  orders: number,
  target: number | null,
): TargetProgress {
  if (!target || target <= 0)
    return {
      orders,
      target: null,
      percent: null,
      remaining: null,
      reached: false,
    };
  return {
    orders,
    target,
    percent: Math.min(100, Math.round((orders / target) * 100)),
    remaining: Math.max(0, target - orders),
    reached: orders >= target,
  };
}

export type PayrollEngineFn = (input: PayrollInput) => PayrollResult;

/**
 * Estimated net for the current month, computed by the SAME payroll
 * engine the management payroll module uses, from this driver's own
 * orders/deductions only. Advisory (pending) deductions stay unsubtracted
 * inside the engine, exactly as in payroll runs.
 */
export function estimateOwnPay(
  driver: Pick<DemoDriver, 'category' | 'ordersThisMonth' | 'deductions'>,
  rule: PayrollRule | undefined,
  engine: PayrollEngineFn,
): PayrollResult {
  return engine({
    category: driver.category,
    ordersAchieved: driver.ordersThisMonth,
    deductions: driver.deductions,
    rule,
  });
}

/* ── Latest own payslip ─────────────────────────────────────────────── */

export interface OwnPayslip {
  period: string;
  runStatus: PayrollRun['status'];
  payslip: Payslip;
}

export type PayslipBuilder = (
  run: PayrollRun,
  line: PayrollRun['lines'][number],
) => Payslip;

/**
 * Latest payslip for THIS driver only: most recent approved/paid run
 * containing the driver's line; if none is approved yet, the most recent
 * run containing the line (labelled by its status in the UI). Other
 * drivers' lines in the same run are never returned.
 */
export function latestOwnPayslip(
  runs: PayrollRun[],
  driverId: string,
  buildPayslip: PayslipBuilder,
): OwnPayslip | null {
  const withLine = runs
    .map((run) => ({
      run,
      line: run.lines.find((l) => l.driverId === driverId),
    }))
    .filter((x): x is { run: PayrollRun; line: PayrollRun['lines'][number] } =>
      Boolean(x.line),
    )
    .sort((a, b) => b.run.period.localeCompare(a.run.period));
  const chosen =
    withLine.find(
      (x) => x.run.status === 'approved' || x.run.status === 'paid',
    ) ?? withLine[0];
  if (!chosen) return null;
  return {
    period: chosen.run.period,
    runStatus: chosen.run.status,
    payslip: buildPayslip(chosen.run, chosen.line),
  };
}

/* ── Partial masking for the driver's own identifiers ───────────────── */

/** Own iqama is stored masked at rest; never widen it for display. */
export function maskOwnIqama(iqamaMasked: string): string {
  return iqamaMasked;
}

/** Own IBAN: first 4 + last 4 only, even for the account holder. */
export function maskOwnIban(iban: string): string {
  const compact = iban.replace(/\s/g, '');
  if (compact.length < 9) return '••••••';
  return `${compact.slice(0, 4)} •••• •••• ${compact.slice(-4)}`;
}

/* ── Check-in / check-out state transition (demo, audit-logged) ─────── */

export type CheckAction = 'check_in' | 'check_out';
export type CheckError =
  | 'already_checked_in'
  | 'already_checked_out'
  | 'not_checked_in'
  | 'on_leave';

export type CheckResult =
  | { ok: true; record: AttendanceRecord }
  | { ok: false; error: CheckError };

/**
 * Self-service attendance transition for ONE driver on ONE date.
 * Seeded demo rows (not self-service) may be taken over by a check-in —
 * the seeded times are fictional; a self-service row then follows the
 * strict none → checked-in → checked-out machine and cannot re-open.
 * Leave/sick/holiday rows cannot be checked into. Pure: returns the new
 * record; the caller persists it into shared attendance state + audit.
 */
export function checkTransition(
  records: AttendanceRecord[],
  driverId: string,
  date: string,
  time: string, // HH:MM
  action: CheckAction,
): CheckResult {
  const existing = records.find(
    (r) => r.driverId === driverId && r.date === date,
  );
  if (action === 'check_in') {
    if (
      existing &&
      (existing.status === 'annual_leave' ||
        existing.status === 'sick_leave' ||
        existing.status === 'holiday')
    )
      return { ok: false, error: 'on_leave' };
    if (existing?.selfService && existing.checkIn && !existing.checkOut)
      return { ok: false, error: 'already_checked_in' };
    if (existing?.selfService && existing.checkOut)
      return { ok: false, error: 'already_checked_out' };
    return {
      ok: true,
      record: {
        id: existing?.id ?? `att-${driverId}-${date}`,
        driverId,
        date,
        status: 'present',
        checkIn: time,
        checkOut: null,
        unexcused: false,
        selfService: true,
      },
    };
  }
  // check_out
  if (!existing?.selfService || !existing.checkIn)
    return { ok: false, error: 'not_checked_in' };
  if (existing.checkOut) return { ok: false, error: 'already_checked_out' };
  return { ok: true, record: { ...existing, checkOut: time } };
}

export function todayCheckState(
  records: AttendanceRecord[],
  driverId: string,
  date: string,
): 'not_checked_in' | 'checked_in' | 'checked_out' | 'on_leave' {
  const r = records.find((x) => x.driverId === driverId && x.date === date);
  if (
    r &&
    (r.status === 'annual_leave' ||
      r.status === 'sick_leave' ||
      r.status === 'holiday')
  )
    return 'on_leave';
  if (!r?.selfService || !r.checkIn) return 'not_checked_in';
  return r.checkOut ? 'checked_out' : 'checked_in';
}

/* ── Driver requests (renewal / contact update) ─────────────────────── */

export type DriverRequestKind = 'document_renewal' | 'contact_update';

export interface DriverRequest {
  id: string;
  driverId: string;
  driverCode: string;
  kind: DriverRequestKind;
  /** Document id for renewal requests; null for contact updates. */
  documentId: string | null;
  titleAr: string;
  titleEn: string;
  /** Free-text detail (e.g. requested new phone). Demo local storage only. */
  detail: string;
  status: 'open' | 'done';
  createdAt: string; // ISO timestamp
}

export function createDriverRequest(input: {
  id: string;
  driver: Pick<DemoDriver, 'id' | 'code'>;
  kind: DriverRequestKind;
  documentId?: string | null;
  titleAr: string;
  titleEn: string;
  detail: string;
  createdAt: string;
}): DriverRequest {
  return {
    id: input.id,
    driverId: input.driver.id,
    driverCode: input.driver.code,
    kind: input.kind,
    documentId: input.documentId ?? null,
    titleAr: input.titleAr,
    titleEn: input.titleEn,
    detail: input.detail.trim(),
    status: 'open',
    createdAt: input.createdAt,
  };
}

export function ownRequests(
  requests: DriverRequest[],
  driverId: string,
): DriverRequest[] {
  return requests.filter((r) => r.driverId === driverId);
}

/**
 * Admin task inbox: GM/Admin only (management roles that can act on
 * document renewals). Supervisor/Accountant/driver get nothing.
 */
export function requestsForAdmin(
  requests: DriverRequest[],
  role: SessionRole,
): DriverRequest[] {
  if (role !== 'admin' && role !== 'general_manager') return [];
  return [...requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Basic Saudi-mobile shape check for the contact-update request form. */
export function isPlausiblePhone(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  return /^(\+966|00966|0)?5\d{8}$/.test(digits);
}

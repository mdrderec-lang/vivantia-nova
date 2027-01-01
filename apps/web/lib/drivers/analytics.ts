/**
 * VIVANTIA NOVA — Phase 12: analytics & forecasting.
 *
 * Pure TypeScript, no I/O, no runtime imports (type-only imports are
 * erased; the payroll engine and rule resolver are injected, same pattern
 * as payroll-runs.ts, so this module runs under `node --test` and in the
 * browser).
 *
 * Every figure DERIVES from the shared demo state (drivers, payroll runs,
 * expenses, maintenance, attendance, documents, vehicles). Nothing here
 * is a real statistic: the UI labels all of it DEMO DATA, and forecasts
 * are labelled a simple linear projection on demo data.
 *
 * RBAC (Part 10 view_salary + Phase 12 decision):
 * - Supervisor: operational analytics only — never a finance amount.
 * - Accountant: finance analytics + payroll forecast.
 * - Admin / GM: everything.
 * CSV export follows the same gating: a Supervisor export contains no
 * finance rows at all (not masked rows — absent rows).
 */
import type { DemoDriver, Platform } from './demo-data';
import type { ExpenseRecord, MaintenanceRecord } from './finance';
import type { AttendanceRecord, DemoVehicle } from './operations';
import type { DocumentRecord } from './overview';
import type {
  DriverCategory,
  PayrollInput,
  PayrollResult,
  PayrollRule,
} from './payroll-engine';
import type { PayrollRun } from './payroll-runs';
import type { Role } from './permissions';

export type PayrollEngine = (input: PayrollInput) => PayrollResult;
export type RuleResolver = (driver: DemoDriver) => PayrollRule;

export type AnalyticsRange = 'month' | 'quarter';

export const PLATFORMS: Platform[] = [
  'hungerstation',
  'jahez',
  'keeta',
  'ninja',
];

export const CATEGORIES: DriverCategory[] = [
  'sponsored_t1',
  'sponsored_t2',
  'freelancer',
];

/* ── RBAC ──────────────────────────────────────────────────────────── */

/** Finance amounts follow view_salary: Supervisor never sees a figure. */
export const canViewAnalyticsFinance = (role: Role) => role !== 'supervisor';
/** Operational detail: Supervisor + management; Accountant is finance-scoped. */
export const canViewAnalyticsOperations = (role: Role) => role !== 'accountant';
export const canExportAnalytics = (_role: Role) => true; // content is role-gated

/* ── Periods ───────────────────────────────────────────────────────── */

export function shiftPeriod(period: string, months: number): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

/** month = current period only; quarter = current + previous two. */
export function periodsForRange(
  today: string,
  range: AnalyticsRange,
): string[] {
  const current = today.slice(0, 7);
  if (range === 'month') return [current];
  return [shiftPeriod(current, -2), shiftPeriod(current, -1), current];
}

export function daysInMonthOf(today: string): number {
  const [y, m] = today.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/* ── Orders trend by platform ──────────────────────────────────────── */

export interface OrdersTrendPoint {
  period: string;
  /** True when a run or live driver state backs this period. */
  hasData: boolean;
  byPlatform: Record<Platform, number>;
  total: number;
}

/**
 * Orders per period/platform. The current period reads live driver state
 * (ordersThisMonth); earlier periods read payroll-run lines. A period
 * with neither is reported as no-data (0), never interpolated.
 */
export function ordersTrend(
  drivers: DemoDriver[],
  runs: PayrollRun[],
  periods: string[],
  today: string,
): OrdersTrendPoint[] {
  const current = today.slice(0, 7);
  return periods.map((period) => {
    const byPlatform: Record<Platform, number> = {
      hungerstation: 0,
      jahez: 0,
      keeta: 0,
      ninja: 0,
    };
    let hasData = false;
    if (period === current) {
      hasData = drivers.length > 0;
      for (const d of drivers) {
        if (d.status !== 'archived')
          byPlatform[d.platform] += d.ordersThisMonth;
      }
    } else {
      const run = runs.find((r) => r.period === period);
      if (run && run.lines.length > 0) {
        hasData = true;
        for (const line of run.lines) {
          if ((PLATFORMS as string[]).includes(line.platform)) {
            byPlatform[line.platform as Platform] += line.orders;
          }
        }
      }
    }
    const total = PLATFORMS.reduce((s, p) => s + byPlatform[p], 0);
    return { period, hasData, byPlatform, total };
  });
}

/* ── Target attainment distribution ────────────────────────────────── */

export interface AttainmentBucket {
  key: 'lt70' | '70_89' | '90_99' | '100_109' | 'gte110';
  count: number;
}

export interface Attainment {
  buckets: AttainmentBucket[];
  /** Drivers with a target (freelancers without one are excluded). */
  measured: number;
  excludedNoTarget: number;
  atOrAboveTarget: number;
  averagePercent: number;
}

export function targetFor(driver: DemoDriver): number | null {
  if (driver.category === 'sponsored_t1') return 450;
  if (driver.category === 'sponsored_t2') return 400;
  return driver.freelancerRule?.targetOrders ?? null;
}

export function targetAttainment(drivers: DemoDriver[]): Attainment {
  const buckets: AttainmentBucket[] = [
    { key: 'lt70', count: 0 },
    { key: '70_89', count: 0 },
    { key: '90_99', count: 0 },
    { key: '100_109', count: 0 },
    { key: 'gte110', count: 0 },
  ];
  let measured = 0;
  let excludedNoTarget = 0;
  let atOrAboveTarget = 0;
  let percentSum = 0;
  for (const d of drivers) {
    if (d.status === 'archived') continue;
    const target = targetFor(d);
    if (!target) {
      excludedNoTarget += 1;
      continue;
    }
    measured += 1;
    const pct = (d.ordersThisMonth / target) * 100;
    percentSum += pct;
    if (pct >= 100) atOrAboveTarget += 1;
    const bucket =
      pct < 70
        ? buckets[0]
        : pct < 90
          ? buckets[1]
          : pct < 100
            ? buckets[2]
            : pct < 110
              ? buckets[3]
              : buckets[4];
    if (bucket) bucket.count += 1;
  }
  return {
    buckets,
    measured,
    excludedNoTarget,
    atOrAboveTarget,
    averagePercent: measured === 0 ? 0 : Math.round(percentSum / measured),
  };
}

/* ── Payroll cost by driver type (finance) ─────────────────────────── */

export interface PayrollCostSlice {
  category: DriverCategory;
  drivers: number;
  orders: number;
  gross: number;
  deductions: number;
  net: number;
}

/** From payroll-run lines inside the selected periods. */
export function payrollCostByType(
  runs: PayrollRun[],
  periods: string[],
): PayrollCostSlice[] {
  return CATEGORIES.map((category) => {
    const slice: PayrollCostSlice = {
      category,
      drivers: 0,
      orders: 0,
      gross: 0,
      deductions: 0,
      net: 0,
    };
    const seen = new Set<string>();
    for (const run of runs) {
      if (!periods.includes(run.period)) continue;
      for (const line of run.lines) {
        if (line.category !== category) continue;
        seen.add(line.driverId);
        slice.orders += line.orders;
        slice.gross += line.grossEarnings;
        slice.deductions += line.totalDeductions;
        slice.net += line.netPayroll;
      }
    }
    slice.drivers = seen.size;
    slice.gross = Math.round(slice.gross * 100) / 100;
    slice.deductions = Math.round(slice.deductions * 100) / 100;
    slice.net = Math.round(slice.net * 100) / 100;
    return slice;
  });
}

/* ── Expense / maintenance cost trend (finance) ────────────────────── */

export interface CostTrendPoint {
  period: string;
  /** Approved + paid expenses only (pending/rejected never counted). */
  expenses: number;
  /** Completed maintenance cost; separate series, NOT added to expenses
   *  (completion auto-logs an expense, so summing would double-count). */
  maintenance: number;
}

export function costTrend(
  expenses: ExpenseRecord[],
  maintenance: MaintenanceRecord[],
  periods: string[],
): CostTrendPoint[] {
  return periods.map((period) => {
    const expenseTotal = expenses
      .filter(
        (e) =>
          e.date.startsWith(period) &&
          (e.status === 'approved' || e.status === 'paid'),
      )
      .reduce((s, e) => s + e.amount, 0);
    const maintenanceTotal = maintenance
      .filter(
        (m) =>
          m.status === 'completed' &&
          m.completedDate !== null &&
          m.completedDate.startsWith(period),
      )
      .reduce((s, m) => s + m.cost, 0);
    return {
      period,
      expenses: Math.round(expenseTotal * 100) / 100,
      maintenance: Math.round(maintenanceTotal * 100) / 100,
    };
  });
}

/* ── Operational rates ─────────────────────────────────────────────── */

export interface AttendanceAnalytics {
  scheduled: number;
  present: number;
  late: number;
  absent: number;
  /** (present + late) / scheduled, 0–100. */
  rate: number;
}

export function attendanceAnalytics(
  records: AttendanceRecord[],
  periods: string[],
): AttendanceAnalytics {
  const rows = records.filter((r) => periods.some((p) => r.date.startsWith(p)));
  const count = (s: AttendanceRecord['status']) =>
    rows.filter((r) => r.status === s).length;
  const present = count('present');
  const late = count('late');
  const absent = count('absent');
  const sick = count('sick_leave');
  const scheduled = present + late + absent + sick;
  return {
    scheduled,
    present,
    late,
    absent,
    rate:
      scheduled === 0 ? 0 : Math.round(((present + late) / scheduled) * 100),
  };
}

export interface DocumentCompliance {
  total: number;
  valid: number;
  expiring: number;
  expired: number;
  missing: number;
  required: number;
  /** (valid + expiring) / total — on file and not yet expired. */
  compliancePercent: number;
}

export function documentCompliance(
  documents: DocumentRecord[],
): DocumentCompliance {
  const count = (s: DocumentRecord['status']) =>
    documents.filter((d) => d.status === s).length;
  const valid = count('valid');
  const expiring = count('expiring');
  const total = documents.length;
  return {
    total,
    valid,
    expiring,
    expired: count('expired'),
    missing: count('missing'),
    required: count('required'),
    compliancePercent:
      total === 0 ? 0 : Math.round(((valid + expiring) / total) * 100),
  };
}

export interface VehicleUtilization {
  total: number;
  assigned: number;
  available: number;
  inMaintenance: number;
  retired: number;
  /** assigned / (total − retired), 0–100. */
  utilizationPercent: number;
}

export function vehicleUtilization(
  vehicles: DemoVehicle[],
): VehicleUtilization {
  const count = (s: DemoVehicle['status']) =>
    vehicles.filter((v) => v.status === s).length;
  const assigned = count('assigned');
  const retired = count('retired');
  const active = vehicles.length - retired;
  return {
    total: vehicles.length,
    assigned,
    available: count('available'),
    inMaintenance: count('in_maintenance'),
    retired,
    utilizationPercent:
      active === 0 ? 0 : Math.round((assigned / active) * 100),
  };
}

/* ── Forecasting (simple linear projection on demo data) ───────────── */

export interface DriverForecast {
  driverId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  category: DriverCategory;
  platform: Platform;
  ordersSoFar: number;
  target: number | null;
  /** ordersSoFar / active days (pace basis), 1 decimal. */
  pacePerDay: number;
  /** Days the pace is based on (driver activeDays, else elapsed). */
  paceBasisDays: number;
  projectedOrders: number;
  whatIfOrders: number;
  /** Net payroll at projected orders (exact engine). Finance-gated in UI. */
  projectedNet: number;
  whatIfNet: number;
  currentNet: number;
  onTrack: boolean | null;
}

export interface ForecastSummary {
  today: string;
  elapsedDays: number;
  daysInMonth: number;
  remainingDays: number;
  whatIfPercent: number;
  drivers: DriverForecast[];
  totalOrdersSoFar: number;
  totalProjectedOrders: number;
  totalWhatIfOrders: number;
  totalProjectedNet: number;
  totalWhatIfNet: number;
  totalCurrentNet: number;
  byPlatform: { platform: Platform; projectedOrders: number }[];
}

/**
 * Month-end projection: current pace (orders ÷ active days) extended
 * over the full month (pace × days in month, never below orders so
 * far). Active days are the pace basis because the demo seed's
 * ordersThisMonth represents ~activeDays of work on any calendar day;
 * with real month-to-date data activeDays ≈ elapsed days and this is
 * the usual orders/day × remaining-days projection. Linear and
 * deliberately simple — labelled as such in the UI; it is not a
 * statistical forecast. Payroll figures come from the exact injected
 * engine (T1/T2/freelancer rules unchanged).
 */
export function forecastMonthEnd(input: {
  drivers: DemoDriver[];
  today: string;
  whatIfPercent: number;
  engine: PayrollEngine;
  ruleFor: RuleResolver;
}): ForecastSummary {
  const elapsedDays = Math.max(1, Number(input.today.slice(8, 10)) || 1);
  const daysInMonth = daysInMonthOf(input.today);
  const remainingDays = Math.max(0, daysInMonth - elapsedDays);
  const pct = Math.max(-90, Math.min(200, input.whatIfPercent));

  const netAt = (driver: DemoDriver, orders: number) =>
    input.engine({
      category: driver.category,
      ordersAchieved: orders,
      deductions: driver.deductions,
      rule: input.ruleFor(driver),
    }).netPayroll;

  const drivers: DriverForecast[] = input.drivers
    .filter((d) => d.status !== 'archived')
    .map((d) => {
      const paceBasisDays =
        d.activeDays > 0
          ? Math.min(daysInMonth, Math.max(1, d.activeDays))
          : elapsedDays;
      const pace = d.ordersThisMonth / paceBasisDays;
      const projectedOrders =
        remainingDays === 0
          ? d.ordersThisMonth
          : Math.max(d.ordersThisMonth, Math.round(pace * daysInMonth));
      const whatIfOrders = Math.max(
        0,
        Math.round(projectedOrders * (1 + pct / 100)),
      );
      const target = targetFor(d);
      return {
        driverId: d.id,
        code: d.code,
        nameAr: d.nameAr,
        nameEn: d.nameEn,
        category: d.category,
        platform: d.platform,
        ordersSoFar: d.ordersThisMonth,
        target,
        pacePerDay: Math.round(pace * 10) / 10,
        paceBasisDays,
        projectedOrders,
        whatIfOrders,
        projectedNet: netAt(d, projectedOrders),
        whatIfNet: netAt(d, whatIfOrders),
        currentNet: netAt(d, d.ordersThisMonth),
        onTrack: target === null ? null : projectedOrders >= target,
      };
    })
    .sort((a, b) => b.projectedOrders - a.projectedOrders);

  const sum = (pick: (d: DriverForecast) => number) =>
    Math.round(drivers.reduce((s, d) => s + pick(d), 0) * 100) / 100;

  return {
    today: input.today,
    elapsedDays,
    daysInMonth,
    remainingDays,
    whatIfPercent: pct,
    drivers,
    totalOrdersSoFar: sum((d) => d.ordersSoFar),
    totalProjectedOrders: sum((d) => d.projectedOrders),
    totalWhatIfOrders: sum((d) => d.whatIfOrders),
    totalProjectedNet: sum((d) => d.projectedNet),
    totalWhatIfNet: sum((d) => d.whatIfNet),
    totalCurrentNet: sum((d) => d.currentNet),
    byPlatform: PLATFORMS.map((platform) => ({
      platform,
      projectedOrders: drivers
        .filter((d) => d.platform === platform)
        .reduce((s, d) => s + d.projectedOrders, 0),
    })),
  };
}

/* ── Combined summary + RBAC-safe CSV ──────────────────────────────── */

export interface AnalyticsSummary {
  range: AnalyticsRange;
  periods: string[];
  orders: OrdersTrendPoint[];
  attainment: Attainment;
  payrollCost: PayrollCostSlice[];
  costs: CostTrendPoint[];
  attendance: AttendanceAnalytics;
  documents: DocumentCompliance;
  vehicles: VehicleUtilization;
}

export function buildAnalytics(input: {
  drivers: DemoDriver[];
  runs: PayrollRun[];
  expenses: ExpenseRecord[];
  maintenance: MaintenanceRecord[];
  attendance: AttendanceRecord[];
  documents: DocumentRecord[];
  vehicles: DemoVehicle[];
  today: string;
  range: AnalyticsRange;
}): AnalyticsSummary {
  const periods = periodsForRange(input.today, input.range);
  return {
    range: input.range,
    periods,
    orders: ordersTrend(input.drivers, input.runs, periods, input.today),
    attainment: targetAttainment(input.drivers),
    payrollCost: payrollCostByType(input.runs, periods),
    costs: costTrend(input.expenses, input.maintenance, periods),
    attendance: attendanceAnalytics(input.attendance, periods),
    documents: documentCompliance(input.documents),
    vehicles: vehicleUtilization(input.vehicles),
  };
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/**
 * RBAC-safe CSV: Supervisor exports contain operational rows only —
 * finance sections are absent, not masked. Accountant exports contain
 * finance + forecast rows. Header states DEMO DATA plainly.
 */
export function analyticsCsv(
  summary: AnalyticsSummary,
  forecast: ForecastSummary,
  role: Role,
): string {
  const rows: (string | number)[][] = [
    ['VIVANTIA NOVA — Analytics & Forecast (DEMO DATA)'],
    ['range', summary.range],
    ['periods', summary.periods.join(' ')],
    ['exported_as_role', role],
    [],
  ];
  if (canViewAnalyticsOperations(role)) {
    rows.push(['section', 'orders_trend']);
    rows.push(['period', ...PLATFORMS, 'total', 'has_data']);
    for (const p of summary.orders) {
      rows.push([
        p.period,
        ...PLATFORMS.map((platform) => p.byPlatform[platform]),
        p.total,
        p.hasData ? 'yes' : 'no',
      ]);
    }
    rows.push([]);
    rows.push(['section', 'target_attainment']);
    rows.push(['bucket', 'drivers']);
    for (const b of summary.attainment.buckets) rows.push([b.key, b.count]);
    rows.push(['average_percent', summary.attainment.averagePercent]);
    rows.push([]);
    rows.push(['section', 'operations']);
    rows.push(['attendance_rate_percent', summary.attendance.rate]);
    rows.push([
      'document_compliance_percent',
      summary.documents.compliancePercent,
    ]);
    rows.push([
      'vehicle_utilization_percent',
      summary.vehicles.utilizationPercent,
    ]);
    rows.push([]);
    rows.push(['section', 'forecast_orders_linear_projection_demo']);
    rows.push([
      'code',
      'platform',
      'orders_so_far',
      'pace_per_day',
      'projected_orders',
      'what_if_orders',
    ]);
    for (const d of forecast.drivers) {
      rows.push([
        d.code,
        d.platform,
        d.ordersSoFar,
        d.pacePerDay,
        d.projectedOrders,
        d.whatIfOrders,
      ]);
    }
    rows.push([]);
  }
  if (canViewAnalyticsFinance(role)) {
    rows.push(['section', 'payroll_cost_by_type_sar']);
    rows.push(['category', 'drivers', 'orders', 'gross', 'deductions', 'net']);
    for (const s of summary.payrollCost) {
      rows.push([
        s.category,
        s.drivers,
        s.orders,
        s.gross,
        s.deductions,
        s.net,
      ]);
    }
    rows.push([]);
    rows.push(['section', 'cost_trend_sar']);
    rows.push(['period', 'expenses_approved_paid', 'maintenance_completed']);
    for (const c of summary.costs) {
      rows.push([c.period, c.expenses, c.maintenance]);
    }
    rows.push([]);
    rows.push(['section', 'forecast_payroll_linear_projection_demo_sar']);
    rows.push(['what_if_percent', forecast.whatIfPercent]);
    rows.push(['projected_net_total', forecast.totalProjectedNet]);
    rows.push(['what_if_net_total', forecast.totalWhatIfNet]);
    rows.push([
      'code',
      'category',
      'projected_orders',
      'projected_net',
      'what_if_net',
    ]);
    for (const d of forecast.drivers) {
      rows.push([
        d.code,
        d.category,
        d.projectedOrders,
        d.projectedNet,
        d.whatIfNet,
      ]);
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

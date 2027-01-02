/**
 * VIVANTIA NOVA — Phase 9: notifications center + audit log viewer +
 * print center completion. Pure TypeScript logic, no I/O (unit-tested
 * under `node --test`; type-only imports are erased in both worlds, same
 * constraint as finance.ts / overview.ts).
 *
 * Everything DERIVES from the shared demo state built in Phases 1–8
 * (drivers / vehicles / attendance / documents registry / expenses /
 * maintenance / payroll runs / audit entries). No new demo facts are
 * invented, and no company/contact/CR/VAT/address/platform-rate value is
 * fabricated: empty company fields surface as REQUIRED placeholders.
 *
 * RBAC decisions (master prompt Part 10, mirrored as role sets):
 * - Alerts: GM/Admin see all. Supervisor sees OPERATIONAL alerts only
 *   (document/vehicle expiry, maintenance, unexcused absence) and never
 *   a finance amount (view_salary = no) nor a payroll-approval alert.
 *   Accountant sees FINANCE alerts only (pending deductions/expenses,
 *   payroll pending approval, company CR/VAT REQUIRED) — document
 *   upload/verify/download are all "no" for Accountant in Part 10, so
 *   operational expiry alerts stay with operations roles.
 * - Audit log: Part 10 is explicit — view_audit_log is Admin/GM only,
 *   Accountant ❌, Supervisor ❌. The stricter reading is enforced: no
 *   limited audit view for either role. Append-only: no edit/delete.
 * - Print: finance templates (salary certificate, pay slip, advance
 *   approval, receipt/payment vouchers) are disabled for Supervisor
 *   (export_payroll / view_salary = no); operational templates remain
 *   printable by Supervisor with salary/IBAN/full-iqama masked.
 *   Accountant prints finance templates only (Phase 2 decision kept).
 *   GM/Admin print everything. Every print is audit-logged by the UI.
 * - Marking an alert read/unread is personal UI state, NOT a business
 *   action in Part 14's mandatory triggers, so it is deliberately not
 *   audit-logged (it would flood the append-only log); read-state is
 *   persisted locally per demo role by the UI.
 * Client-side gating is demo-only; production must re-check server-side
 * (Supabase RLS/API) before any real data is entered.
 */
import type { SessionRole } from './driver-self';
import type { Role } from './permissions';

const MANAGEMENT: Role[] = ['admin', 'general_manager'];
const FINANCE: Role[] = ['accountant', 'admin', 'general_manager'];

/* ── Notifications / alerts ─────────────────────────────────────────── */

export type AlertSeverity = 'critical' | 'warning' | 'info';

export type AlertKind =
  | 'document_expiry'
  | 'vehicle_expiry'
  | 'maintenance_due'
  | 'deduction_pending'
  | 'expense_pending'
  | 'payroll_pending_approval'
  | 'unexcused_absence'
  | 'contract_expiring'
  | 'invoice_overdue'
  | 'payment_received';

/** Portal module indices (portal.tsx nav order, Phase 9 appends 12–14). */
export const MODULE_INDEX = {
  dashboard: 0,
  drivers: 1,
  vehicles: 2,
  attendance: 3,
  payroll: 4,
  violations: 5,
  expenses: 6,
  maintenance: 7,
  platforms: 8,
  documents: 9,
  reports: 10,
  settings: 11,
  notifications: 12,
  audit: 13,
  print: 14,
  contracts: 17,
} as const;

export interface PortalAlert {
  /** Deterministic: same demo state → same id (read-state survives). */
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  moduleIndex: number;
  entityId: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  /** Finance amount in SAR, or null for operational alerts. */
  amountSar: number | null;
  /** Finance alerts are hidden from Supervisor; operational from Accountant. */
  finance: boolean;
  /** Relevant date (expiry / scheduled / absence), YYYY-MM-DD or null. */
  date: string | null;
  daysLeft: number | null;
}

/** Structural views of shared demo state (avoids runtime imports). */
export interface AlertDocumentLike {
  id: string;
  type: string;
  ownerKind: 'driver' | 'vehicle' | 'company';
  ownerId: string;
  ownerAr: string;
  ownerEn: string;
  nameAr: string;
  nameEn: string;
  expiryDate: string | null;
  expiryInDays: number | null;
  status: 'valid' | 'expiring' | 'expired' | 'missing' | 'required';
}
export interface AlertVehicleLike {
  id: string;
  plateAr: string;
  plateEn: string;
  insuranceExpiryInDays: number;
  inspectionExpiryInDays: number;
  registrationExpiryInDays: number;
  odometerKm: number;
}
export interface AlertDriverLike {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  deductions: {
    id: string;
    amount: number;
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | 'applied';
  }[];
}
export interface AlertExpenseLike {
  id: string;
  date: string;
  category: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  noteAr: string;
  noteEn: string;
}
export interface AlertMaintenanceLike {
  id: string;
  vehicleId: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  descriptionAr: string;
  descriptionEn: string;
  scheduledDate: string | null;
  nextServiceDate: string | null;
  nextServiceKm: number | null;
  cost: number;
}
export interface AlertRunLike {
  id: string;
  period: string;
  status: 'draft' | 'calculated' | 'pending_approval' | 'approved' | 'paid';
  totals: { netPayroll: number; drivers: number };
}
export interface AlertAttendanceLike {
  id: string;
  driverId: string;
  date: string;
  status: string;
  unexcused?: boolean;
}

export interface AlertInput {
  today: string; // YYYY-MM-DD
  documents: AlertDocumentLike[];
  vehicles: AlertVehicleLike[];
  drivers: AlertDriverLike[];
  expenses: AlertExpenseLike[];
  maintenance: AlertMaintenanceLike[];
  runs: AlertRunLike[];
  attendance: AlertAttendanceLike[];
}

/** Expiry buckets from the task: ≤30 critical, ≤60 warning, ≤90 info. */
export function expirySeverity(daysLeft: number): AlertSeverity | null {
  if (daysLeft <= 30) return 'critical';
  if (daysLeft <= 60) return 'warning';
  if (daysLeft <= 90) return 'info';
  return null;
}

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

const expiryDetail = (daysLeft: number) =>
  daysLeft < 0
    ? {
        ar: `منتهٍ منذ ${-daysLeft} يوم`,
        en: `Expired ${-daysLeft} day(s) ago`,
      }
    : { ar: `ينتهي خلال ${daysLeft} يوم`, en: `Expires in ${daysLeft} day(s)` };

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

/**
 * Generate alerts from shared demo state. Resolved items (approved
 * deduction, paid expense, renewed document, completed maintenance…)
 * simply stop generating, so their alerts disappear. Vehicle documents
 * are alerted from the vehicle record itself (insurance / inspection /
 * registration), not duplicated from the documents registry.
 */
export function generateAlerts(input: AlertInput): PortalAlert[] {
  const alerts: PortalAlert[] = [];
  const driverName = (id: string) => {
    const d = input.drivers.find((x) => x.id === id);
    return d
      ? { ar: `${d.nameAr} (${d.code})`, en: `${d.nameEn} (${d.code})` }
      : { ar: id, en: id };
  };
  const vehiclePlate = (id: string) => {
    const v = input.vehicles.find((x) => x.id === id);
    return v ? { ar: v.plateAr, en: v.plateEn } : { ar: id, en: id };
  };

  // Expiring / expired / missing / REQUIRED documents (driver + company).
  for (const doc of input.documents) {
    if (doc.ownerKind === 'vehicle') continue;
    const finance = doc.ownerKind === 'company';
    if (doc.status === 'required' || doc.status === 'missing') {
      alerts.push({
        id: `alert:document:${doc.id}:${doc.status}`,
        kind: 'document_expiry',
        severity: doc.status === 'required' ? 'warning' : 'info',
        moduleIndex: MODULE_INDEX.documents,
        entityId: doc.id,
        titleAr:
          doc.status === 'required'
            ? `مستند مطلوب (REQUIRED): ${doc.nameAr}`
            : `مستند مفقود: ${doc.nameAr}`,
        titleEn:
          doc.status === 'required'
            ? `REQUIRED document: ${doc.nameEn}`
            : `Missing document: ${doc.nameEn}`,
        detailAr: `${doc.ownerAr} — ${
          doc.status === 'required'
            ? 'القيمة غير مُدخلة بعد (REQUIRED)'
            : 'لا يوجد تاريخ انتهاء مسجل'
        }`,
        detailEn: `${doc.ownerEn} — ${
          doc.status === 'required'
            ? 'value not supplied yet (REQUIRED)'
            : 'no expiry date on file'
        }`,
        amountSar: null,
        finance,
        date: doc.expiryDate,
        daysLeft: doc.expiryInDays,
      });
      continue;
    }
    if (doc.expiryInDays === null) continue;
    const severity = expirySeverity(doc.expiryInDays);
    if (!severity) continue;
    const detail = expiryDetail(doc.expiryInDays);
    alerts.push({
      id: `alert:document:${doc.id}:expiry`,
      kind: 'document_expiry',
      severity,
      moduleIndex: MODULE_INDEX.documents,
      entityId: doc.id,
      titleAr: `انتهاء مستند: ${doc.nameAr} — ${doc.ownerAr}`,
      titleEn: `Document expiry: ${doc.nameEn} — ${doc.ownerEn}`,
      detailAr: `${detail.ar}${doc.expiryDate ? ` (${doc.expiryDate})` : ''}`,
      detailEn: `${detail.en}${doc.expiryDate ? ` (${doc.expiryDate})` : ''}`,
      amountSar: null,
      finance,
      date: doc.expiryDate,
      daysLeft: doc.expiryInDays,
    });
  }

  // Vehicle insurance / inspection / registration expiry.
  const vehicleDocs = [
    {
      key: 'insurance',
      days: (v: AlertVehicleLike) => v.insuranceExpiryInDays,
      ar: 'التأمين',
      en: 'Insurance',
    },
    {
      key: 'inspection',
      days: (v: AlertVehicleLike) => v.inspectionExpiryInDays,
      ar: 'الفحص الدوري',
      en: 'Inspection',
    },
    {
      key: 'registration',
      days: (v: AlertVehicleLike) => v.registrationExpiryInDays,
      ar: 'الاستمارة',
      en: 'Registration',
    },
  ] as const;
  for (const vehicle of input.vehicles) {
    for (const doc of vehicleDocs) {
      const daysLeft = doc.days(vehicle);
      const severity = expirySeverity(daysLeft);
      if (!severity) continue;
      const detail = expiryDetail(daysLeft);
      alerts.push({
        id: `alert:vehicle:${vehicle.id}:${doc.key}`,
        kind: 'vehicle_expiry',
        severity,
        moduleIndex: MODULE_INDEX.vehicles,
        entityId: vehicle.id,
        titleAr: `انتهاء ${doc.ar}: ${vehicle.plateAr}`,
        titleEn: `${doc.en} expiry: ${vehicle.plateEn}`,
        detailAr: detail.ar,
        detailEn: detail.en,
        amountSar: null,
        finance: false,
        date: null,
        daysLeft,
      });
    }
  }

  // Overdue / upcoming maintenance (open jobs + next-service markers).
  for (const record of input.maintenance) {
    const plate = vehiclePlate(record.vehicleId);
    if (
      (record.status === 'scheduled' || record.status === 'in_progress') &&
      record.scheduledDate
    ) {
      const daysLeft = daysBetween(input.today, record.scheduledDate);
      if (daysLeft < 0 || daysLeft <= 14) {
        alerts.push({
          id: `alert:maintenance:${record.id}:scheduled`,
          kind: 'maintenance_due',
          severity: daysLeft < 0 ? 'critical' : 'warning',
          moduleIndex: MODULE_INDEX.maintenance,
          entityId: record.id,
          titleAr:
            daysLeft < 0
              ? `صيانة متأخرة: ${plate.ar}`
              : `صيانة قادمة: ${plate.ar}`,
          titleEn:
            daysLeft < 0
              ? `Overdue maintenance: ${plate.en}`
              : `Upcoming maintenance: ${plate.en}`,
          detailAr: `${record.descriptionAr} — ${record.scheduledDate}`,
          detailEn: `${record.descriptionEn} — ${record.scheduledDate}`,
          amountSar: null,
          finance: false,
          date: record.scheduledDate,
          daysLeft,
        });
      }
    }
    if (record.status === 'completed') {
      const vehicle = input.vehicles.find((v) => v.id === record.vehicleId);
      const daysLeft = record.nextServiceDate
        ? daysBetween(input.today, record.nextServiceDate)
        : null;
      const kmLeft =
        record.nextServiceKm !== null && vehicle
          ? record.nextServiceKm - vehicle.odometerKm
          : null;
      const overdue =
        (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0);
      const upcoming =
        (daysLeft !== null && daysLeft <= 14) ||
        (kmLeft !== null && kmLeft <= 1000);
      if (overdue || upcoming) {
        alerts.push({
          id: `alert:maintenance:${record.id}:next-service`,
          kind: 'maintenance_due',
          severity: overdue ? 'critical' : 'warning',
          moduleIndex: MODULE_INDEX.maintenance,
          entityId: record.id,
          titleAr: overdue
            ? `خدمة دورية متأخرة: ${plate.ar}`
            : `خدمة دورية قادمة: ${plate.ar}`,
          titleEn: overdue
            ? `Next service overdue: ${plate.en}`
            : `Next service upcoming: ${plate.en}`,
          detailAr: [
            record.nextServiceDate ? `التاريخ ${record.nextServiceDate}` : null,
            kmLeft !== null ? `المتبقي ${kmLeft} كم` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          detailEn: [
            record.nextServiceDate ? `due ${record.nextServiceDate}` : null,
            kmLeft !== null ? `${kmLeft} km left` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          amountSar: null,
          finance: false,
          date: record.nextServiceDate,
          daysLeft,
        });
      }
    }
  }

  // Pending deduction approvals (finance).
  for (const driver of input.drivers) {
    for (const deduction of driver.deductions) {
      if (deduction.status !== 'pending') continue;
      alerts.push({
        id: `alert:deduction:${driver.id}:${deduction.id}`,
        kind: 'deduction_pending',
        severity: 'warning',
        moduleIndex: MODULE_INDEX.drivers,
        entityId: driver.id,
        titleAr: `خصم بانتظار الاعتماد: ${driver.nameAr} (${driver.code})`,
        titleEn: `Deduction pending approval: ${driver.nameEn} (${driver.code})`,
        detailAr: deduction.reason,
        detailEn: deduction.reason,
        amountSar: deduction.amount,
        finance: true,
        date: null,
        daysLeft: null,
      });
    }
  }

  // Pending expense approvals (finance).
  for (const expense of input.expenses) {
    if (expense.status !== 'pending') continue;
    alerts.push({
      id: `alert:expense:${expense.id}`,
      kind: 'expense_pending',
      severity: 'warning',
      moduleIndex: MODULE_INDEX.expenses,
      entityId: expense.id,
      titleAr: `مصروف بانتظار الاعتماد: ${expense.noteAr}`,
      titleEn: `Expense pending approval: ${expense.noteEn}`,
      detailAr: `${expense.category} — ${expense.date}`,
      detailEn: `${expense.category} — ${expense.date}`,
      amountSar: expense.amount,
      finance: true,
      date: expense.date,
      daysLeft: null,
    });
  }

  // Payroll run pending approval (finance; GM/Admin approve — the alert
  // amount is never shown to Supervisor, who does not receive it at all).
  for (const run of input.runs) {
    if (run.status !== 'pending_approval') continue;
    alerts.push({
      id: `alert:payroll:${run.id}:pending-approval`,
      kind: 'payroll_pending_approval',
      severity: 'critical',
      moduleIndex: MODULE_INDEX.payroll,
      entityId: run.id,
      titleAr: `مسيرة رواتب بانتظار الاعتماد: ${run.period}`,
      titleEn: `Payroll run pending approval: ${run.period}`,
      detailAr: `${run.totals.drivers} سائق — الاعتماد للمدير العام أو مسؤول النظام`,
      detailEn: `${run.totals.drivers} drivers — approval by GM or Admin`,
      amountSar: run.totals.netPayroll,
      finance: true,
      date: null,
      daysLeft: null,
    });
  }

  // Unexcused absences in the last 31 days (operational).
  for (const record of input.attendance) {
    if (record.status !== 'absent' || !record.unexcused) continue;
    const age = daysBetween(record.date, input.today);
    if (age < 0 || age > 31) continue;
    const name = driverName(record.driverId);
    alerts.push({
      id: `alert:absence:${record.id}`,
      kind: 'unexcused_absence',
      severity: 'warning',
      moduleIndex: MODULE_INDEX.attendance,
      entityId: record.driverId,
      titleAr: `غياب بدون عذر: ${name.ar}`,
      titleEn: `Unexcused absence: ${name.en}`,
      detailAr: record.date,
      detailEn: record.date,
      amountSar: null,
      finance: false,
      date: record.date,
      daysLeft: null,
    });
  }

  return alerts.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      (a.daysLeft ?? Number.MAX_SAFE_INTEGER) -
        (b.daysLeft ?? Number.MAX_SAFE_INTEGER) ||
      a.id.localeCompare(b.id),
  );
}

/** RBAC filter + defence-in-depth amount stripping for Supervisor. */
export function alertsForRole(
  alerts: PortalAlert[],
  role: Role,
): PortalAlert[] {
  if (MANAGEMENT.includes(role)) return alerts;
  if (role === 'supervisor') {
    return alerts
      .filter((a) => !a.finance)
      .map((a) => ({ ...a, amountSar: null }));
  }
  // Accountant: finance alerts only.
  return alerts.filter((a) => a.finance);
}

export interface AlertWithRead extends PortalAlert {
  read: boolean;
}

export function applyReadState(
  alerts: PortalAlert[],
  readIds: readonly string[],
): AlertWithRead[] {
  const read = new Set(readIds);
  return alerts.map((a) => ({ ...a, read: read.has(a.id) }));
}

export const unreadCount = (alerts: AlertWithRead[]) =>
  alerts.filter((a) => !a.read).length;

/** Keep only read-ids that still resolve, so storage cannot grow stale. */
export function pruneReadIds(
  readIds: readonly string[],
  alerts: PortalAlert[],
): string[] {
  const live = new Set(alerts.map((a) => a.id));
  return [...new Set(readIds)].filter((id) => live.has(id));
}

/* ── Audit log viewer ───────────────────────────────────────────────── */

export interface AuditEntryLike {
  id: string;
  timestamp: string;
  actorRole: SessionRole;
  actorEmail: string;
  module: string;
  entityId: string;
  action: string;
  detailAr: string;
  detailEn: string;
}

/** Part 10: view_audit_log — Admin/GM only; Accountant/Supervisor none. */
export const canViewAuditLog = (role: Role) => MANAGEMENT.includes(role);

export interface AuditFilter {
  query?: string;
  actorRole?: SessionRole | 'all';
  action?: string;
  module?: string;
  dateFrom?: string; // YYYY-MM-DD inclusive
  dateTo?: string; // YYYY-MM-DD inclusive
}

export function filterAudit<T extends AuditEntryLike>(
  entries: T[],
  filter: AuditFilter,
): T[] {
  const q = (filter.query ?? '').trim().toLowerCase();
  return entries.filter((e) => {
    if (filter.actorRole && filter.actorRole !== 'all') {
      if (e.actorRole !== filter.actorRole) return false;
    }
    if (filter.action && filter.action !== 'all' && e.action !== filter.action)
      return false;
    if (filter.module && filter.module !== 'all' && e.module !== filter.module)
      return false;
    const day = e.timestamp.slice(0, 10);
    if (filter.dateFrom && day < filter.dateFrom) return false;
    if (filter.dateTo && day > filter.dateTo) return false;
    if (!q) return true;
    return [
      e.action,
      e.module,
      e.entityId,
      e.actorRole,
      e.actorEmail,
      e.detailAr,
      e.detailEn,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
}

export function auditFacets(entries: AuditEntryLike[]): {
  actions: string[];
  modules: string[];
  actorRoles: SessionRole[];
} {
  const uniq = <T extends string>(values: T[]) =>
    [...new Set(values)].sort((a, b) => a.localeCompare(b));
  return {
    actions: uniq(entries.map((e) => e.action)),
    modules: uniq(entries.map((e) => e.module)),
    actorRoles: uniq(entries.map((e) => e.actorRole)),
  };
}

/**
 * Mask sensitive identifiers inside free-text audit details before
 * display/export: IBAN-like values and long digit runs (iqama/phone).
 * Amounts (≤6 digits with separators) are left readable for GM/Admin.
 */
export function maskSensitiveText(text: string): string {
  return text
    .replace(
      /\bSA\d{2}(?:[ ]?\d{4}){4,5}(?:[ ]?\d{0,4})?\b/gi,
      'SA•• •••• ••••',
    )
    .replace(
      /\b\d{9,}\b/g,
      (digits) => `${digits[0]}••••••${digits.slice(-3)}`,
    );
}

export function maskActorEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '••••••';
  return `${local[0]}•••@${domain}`;
}

const csvCell = (value: string | number) =>
  `"${String(value).replaceAll('"', '""')}"`;

/**
 * RBAC-safe audit CSV. Returns null for roles without view_audit_log.
 * DEMO header line, masked actor email + sensitive detail text.
 */
export function auditCsv(entries: AuditEntryLike[], role: Role): string | null {
  if (!canViewAuditLog(role)) return null;
  const head = [
    'timestamp',
    'actor_role',
    'actor_email_masked',
    'module',
    'action',
    'entity_id',
    'detail_en',
    'detail_ar',
  ];
  const rows = entries.map((e) =>
    [
      e.timestamp,
      e.actorRole,
      maskActorEmail(e.actorEmail),
      e.module,
      e.action,
      e.entityId,
      maskSensitiveText(e.detailEn),
      maskSensitiveText(e.detailAr),
    ]
      .map(csvCell)
      .join(','),
  );
  return [
    '\uFEFF# VIVANTIA NOVA audit log export — DEMO DATA (append-only; masked)',
    head.join(','),
    ...rows,
  ].join('\n');
}

/* ── Print center ───────────────────────────────────────────────────── */

export type TemplateGroup = 'vehicle' | 'gear' | 'hr' | 'operations';
export type TemplateEntity =
  | 'driver'
  | 'vehicle'
  | 'maintenance'
  | 'violation'
  | 'expense'
  | 'payroll_run';

export interface PrintTemplate {
  id: string;
  group: TemplateGroup;
  ar: string;
  en: string;
  /** Primary entity the preview is generated for. */
  entity: TemplateEntity;
  /** Finance templates carry amounts: disabled for Supervisor. */
  finance: boolean;
  /**
   * Extra REQUIRED placeholders beyond company CR/VAT/address/phone
   * (e.g. legal text, gear serials) — never invented.
   */
  requiredPlaceholders: string[];
}

/**
 * The 21 templates from Phase 2 (master prompt Part 12 Tab 14 / core
 * module 12), now the single registry shared by the driver-profile tab
 * and the Phase 9 print center. Vehicle 5 / Gear 3 / HR 8 / Ops 5.
 */
export const PRINT_TEMPLATES: PrintTemplate[] = [
  {
    id: 'car_handover',
    group: 'vehicle',
    ar: 'محضر تسليم سيارة',
    en: 'Car handover',
    entity: 'vehicle',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'car_return',
    group: 'vehicle',
    ar: 'محضر استلام سيارة',
    en: 'Car return',
    entity: 'vehicle',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'vehicle_inspection',
    group: 'vehicle',
    ar: 'فحص مركبة',
    en: 'Vehicle inspection',
    entity: 'vehicle',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'accident_report',
    group: 'vehicle',
    ar: 'تقرير حادث',
    en: 'Accident report',
    entity: 'vehicle',
    finance: false,
    requiredPlaceholders: ['accident_details'],
  },
  {
    id: 'damage_report',
    group: 'vehicle',
    ar: 'تقرير أضرار',
    en: 'Damage report',
    entity: 'vehicle',
    finance: false,
    requiredPlaceholders: ['damage_estimate'],
  },
  {
    id: 'gear_handover',
    group: 'gear',
    ar: 'تسليم معدات',
    en: 'Gear handover',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['gear_serials'],
  },
  {
    id: 'gear_return',
    group: 'gear',
    ar: 'استلام معدات',
    en: 'Gear return',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['gear_serials'],
  },
  {
    id: 'equipment_loss',
    group: 'gear',
    ar: 'فقدان معدات',
    en: 'Equipment loss',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['gear_serials'],
  },
  {
    id: 'employment_contract',
    group: 'hr',
    ar: 'عقد عمل',
    en: 'Employment contract',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['legal_text', 'contract_terms'],
  },
  {
    id: 'warning_letter',
    group: 'hr',
    ar: 'خطاب إنذار',
    en: 'Warning letter',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['warning_reason'],
  },
  {
    id: 'termination_letter',
    group: 'hr',
    ar: 'خطاب إنهاء',
    en: 'Termination letter',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['legal_text', 'termination_reason'],
  },
  {
    id: 'salary_certificate',
    group: 'hr',
    ar: 'شهادة راتب',
    en: 'Salary certificate',
    entity: 'driver',
    finance: true,
    requiredPlaceholders: [],
  },
  {
    id: 'experience_cert',
    group: 'hr',
    ar: 'شهادة خبرة',
    en: 'Experience certificate',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'pay_slip',
    group: 'hr',
    ar: 'قسيمة راتب',
    en: 'Pay slip',
    entity: 'payroll_run',
    finance: true,
    requiredPlaceholders: ['qr_payload'],
  },
  {
    id: 'leave_request',
    group: 'hr',
    ar: 'طلب إجازة',
    en: 'Leave request',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: ['leave_dates'],
  },
  {
    id: 'advance_approval',
    group: 'hr',
    ar: 'اعتماد سلفة',
    en: 'Advance approval',
    entity: 'expense',
    finance: true,
    requiredPlaceholders: [],
  },
  {
    id: 'maintenance_request',
    group: 'operations',
    ar: 'طلب صيانة',
    en: 'Maintenance request',
    entity: 'maintenance',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'shift_handover',
    group: 'operations',
    ar: 'تسليم وردية',
    en: 'Shift handover',
    entity: 'driver',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'violation_notice',
    group: 'operations',
    ar: 'إشعار مخالفة',
    en: 'Violation notice',
    entity: 'violation',
    finance: false,
    requiredPlaceholders: [],
  },
  {
    id: 'receipt_voucher',
    group: 'operations',
    ar: 'سند قبض',
    en: 'Receipt voucher',
    entity: 'expense',
    finance: true,
    requiredPlaceholders: [],
  },
  {
    id: 'payment_voucher',
    group: 'operations',
    ar: 'سند صرف',
    en: 'Payment voucher',
    entity: 'expense',
    finance: true,
    requiredPlaceholders: [],
  },
];

export const TEMPLATE_GROUPS: TemplateGroup[] = [
  'vehicle',
  'gear',
  'hr',
  'operations',
];

/**
 * Quick report prints rendered from shared state alongside (not counted
 * in) the 21-template registry: driver card, payroll summary, expense
 * report, document expiry list, attendance sheet.
 */
export const QUICK_PRINTS = [
  { id: 'driver_card', ar: 'بطاقة سائق', en: 'Driver card', finance: false },
  {
    id: 'payroll_summary',
    ar: 'ملخص مسيرة الرواتب',
    en: 'Payroll summary',
    finance: true,
  },
  {
    id: 'expense_report',
    ar: 'تقرير المصروفات',
    en: 'Expense report',
    finance: true,
  },
  {
    id: 'document_expiry_list',
    ar: 'قائمة انتهاء المستندات',
    en: 'Document expiry list',
    finance: false,
  },
  {
    id: 'attendance_sheet',
    ar: 'كشف الحضور',
    en: 'Attendance sheet',
    finance: false,
  },
] as const;

export type QuickPrintId = (typeof QUICK_PRINTS)[number]['id'];

/**
 * Print RBAC: GM/Admin all; Supervisor operational only (finance
 * disabled); Accountant finance only (Phase 2 decision).
 */
export function canPrintFinance(role: Role): boolean {
  return FINANCE.includes(role);
}
export function canPrintTemplate(
  template: Pick<PrintTemplate, 'finance'>,
  role: Role,
): boolean {
  if (MANAGEMENT.includes(role)) return true;
  if (role === 'supervisor') return !template.finance;
  return template.finance; // accountant
}
export const canPrintQuick = canPrintTemplate;

/** Field masking applied to every printed preview, by role. */
export function printMasking(role: Role): {
  salary: boolean;
  iban: boolean;
  fullIqama: boolean;
} {
  return {
    salary: FINANCE.includes(role),
    iban: FINANCE.includes(role),
    fullIqama: MANAGEMENT.includes(role),
  };
}

export interface CompanyLike {
  crNumber: string;
  vatNumber: string;
  addressAr: string;
  addressEn: string;
  phone: string;
  email: string;
}

/** Company placeholders that must render REQUIRED until Mm supplies them. */
export function companyPlaceholders(company: CompanyLike): string[] {
  const missing: string[] = [];
  if (!company.crNumber) missing.push('cr_number');
  if (!company.vatNumber) missing.push('vat_number');
  if (!company.addressAr && !company.addressEn) missing.push('address');
  if (!company.phone) missing.push('phone');
  if (!company.email) missing.push('email');
  return missing;
}

export function requiredPlaceholdersFor(
  template: PrintTemplate,
  company: CompanyLike,
): string[] {
  return [...companyPlaceholders(company), ...template.requiredPlaceholders];
}

/** Deterministic document number for a generated print (demo). */
export function docNumberFor(
  templateId: string,
  entityCode: string,
  date: string,
): string {
  const index = PRINT_TEMPLATES.findIndex((t) => t.id === templateId);
  const seq = index >= 0 ? String(index + 1).padStart(2, '0') : 'QP';
  const code = entityCode.replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'DEMO';
  return `DOC-${date.slice(0, 4)}-${code}${seq}`;
}

export function searchTemplates(
  query: string,
  group: TemplateGroup | 'all',
): PrintTemplate[] {
  const q = query.trim().toLowerCase();
  return PRINT_TEMPLATES.filter((t) => {
    if (group !== 'all' && t.group !== group) return false;
    if (!q) return true;
    return [t.id, t.ar, t.en].join(' ').toLowerCase().includes(q);
  });
}

/**
 * VIVANTIA NOVA — Phase 6: Dashboard + Documents + Settings logic.
 * Pure TypeScript, no runtime imports, no I/O (unit-tested under
 * `node --test`; type-only imports are erased in both worlds, same
 * constraint as payroll-runs.ts / finance.ts).
 *
 * Everything here DERIVES from the shared demo state built in Phases 1–5
 * (drivers / vehicles / payroll runs / expenses / maintenance / audit).
 * No new demo facts are invented:
 * - Company CR / VAT / address / phone / email seed EMPTY and surface as
 *   REQUIRED until Mm supplies them (Settings lets Admin/GM type labelled
 *   demo values; nothing here fabricates a registration number).
 * - Platform rates stay REQUIRED (Phase 5) — Settings only links/reuses
 *   them, it does not define new numbers.
 * - Payroll rule defaults are the founder rules exactly: Sponsored T1
 *   2000 SAR / 450 orders / +9 / −7; Sponsored T2 3200 SAR / 400 threshold
 *   / 1700 SAR car-rent deduction ONLY. Settings may configure demo values
 *   for FUTURE calculations; approved/paid (locked) runs are immutable
 *   snapshots and are never recalculated (payroll-runs.ts guards).
 *
 * RBAC (master prompt Part 10, mirrored as role sets like finance.ts):
 * - Settings edit + payroll-rule management: Admin/GM only
 *   (manage_payroll_rules / edit_salary_rule). Accountant + Supervisor get
 *   a read-only view; Supervisor additionally never sees payroll amounts
 *   (view_salary = no), so rule figures are masked for that role.
 * - Documents: upload Supervisor/Admin/GM, verify Admin/GM, download/
 *   export Supervisor/Admin/GM (Accountant = no on all three in Part 10).
 * - Audit log: Admin/GM only (view_audit_log).
 * - Payroll approval: GM or Admin (founder decision 2026-12-31).
 * Client-side gating is demo-only; production must re-check server-side.
 */
import type {
  DriverCategory,
  FreelancerRule,
  PayrollRule,
} from './payroll-engine';
import type { Role } from './permissions';

/* ── RBAC helpers (Part 10 mirror) ──────────────────────────────────── */

const MANAGEMENT: Role[] = ['admin', 'general_manager'];
const FINANCE: Role[] = ['accountant', 'admin', 'general_manager'];

/** Edit company/payroll/alert settings: Admin/GM (manage_payroll_rules). */
export const canEditSettings = (role: Role) => MANAGEMENT.includes(role);
/** Payroll rule figures follow view_salary: Supervisor never sees them. */
export const canViewPayrollRules = (role: Role) => FINANCE.includes(role);
/** Finance amounts on the dashboard follow view_salary. */
export const canViewFinanceAmounts = (role: Role) => FINANCE.includes(role);
/** Recent audit activity: Admin/GM only (view_audit_log). */
export const canViewAudit = (role: Role) => MANAGEMENT.includes(role);
/** Upload documents: Supervisor/Admin/GM (Accountant = no). */
export const canUploadDocuments = (role: Role) => role !== 'accountant';
/** Verify documents: Admin/GM only. */
export const canVerifyDocuments = (role: Role) => MANAGEMENT.includes(role);
/** Download/export documents: Supervisor/Admin/GM (Accountant = no). */
export const canExportDocuments = (role: Role) => role !== 'accountant';

/* ── Settings ───────────────────────────────────────────────────────── */

export interface CompanySettings {
  nameAr: string;
  nameEn: string;
  /** '' = REQUIRED (not supplied; never invented). */
  crNumber: string;
  vatNumber: string;
  addressAr: string;
  addressEn: string;
  phone: string;
  email: string;
}

export interface PayrollRuleSettings {
  t1: {
    baseAmount: number;
    targetOrders: number;
    extraOrderRate: number;
    underTargetRate: number;
    minimumNetFloor: number;
  };
  t2: {
    packageAmount: number;
    thresholdOrders: number;
    carRentDeduction: number;
    minimumNetFloor: number;
  };
}

export interface PortalSettings {
  company: CompanySettings;
  payroll: PayrollRuleSettings;
  alerts: {
    /** Documents expiring within this many days raise alerts. */
    expiryThresholdDays: number;
  };
  preferences: {
    defaultLang: 'ar' | 'en';
    theme: 'light' | 'dark' | 'system';
  };
  /** Bumped on every save (demo versioning; audit log carries who/when). */
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Founder-rule defaults (master prompt Part 5). Do not change silently. */
export const DEFAULT_SETTINGS: PortalSettings = {
  company: {
    nameAr: 'فيفانتيا نوفا',
    nameEn: 'Vivantia Nova',
    crNumber: '',
    vatNumber: '',
    addressAr: '',
    addressEn: '',
    phone: '',
    email: '',
  },
  payroll: {
    t1: {
      baseAmount: 2000,
      targetOrders: 450,
      extraOrderRate: 9,
      underTargetRate: 7,
      minimumNetFloor: 500,
    },
    t2: {
      packageAmount: 3200,
      thresholdOrders: 400,
      carRentDeduction: 1700,
      minimumNetFloor: 500,
    },
  },
  alerts: { expiryThresholdDays: 30 },
  preferences: { defaultLang: 'ar', theme: 'light' },
  version: 1,
  updatedAt: null,
  updatedBy: null,
};

const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const str = (v: unknown, fallback: string) =>
  typeof v === 'string' ? v : fallback;

/** Defensive merge for persisted demo settings (corrupt → defaults). */
export function mergeSettings(raw: unknown): PortalSettings {
  if (!raw || typeof raw !== 'object') return structuredCloneSafe();
  const r = raw as Partial<PortalSettings>;
  const d = DEFAULT_SETTINGS;
  const company = (r.company ?? {}) as Partial<CompanySettings>;
  const t1 = (r.payroll?.t1 ?? {}) as Partial<PayrollRuleSettings['t1']>;
  const t2 = (r.payroll?.t2 ?? {}) as Partial<PayrollRuleSettings['t2']>;
  return {
    company: {
      nameAr: str(company.nameAr, d.company.nameAr),
      nameEn: str(company.nameEn, d.company.nameEn),
      crNumber: str(company.crNumber, ''),
      vatNumber: str(company.vatNumber, ''),
      addressAr: str(company.addressAr, ''),
      addressEn: str(company.addressEn, ''),
      phone: str(company.phone, ''),
      email: str(company.email, ''),
    },
    payroll: {
      t1: {
        baseAmount: num(t1.baseAmount, d.payroll.t1.baseAmount),
        targetOrders: num(t1.targetOrders, d.payroll.t1.targetOrders),
        extraOrderRate: num(t1.extraOrderRate, d.payroll.t1.extraOrderRate),
        underTargetRate: num(t1.underTargetRate, d.payroll.t1.underTargetRate),
        minimumNetFloor: num(t1.minimumNetFloor, d.payroll.t1.minimumNetFloor),
      },
      t2: {
        packageAmount: num(t2.packageAmount, d.payroll.t2.packageAmount),
        thresholdOrders: num(t2.thresholdOrders, d.payroll.t2.thresholdOrders),
        carRentDeduction: num(
          t2.carRentDeduction,
          d.payroll.t2.carRentDeduction,
        ),
        minimumNetFloor: num(t2.minimumNetFloor, d.payroll.t2.minimumNetFloor),
      },
    },
    alerts: {
      expiryThresholdDays: num(
        r.alerts?.expiryThresholdDays,
        d.alerts.expiryThresholdDays,
      ),
    },
    preferences: {
      defaultLang: r.preferences?.defaultLang === 'en' ? 'en' : 'ar',
      theme:
        r.preferences?.theme === 'dark' || r.preferences?.theme === 'system'
          ? r.preferences.theme
          : 'light',
    },
    version: num(r.version, 1),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : null,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : null,
  };
}

function structuredCloneSafe(): PortalSettings {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as PortalSettings;
}

export type SettingsError =
  | 'company_name_required'
  | 'email_invalid'
  | 'payroll_value_invalid'
  | 'threshold_invalid'
  | 'forbidden';

export function validateSettings(s: PortalSettings): SettingsError[] {
  const errors: SettingsError[] = [];
  if (!s.company.nameAr.trim() || !s.company.nameEn.trim())
    errors.push('company_name_required');
  if (
    s.company.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.company.email.trim())
  )
    errors.push('email_invalid');
  const p = s.payroll;
  const nonNeg = [
    p.t1.baseAmount,
    p.t1.extraOrderRate,
    p.t1.underTargetRate,
    p.t1.minimumNetFloor,
    p.t2.packageAmount,
    p.t2.carRentDeduction,
    p.t2.minimumNetFloor,
  ];
  if (
    nonNeg.some((v) => !Number.isFinite(v) || v < 0) ||
    !Number.isInteger(p.t1.targetOrders) ||
    p.t1.targetOrders <= 0 ||
    !Number.isInteger(p.t2.thresholdOrders) ||
    p.t2.thresholdOrders <= 0
  )
    errors.push('payroll_value_invalid');
  if (
    !Number.isInteger(s.alerts.expiryThresholdDays) ||
    s.alerts.expiryThresholdDays < 1 ||
    s.alerts.expiryThresholdDays > 365
  )
    errors.push('threshold_invalid');
  return errors;
}

/**
 * Save guard used by the UI handler: only Admin/GM, valid values, version
 * bumped. Returns the settings to persist or the error list.
 */
export function saveSettings(
  next: PortalSettings,
  role: Role,
  actorLabel: string,
  at: string,
):
  | { ok: true; settings: PortalSettings }
  | { ok: false; errors: SettingsError[] } {
  if (!canEditSettings(role)) return { ok: false, errors: ['forbidden'] };
  const errors = validateSettings(next);
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    settings: {
      ...next,
      version: next.version + 1,
      updatedAt: at,
      updatedBy: actorLabel,
    },
  };
}

/** Which sections changed (for the audit detail line). */
export function changedSections(
  before: PortalSettings,
  after: PortalSettings,
): string[] {
  const sections: string[] = [];
  if (JSON.stringify(before.company) !== JSON.stringify(after.company))
    sections.push('company');
  if (JSON.stringify(before.payroll) !== JSON.stringify(after.payroll))
    sections.push('payroll_rules');
  if (JSON.stringify(before.alerts) !== JSON.stringify(after.alerts))
    sections.push('alerts');
  if (JSON.stringify(before.preferences) !== JSON.stringify(after.preferences))
    sections.push('preferences');
  return sections;
}

/**
 * The payroll engine rule for a category under the configured settings.
 * Freelancer rules stay per-driver (spec Part 5.4); settings govern the
 * Sponsored T1/T2 parameters. Used for NEW calculations only — locked
 * runs keep their stored lines.
 */
export function payrollRuleFor(
  settings: PortalSettings,
  category: DriverCategory,
  freelancerRule?: FreelancerRule,
): PayrollRule {
  if (category === 'sponsored_t1') {
    const t = settings.payroll.t1;
    return {
      baseAmount: t.baseAmount,
      targetOrders: t.targetOrders,
      extraOrderRate: t.extraOrderRate,
      underTargetRate: t.underTargetRate,
      minimumNetFloor: t.minimumNetFloor,
    };
  }
  if (category === 'sponsored_t2') {
    const t = settings.payroll.t2;
    return {
      baseAmount: t.packageAmount,
      thresholdOrders: t.thresholdOrders,
      carRentDeduction: t.carRentDeduction,
      minimumNetFloor: t.minimumNetFloor,
    };
  }
  return {
    freelancer: freelancerRule,
    minimumNetFloor: freelancerRule?.minimumNetFloor,
  };
}

/** True when payroll settings differ from the founder defaults. */
export function payrollRulesCustomized(settings: PortalSettings): boolean {
  return (
    JSON.stringify(settings.payroll) !==
    JSON.stringify(DEFAULT_SETTINGS.payroll)
  );
}

/* ── Documents registry ─────────────────────────────────────────────── */

export type DocumentType =
  | 'iqama'
  | 'licence'
  | 'passport'
  | 'contract'
  | 'health_card'
  | 'vehicle_registration'
  | 'vehicle_insurance'
  | 'vehicle_inspection'
  | 'company_cr'
  | 'company_vat'
  | 'other';

export const DOCUMENT_TYPES: DocumentType[] = [
  'iqama',
  'licence',
  'passport',
  'contract',
  'health_card',
  'vehicle_registration',
  'vehicle_insurance',
  'vehicle_inspection',
  'company_cr',
  'company_vat',
  'other',
];

export type DocumentOwnerKind = 'driver' | 'vehicle' | 'company';
export type DocumentStatus =
  | 'valid'
  | 'expiring'
  | 'expired'
  | 'missing'
  | 'required';

export interface DocumentRecord {
  id: string;
  type: DocumentType;
  ownerKind: DocumentOwnerKind;
  ownerId: string;
  ownerAr: string;
  ownerEn: string;
  nameAr: string;
  nameEn: string;
  /** Masked at rest — full identifiers never enter the registry/CSV. */
  numberMasked: string | null;
  expiryDate: string | null; // YYYY-MM-DD
  expiryInDays: number | null; // vs today; null = no expiry on file
  status: DocumentStatus;
  /** File NAME only (demo metadata; nothing is uploaded or stored). */
  fileName: string | null;
  verified: boolean;
  source: 'derived' | 'custom';
}

/** A document added through the demo form (persisted locally). */
export interface CustomDocument {
  id: string;
  type: DocumentType;
  ownerKind: DocumentOwnerKind;
  ownerId: string;
  ownerAr: string;
  ownerEn: string;
  nameAr: string;
  nameEn: string;
  numberMasked: string | null;
  expiryDate: string | null;
  fileName: string | null;
  verified: boolean;
  createdBy: string;
  createdAt: string;
}

export function classifyExpiry(
  expiryInDays: number | null,
  thresholdDays: number,
  required = false,
): DocumentStatus {
  if (required) return 'required';
  if (expiryInDays === null) return 'missing';
  if (expiryInDays < 0) return 'expired';
  if (expiryInDays <= thresholdDays) return 'expiring';
  return 'valid';
}

export function isoAddDays(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysUntil(today: string, date: string): number {
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
}

export interface DocumentDriverLike {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  iqamaMasked: string;
  documents: {
    id: string;
    nameAr: string;
    nameEn: string;
    expiryInDays: number | null;
  }[];
}

export interface DocumentVehicleLike {
  id: string;
  plateAr: string;
  plateEn: string;
  make: string;
  model: string;
  chassisMasked: string;
  insuranceExpiryInDays: number;
  inspectionExpiryInDays: number;
  registrationExpiryInDays: number;
}

const DRIVER_DOC_TYPES: Record<string, DocumentType> = {
  iqama: 'iqama',
  license: 'licence',
  contract: 'contract',
  health: 'health_card',
};

/**
 * Build the registry from shared demo state + custom documents + company
 * settings. Driver iqama/licence/contract/health come from the driver
 * record; passport is 'missing' until a custom document is added (no
 * passport data exists in the demo seed — none is invented). Company
 * CR/VAT are REQUIRED while the settings values are empty.
 */
export function buildDocumentRegistry(input: {
  drivers: DocumentDriverLike[];
  vehicles: DocumentVehicleLike[];
  company: CompanySettings;
  custom: CustomDocument[];
  today: string;
  thresholdDays: number;
}): DocumentRecord[] {
  const { today, thresholdDays } = input;
  const records: DocumentRecord[] = [];
  const push = (
    partial: Omit<DocumentRecord, 'status' | 'expiryDate'> & {
      required?: boolean;
    },
  ) => {
    const { required, ...rest } = partial;
    records.push({
      ...rest,
      expiryDate:
        rest.expiryInDays === null
          ? null
          : isoAddDays(today, rest.expiryInDays),
      status: classifyExpiry(rest.expiryInDays, thresholdDays, required),
    });
  };

  for (const d of input.drivers) {
    for (const doc of d.documents) {
      const type = DRIVER_DOC_TYPES[doc.id] ?? 'other';
      push({
        id: `doc-${d.id}-${doc.id}`,
        type,
        ownerKind: 'driver',
        ownerId: d.id,
        ownerAr: d.nameAr,
        ownerEn: d.nameEn,
        nameAr: doc.nameAr,
        nameEn: doc.nameEn,
        numberMasked: type === 'iqama' ? d.iqamaMasked : null,
        expiryInDays: doc.expiryInDays,
        fileName: null,
        verified: doc.expiryInDays !== null,
        source: 'derived',
      });
    }
    if (
      !input.custom.some((c) => c.ownerId === d.id && c.type === 'passport')
    ) {
      push({
        id: `doc-${d.id}-passport`,
        type: 'passport',
        ownerKind: 'driver',
        ownerId: d.id,
        ownerAr: d.nameAr,
        ownerEn: d.nameEn,
        nameAr: 'جواز السفر',
        nameEn: 'Passport',
        numberMasked: null,
        expiryInDays: null,
        fileName: null,
        verified: false,
        source: 'derived',
      });
    }
  }

  for (const v of input.vehicles) {
    const ownerAr = `${v.plateAr} — ${v.make} ${v.model}`;
    const ownerEn = `${v.plateEn} — ${v.make} ${v.model}`;
    const vehicleDocs: {
      type: DocumentType;
      nameAr: string;
      nameEn: string;
      days: number;
      numberMasked: string | null;
    }[] = [
      {
        type: 'vehicle_registration',
        nameAr: 'استمارة المركبة',
        nameEn: 'Vehicle registration',
        days: v.registrationExpiryInDays,
        numberMasked: v.chassisMasked,
      },
      {
        type: 'vehicle_insurance',
        nameAr: 'تأمين المركبة',
        nameEn: 'Vehicle insurance',
        days: v.insuranceExpiryInDays,
        numberMasked: null,
      },
      {
        type: 'vehicle_inspection',
        nameAr: 'الفحص الدوري',
        nameEn: 'Periodic inspection',
        days: v.inspectionExpiryInDays,
        numberMasked: null,
      },
    ];
    for (const doc of vehicleDocs) {
      push({
        id: `doc-${v.id}-${doc.type}`,
        type: doc.type,
        ownerKind: 'vehicle',
        ownerId: v.id,
        ownerAr,
        ownerEn,
        nameAr: doc.nameAr,
        nameEn: doc.nameEn,
        numberMasked: doc.numberMasked,
        expiryInDays: doc.days,
        fileName: null,
        verified: true,
        source: 'derived',
      });
    }
  }

  const companyDocs: {
    type: DocumentType;
    nameAr: string;
    nameEn: string;
    value: string;
  }[] = [
    {
      type: 'company_cr',
      nameAr: 'السجل التجاري (CR)',
      nameEn: 'Commercial Registration (CR)',
      value: input.company.crNumber.trim(),
    },
    {
      type: 'company_vat',
      nameAr: 'شهادة ضريبة القيمة المضافة (VAT)',
      nameEn: 'VAT certificate',
      value: input.company.vatNumber.trim(),
    },
  ];
  for (const doc of companyDocs) {
    const hasCustom = input.custom.some(
      (c) => c.ownerKind === 'company' && c.type === doc.type,
    );
    if (hasCustom) continue;
    push({
      id: `doc-company-${doc.type}`,
      type: doc.type,
      ownerKind: 'company',
      ownerId: 'company',
      ownerAr: input.company.nameAr,
      ownerEn: input.company.nameEn,
      nameAr: doc.nameAr,
      nameEn: doc.nameEn,
      // Entered demo value shown as-is (company registration, not personal
      // data); empty stays REQUIRED — never a fabricated number.
      numberMasked: doc.value || null,
      // No expiry is known for company docs; do not invent one. A value on
      // file with no expiry classifies as valid via a far sentinel avoided:
      // expiryInDays null + required=false would read 'missing', so pass a
      // large-but-honest marker only when a value exists is also invention.
      // Instead: required when empty; when present, status overridden below.
      expiryInDays: null,
      fileName: null,
      verified: false,
      source: 'derived',
      required: !doc.value,
    });
    if (doc.value) {
      const rec = records[records.length - 1]!;
      rec.status = 'valid';
    }
  }

  for (const c of input.custom) {
    const expiryInDays = c.expiryDate ? daysUntil(today, c.expiryDate) : null;
    records.push({
      id: c.id,
      type: c.type,
      ownerKind: c.ownerKind,
      ownerId: c.ownerId,
      ownerAr: c.ownerAr,
      ownerEn: c.ownerEn,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      numberMasked: c.numberMasked,
      expiryDate: c.expiryDate,
      expiryInDays,
      status: classifyExpiry(expiryInDays, thresholdDays),
      fileName: c.fileName,
      verified: c.verified,
      source: 'custom',
    });
  }

  return sortDocuments(records);
}

/** Most urgent first: expired/expiring by days, then valid, missing last. */
export function sortDocuments(docs: DocumentRecord[]): DocumentRecord[] {
  const rank = (d: DocumentRecord) =>
    d.status === 'expired'
      ? 0
      : d.status === 'expiring'
        ? 1
        : d.status === 'required'
          ? 2
          : d.status === 'missing'
            ? 3
            : 4;
  return [...docs].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    const da = a.expiryInDays ?? Number.POSITIVE_INFINITY;
    const db = b.expiryInDays ?? Number.POSITIVE_INFINITY;
    if (da !== db) return da - db;
    return a.id.localeCompare(b.id);
  });
}

export interface DocumentFilter {
  type?: DocumentType | 'all';
  status?: DocumentStatus | 'all';
  ownerKind?: DocumentOwnerKind | 'all';
  /** Expiring within N days (already-expired included as most urgent). */
  withinDays?: number | null;
  query?: string;
}

export function filterDocuments(
  docs: DocumentRecord[],
  f: DocumentFilter,
): DocumentRecord[] {
  const q = (f.query ?? '').trim().toLowerCase();
  return docs.filter((d) => {
    if (f.type && f.type !== 'all' && d.type !== f.type) return false;
    if (f.status && f.status !== 'all' && d.status !== f.status) return false;
    if (f.ownerKind && f.ownerKind !== 'all' && d.ownerKind !== f.ownerKind)
      return false;
    if (
      f.withinDays !== undefined &&
      f.withinDays !== null &&
      (d.expiryInDays === null || d.expiryInDays > f.withinDays)
    )
      return false;
    if (!q) return true;
    return [
      d.nameAr,
      d.nameEn,
      d.ownerAr,
      d.ownerEn,
      d.numberMasked ?? '',
      d.type,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
}

export function documentCounts(docs: DocumentRecord[]) {
  const count = (s: DocumentStatus) =>
    docs.filter((d) => d.status === s).length;
  return {
    total: docs.length,
    valid: count('valid'),
    expiring: count('expiring'),
    expired: count('expired'),
    missing: count('missing'),
    required: count('required'),
    /** Expired + expiring within the alert threshold (dashboard KPI). */
    attention: count('expired') + count('expiring'),
  };
}

export type DocumentError =
  | 'name_required'
  | 'owner_required'
  | 'expiry_invalid'
  | 'forbidden';

export function validateCustomDocument(
  input: {
    nameEn: string;
    ownerId: string;
    expiryDate: string | null;
  },
  role: Role,
): DocumentError | null {
  if (!canUploadDocuments(role)) return 'forbidden';
  if (!input.nameEn.trim()) return 'name_required';
  if (!input.ownerId) return 'owner_required';
  if (input.expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate))
    return 'expiry_invalid';
  return null;
}

/** Mask a document number for storage/display: keep first + last 3 chars. */
export function maskDocumentNumber(raw: string): string | null {
  const compact = raw.replace(/\s/g, '');
  if (!compact) return null;
  if (compact.length <= 5) return '••••••';
  return `${compact[0]}••••••${compact.slice(-3)}`;
}

/* ── Dashboard aggregation ──────────────────────────────────────────── */

export interface DashboardDriverLike {
  category: string;
  platform: string;
  status: string;
  ordersThisMonth: number;
  deductions: { status: string; amount: number }[];
}

export interface DashboardInput {
  drivers: DashboardDriverLike[];
  vehicles: { id: string; status: string; odometerKm: number }[];
  runs: {
    period: string;
    status: string;
    totals: { netPayroll: number; orders: number; drivers: number };
  }[];
  expenses: {
    status: string;
    amount: number;
    platform: string | null;
    date: string;
  }[];
  maintenance: {
    id: string;
    vehicleId: string;
    status: string;
    nextServiceDate: string | null;
    nextServiceKm: number | null;
  }[];
  documents: DocumentRecord[];
  today: string;
}

export interface DashboardAlert {
  kind:
    | 'document_expired'
    | 'document_expiring'
    | 'document_required'
    | 'maintenance_overdue'
    | 'pending_deductions'
    | 'pending_expenses'
    | 'pending_payroll';
  severity: 'critical' | 'warning' | 'info';
  refId: string;
  ownerAr: string;
  ownerEn: string;
  nameAr: string;
  nameEn: string;
  daysLeft: number | null;
  count: number | null;
}

export interface DashboardSummary {
  totalDrivers: number;
  activeDrivers: number;
  activeByCategory: { key: string; count: number }[];
  activeByPlatform: { key: string; active: number; orders: number }[];
  totalOrders: number;
  latestRun: {
    period: string;
    status: string;
    netPayroll: number;
    orders: number;
    drivers: number;
  } | null;
  pendingDeductions: { count: number; total: number };
  pendingExpenses: { count: number; total: number };
  countedExpensesTotal: number;
  pendingPayrollApprovals: number;
  vehiclesTotal: number;
  vehiclesInMaintenance: number;
  overdueMaintenance: number;
  documents: ReturnType<typeof documentCounts>;
  /** CSS-bar chart series. */
  payrollByPeriod: { key: string; value: number }[];
  expensesByPlatform: { key: string; value: number }[];
  ordersByPlatform: { key: string; value: number }[];
  alerts: DashboardAlert[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Executive aggregation over shared demo state. Totals reconcile with the
 * source modules by construction (same counted-expense rule as finance.ts:
 * approved+paid; same maintenance-due rule: next-service date passed or
 * odometer reached, completed records only carry the marker).
 */
export function dashboardSummary(input: DashboardInput): DashboardSummary {
  const active = input.drivers.filter((d) => d.status === 'active');
  const groupCount = (
    rows: DashboardDriverLike[],
    keyOf: (d: DashboardDriverLike) => string,
  ) => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(keyOf(r), (map.get(keyOf(r)) ?? 0) + 1);
    return [...map.entries()]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => a.key.localeCompare(b.key));
  };

  const platforms = [...new Set(input.drivers.map((d) => d.platform))].sort();
  const activeByPlatform = platforms.map((key) => ({
    key,
    active: active.filter((d) => d.platform === key).length,
    orders: input.drivers
      .filter((d) => d.platform === key)
      .reduce((s, d) => s + d.ordersThisMonth, 0),
  }));

  const sortedRuns = [...input.runs].sort((a, b) =>
    a.period.localeCompare(b.period),
  );
  const latest = sortedRuns[sortedRuns.length - 1] ?? null;

  const pendingDeductions = input.drivers.flatMap((d) =>
    d.deductions.filter((x) => x.status === 'pending'),
  );
  const pendingExpenses = input.expenses.filter((e) => e.status === 'pending');
  const countedExpenses = input.expenses.filter(
    (e) => e.status === 'approved' || e.status === 'paid',
  );

  const odometerByVehicle = new Map(
    input.vehicles.map((v) => [v.id, v.odometerKm]),
  );
  const overdue = input.maintenance.filter((m) => {
    if (m.status !== 'completed') return false;
    const daysLeft = m.nextServiceDate
      ? daysUntil(input.today, m.nextServiceDate)
      : null;
    const odo = odometerByVehicle.get(m.vehicleId);
    const kmLeft =
      m.nextServiceKm !== null && odo !== undefined
        ? m.nextServiceKm - odo
        : null;
    return (
      (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0)
    );
  });

  const expensesByPlatform = platforms.map((key) => ({
    key,
    value: round2(
      countedExpenses
        .filter((e) => e.platform === key)
        .reduce((s, e) => s + e.amount, 0),
    ),
  }));

  const alerts: DashboardAlert[] = [];
  for (const d of input.documents) {
    if (d.status === 'expired' || d.status === 'expiring') {
      alerts.push({
        kind: d.status === 'expired' ? 'document_expired' : 'document_expiring',
        severity: d.status === 'expired' ? 'critical' : 'warning',
        refId: d.id,
        ownerAr: d.ownerAr,
        ownerEn: d.ownerEn,
        nameAr: d.nameAr,
        nameEn: d.nameEn,
        daysLeft: d.expiryInDays,
        count: null,
      });
    } else if (d.status === 'required') {
      alerts.push({
        kind: 'document_required',
        severity: 'warning',
        refId: d.id,
        ownerAr: d.ownerAr,
        ownerEn: d.ownerEn,
        nameAr: d.nameAr,
        nameEn: d.nameEn,
        daysLeft: null,
        count: null,
      });
    }
  }
  for (const m of overdue) {
    alerts.push({
      kind: 'maintenance_overdue',
      severity: 'critical',
      refId: m.id,
      ownerAr: m.vehicleId,
      ownerEn: m.vehicleId,
      nameAr: 'صيانة متأخرة',
      nameEn: 'Overdue maintenance',
      daysLeft: m.nextServiceDate
        ? daysUntil(input.today, m.nextServiceDate)
        : null,
      count: null,
    });
  }
  if (pendingDeductions.length > 0)
    alerts.push({
      kind: 'pending_deductions',
      severity: 'info',
      refId: 'deductions',
      ownerAr: '',
      ownerEn: '',
      nameAr: 'خصومات بانتظار الاعتماد',
      nameEn: 'Deductions awaiting approval',
      daysLeft: null,
      count: pendingDeductions.length,
    });
  if (pendingExpenses.length > 0)
    alerts.push({
      kind: 'pending_expenses',
      severity: 'info',
      refId: 'expenses',
      ownerAr: '',
      ownerEn: '',
      nameAr: 'مصروفات بانتظار الاعتماد',
      nameEn: 'Expenses awaiting approval',
      daysLeft: null,
      count: pendingExpenses.length,
    });
  const pendingPayrollApprovals = input.runs.filter(
    (r) => r.status === 'pending_approval',
  ).length;
  if (pendingPayrollApprovals > 0)
    alerts.push({
      kind: 'pending_payroll',
      severity: 'warning',
      refId: 'payroll',
      ownerAr: '',
      ownerEn: '',
      nameAr: 'مسيرة رواتب بانتظار اعتماد المدير العام',
      nameEn: 'Payroll run awaiting GM approval',
      daysLeft: null,
      count: pendingPayrollApprovals,
    });

  const severityRank = { critical: 0, warning: 1, info: 2 } as const;
  alerts.sort((a, b) => {
    const s = severityRank[a.severity] - severityRank[b.severity];
    if (s !== 0) return s;
    return (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999);
  });

  return {
    totalDrivers: input.drivers.length,
    activeDrivers: active.length,
    activeByCategory: groupCount(active, (d) => d.category),
    activeByPlatform,
    totalOrders: input.drivers.reduce((s, d) => s + d.ordersThisMonth, 0),
    latestRun: latest
      ? {
          period: latest.period,
          status: latest.status,
          netPayroll: latest.totals.netPayroll,
          orders: latest.totals.orders,
          drivers: latest.totals.drivers,
        }
      : null,
    pendingDeductions: {
      count: pendingDeductions.length,
      total: round2(pendingDeductions.reduce((s, d) => s + d.amount, 0)),
    },
    pendingExpenses: {
      count: pendingExpenses.length,
      total: round2(pendingExpenses.reduce((s, e) => s + e.amount, 0)),
    },
    countedExpensesTotal: round2(
      countedExpenses.reduce((s, e) => s + e.amount, 0),
    ),
    pendingPayrollApprovals,
    vehiclesTotal: input.vehicles.length,
    vehiclesInMaintenance: input.vehicles.filter(
      (v) => v.status === 'in_maintenance',
    ).length,
    overdueMaintenance: overdue.length,
    documents: documentCounts(input.documents),
    payrollByPeriod: sortedRuns.map((r) => ({
      key: r.period,
      value: r.totals.netPayroll,
    })),
    expensesByPlatform,
    ordersByPlatform: activeByPlatform.map((p) => ({
      key: p.key,
      value: p.orders,
    })),
    alerts,
  };
}

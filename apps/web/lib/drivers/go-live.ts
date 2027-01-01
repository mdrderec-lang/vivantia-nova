/**
 * VIVANTIA NOVA — Phase 11: go-live setup wizard + readiness logic.
 * Pure TypeScript, no runtime imports, no I/O (unit-tested under
 * `node --test`; type-only imports are erased in both worlds, same
 * constraint as overview.ts / finance.ts).
 *
 * SECURITY CONTRACT (the whole point of this module):
 * - The persisted go-live state contains NO secret values, ever. Supabase
 *   keys are recorded as presence booleans only (`supabaseAnonKeyPresent`,
 *   `supabaseServiceRoleKeyPresent`) — there is no field that could hold a
 *   key value, and `sanitizeGoLive` whitelists known non-secret fields and
 *   drops everything else (unknown keys and secret-shaped keys alike).
 * - Company CR/VAT/contact values are founder-supplied demo inputs reused
 *   from PortalSettings.company (Phase 6); nothing is invented here and
 *   format checks are hints only — never a claim of official verification.
 * - Platform rates are read from Phase 5 platform settings (REQUIRED until
 *   the founder enters contractual values); this module only reads whether
 *   a rate exists, it never defines one.
 *
 * READINESS WEIGHTS (required items sum to exactly 100; optional = 0):
 *   Company profile 20 · Domain & env 25 · Platform rates 12 · Legal 10 ·
 *   Arabic review 5 · Data readiness 16 · GitHub/deploy 12.
 * Documents completeness earns its weight proportionally; every other
 * item is all-or-nothing. Blockers are missing required items ordered by
 * severity (critical → low), then weight descending.
 *
 * RBAC: editing is Admin/GM only (same management set as Settings,
 * manage_payroll_rules). Accountant/Supervisor are read-only; the wizard
 * shows platform-rate STATUS only (no amounts), so Supervisor salary
 * masking (view_salary = no) is preserved.
 */
import type { PlatformSettings } from './finance';
import type { CompanySettings } from './overview';
import type { Role } from './permissions';

/** localStorage key for the demo go-live state (portal-owned). */
export const GO_LIVE_STORAGE_KEY = 'vn-go-live-demo-v1';
/**
 * Shared localStorage key read by the public contact page. Written by the
 * portal whenever a valid company contact email is saved in Settings /
 * the wizard; contains ONLY that public contact email (no secrets).
 */
export const CONTACT_CHANNEL_STORAGE_KEY = 'vn-contact-channel-demo-v1';

export type LegalStatus = 'missing' | 'draft' | 'final';
export type ArabicReviewStatus = 'missing' | 'in_progress' | 'signed_off';
export type BranchPushedStatus = 'missing' | 'pushed';
export type MergeDecision = 'pending' | 'merge_to_main' | 'keep_branch';

export interface GoLiveState {
  /** Production site URL (non-secret), '' = REQUIRED. */
  siteUrl: string;
  /** Supabase project URL (non-secret), '' = REQUIRED. */
  supabaseUrl: string;
  /** Presence only — the anon key value is NEVER stored here. */
  supabaseAnonKeyPresent: boolean;
  /** Presence only — the service-role key value is NEVER stored here. */
  supabaseServiceRoleKeyPresent: boolean;
  legalPrivacyStatus: LegalStatus;
  legalTermsStatus: LegalStatus;
  arabicReviewStatus: ArabicReviewStatus;
  /** Founder confirms real (non-demo) drivers have been entered/imported. */
  realDriversConfirmed: boolean;
  /** Founder confirms real (non-demo) vehicles have been entered/imported. */
  realVehiclesConfirmed: boolean;
  branchPushedStatus: BranchPushedStatus;
  mergeDecision: MergeDecision;
  /** Hosting target label chosen by the founder, '' = undecided. */
  hostingTarget: string;
  /** Optional: captcha site key configured on the host (presence only). */
  captchaPresent: boolean;
  /** Optional: preview/staging environment exists. */
  previewEnvPresent: boolean;
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export const DEFAULT_GO_LIVE: GoLiveState = {
  siteUrl: '',
  supabaseUrl: '',
  supabaseAnonKeyPresent: false,
  supabaseServiceRoleKeyPresent: false,
  legalPrivacyStatus: 'missing',
  legalTermsStatus: 'missing',
  arabicReviewStatus: 'missing',
  realDriversConfirmed: false,
  realVehiclesConfirmed: false,
  branchPushedStatus: 'missing',
  mergeDecision: 'pending',
  hostingTarget: '',
  captchaPresent: false,
  previewEnvPresent: false,
  version: 1,
  updatedAt: null,
  updatedBy: null,
};

/** Key names that must never appear in go-live state (secret values). */
export const SECRET_FIELD_NAMES = [
  'anonKey',
  'serviceRoleKey',
  'supabaseAnonKey',
  'supabaseServiceRoleKey',
  'apiKey',
  'secret',
  'password',
  'token',
  'privateKey',
] as const;

const str = (v: unknown, max = 300) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const bool = (v: unknown) => v === true;
const oneOf = <T extends string>(
  v: unknown,
  allowed: readonly T[],
  fb: T,
): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v)
    ? (v as T)
    : fb;

/**
 * Whitelist sanitizer: builds state field-by-field from known non-secret
 * keys only. Unknown keys — including any secret-shaped key a corrupt or
 * hostile payload carries — are dropped, never copied through.
 */
export function sanitizeGoLive(raw: unknown): GoLiveState {
  const r =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    siteUrl: str(r.siteUrl),
    supabaseUrl: str(r.supabaseUrl),
    supabaseAnonKeyPresent: bool(r.supabaseAnonKeyPresent),
    supabaseServiceRoleKeyPresent: bool(r.supabaseServiceRoleKeyPresent),
    legalPrivacyStatus: oneOf(
      r.legalPrivacyStatus,
      ['missing', 'draft', 'final'] as const,
      'missing',
    ),
    legalTermsStatus: oneOf(
      r.legalTermsStatus,
      ['missing', 'draft', 'final'] as const,
      'missing',
    ),
    arabicReviewStatus: oneOf(
      r.arabicReviewStatus,
      ['missing', 'in_progress', 'signed_off'] as const,
      'missing',
    ),
    realDriversConfirmed: bool(r.realDriversConfirmed),
    realVehiclesConfirmed: bool(r.realVehiclesConfirmed),
    branchPushedStatus: oneOf(
      r.branchPushedStatus,
      ['missing', 'pushed'] as const,
      'missing',
    ),
    mergeDecision: oneOf(
      r.mergeDecision,
      ['pending', 'merge_to_main', 'keep_branch'] as const,
      'pending',
    ),
    hostingTarget: str(r.hostingTarget, 120),
    captchaPresent: bool(r.captchaPresent),
    previewEnvPresent: bool(r.previewEnvPresent),
    version:
      typeof r.version === 'number' && Number.isFinite(r.version)
        ? Math.max(1, Math.floor(r.version))
        : 1,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : null,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : null,
  };
}

/** True if an object carries any secret-shaped key (defense in depth). */
export function containsSecretField(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  return Object.keys(value as Record<string, unknown>).some((k) =>
    (SECRET_FIELD_NAMES as readonly string[]).includes(k),
  );
}

/* ── RBAC ─────────────────────────────────────────────────────────────── */

const MANAGEMENT: Role[] = ['admin', 'general_manager'];

/** Edit the wizard: Admin/GM only (mirrors canEditSettings). */
export const canEditGoLive = (role: Role) => MANAGEMENT.includes(role);
/** View readiness: every management role, read-only for non-editors. */
export const canViewGoLive = (_role: Role) => true;

/* ── Format validators (hints only, never official verification) ─────── */

export const isValidEmail = (v: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Saudi mobile (+9665xxxxxxxx / 05xxxxxxxx) or general intl 7–15 digits. */
export function isValidPhone(v: string): boolean {
  const compact = v.replace(/[\s()-]/g, '');
  return /^(\+9665\d{8}|05\d{8}|\+[1-9]\d{6,14})$/.test(compact);
}

/** Production URL: https, real host, never localhost. */
export function isValidSiteUrl(v: string): boolean {
  try {
    const u = new URL(v.trim());
    return (
      u.protocol === 'https:' &&
      u.hostname.includes('.') &&
      u.hostname !== 'localhost' &&
      !u.hostname.endsWith('.local')
    );
  } catch {
    return false;
  }
}

/** Supabase project URL hint: https://<ref>.supabase.co (non-secret). */
export function isValidSupabaseUrl(v: string): boolean {
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' && u.hostname.endsWith('.supabase.co');
  } catch {
    return false;
  }
}

/** CR format hint only: 10 digits (Saudi commercial registration). */
export const isPlausibleCr = (v: string) =>
  /^\d{10}$/.test(v.replace(/\s/g, ''));

/** VAT format hint only: 15 digits, starts and ends with 3 (ZATCA TIN). */
export const isPlausibleVat = (v: string) =>
  /^3\d{13}3$/.test(v.replace(/\s/g, ''));

export type GoLiveFieldError =
  | 'email_invalid'
  | 'phone_invalid'
  | 'site_url_invalid'
  | 'supabase_url_invalid'
  | 'cr_format'
  | 'vat_format'
  | 'forbidden';

/**
 * Validate non-empty fields before save. Empty = still REQUIRED (allowed
 * to save progress); malformed non-empty values block the save so bad
 * formats never silently count as "done".
 */
export function validateGoLiveInput(input: {
  company: CompanySettings;
  goLive: GoLiveState;
}): GoLiveFieldError[] {
  const errors: GoLiveFieldError[] = [];
  const c = input.company;
  const g = input.goLive;
  if (c.email.trim() && !isValidEmail(c.email)) errors.push('email_invalid');
  if (c.phone.trim() && !isValidPhone(c.phone)) errors.push('phone_invalid');
  if (c.crNumber.trim() && !isPlausibleCr(c.crNumber)) errors.push('cr_format');
  if (c.vatNumber.trim() && !isPlausibleVat(c.vatNumber))
    errors.push('vat_format');
  if (g.siteUrl.trim() && !isValidSiteUrl(g.siteUrl))
    errors.push('site_url_invalid');
  if (g.supabaseUrl.trim() && !isValidSupabaseUrl(g.supabaseUrl))
    errors.push('supabase_url_invalid');
  return errors;
}

/** Save with RBAC + validation; bumps version, stamps actor/time. */
export function saveGoLive(
  next: GoLiveState,
  company: CompanySettings,
  role: Role,
  actor: string,
  nowIso: string,
):
  | { ok: true; state: GoLiveState }
  | { ok: false; errors: GoLiveFieldError[] } {
  if (!canEditGoLive(role)) return { ok: false, errors: ['forbidden'] };
  const clean = sanitizeGoLive(next);
  const errors = validateGoLiveInput({ company, goLive: clean });
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    state: {
      ...clean,
      version: clean.version + 1,
      updatedAt: nowIso,
      updatedBy: actor,
    },
  };
}

/* ── Readiness scoring ────────────────────────────────────────────────── */

export type ReadinessGroupId =
  | 'company'
  | 'domain_env'
  | 'platforms'
  | 'legal'
  | 'arabic'
  | 'data'
  | 'deploy';

export type ItemStatus = 'done' | 'missing' | 'optional';
export type Severity = 'critical' | 'high' | 'medium' | 'low';

export interface ReadinessItem {
  id: string;
  group: ReadinessGroupId;
  status: ItemStatus;
  /** Required weight (optional items = 0, excluded from the %). */
  weight: number;
  /** Weight actually earned (documents completeness is proportional). */
  earned: number;
  severity: Severity;
  labelAr: string;
  labelEn: string;
  /** Masked display value for reports — never a secret, never full CR/VAT. */
  valueMasked: string;
  /** Portal module index to jump to, when one exists. */
  moduleIndex: number | null;
}

export interface ReadinessGroup {
  id: ReadinessGroupId;
  labelAr: string;
  labelEn: string;
  weight: number;
  earned: number;
  percent: number;
  items: ReadinessItem[];
}

export interface DataReadinessInput {
  driverCount: number;
  vehicleCount: number;
  demoDriverCount: number;
  demoVehicleCount: number;
  documentsTotal: number;
  /** Documents neither missing/required/expired. */
  documentsComplete: number;
}

export interface ReadinessReport {
  percent: number;
  earned: number;
  totalWeight: number;
  groups: ReadinessGroup[];
  /** Missing required items, severity-ordered then weight descending. */
  blockers: ReadinessItem[];
  unlocksAr: string[];
  unlocksEn: string[];
}

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const maskTail = (v: string) => {
  const t = v.trim();
  return t ? `••••${t.slice(-2)}` : 'REQUIRED';
};
const maskEmail = (v: string) => {
  const t = v.trim();
  if (!t) return 'REQUIRED';
  const at = t.indexOf('@');
  return at > 0 ? `•••@${t.slice(at + 1)}` : '•••';
};

export const UNLOCKS_AR = [
  'بناء إنتاجي على نطاق حقيقي مع HTTPS',
  'تسجيل دخول حقيقي عبر Supabase Auth مع RLS (بدل الدخول التجريبي)',
  'قناة تواصل عاملة لصفحة الاتصال (إرسال فعلي عبر الخادم)',
  'ترويسات قسائم رواتب كاملة (CR/VAT/تواصل) ورمز QR للتحقق',
];
export const UNLOCKS_EN = [
  'Production build on a real domain with HTTPS',
  'Real Supabase Auth sign-in with RLS (replacing the demo login)',
  'Working contact-form channel (real server-side delivery)',
  'Complete payslip headers (CR/VAT/contact) and verification QR',
];

export function buildReadiness(input: {
  company: CompanySettings;
  goLive: GoLiveState;
  platformSettings: PlatformSettings[];
  data: DataReadinessInput;
}): ReadinessReport {
  const { company: c, goLive: g, data } = input;
  const item = (
    partial: Omit<ReadinessItem, 'earned'> & { earned?: number },
  ): ReadinessItem => ({
    ...partial,
    earned: partial.earned ?? (partial.status === 'done' ? partial.weight : 0),
  });

  const docRatio =
    data.documentsTotal > 0
      ? Math.min(1, data.documentsComplete / data.documentsTotal)
      : 0;

  const groupsRaw: Array<{
    id: ReadinessGroupId;
    labelAr: string;
    labelEn: string;
    items: ReadinessItem[];
  }> = [
    {
      id: 'company',
      labelAr: 'ملف الشركة',
      labelEn: 'Company profile',
      items: [
        item({
          id: 'company_name',
          group: 'company',
          status: c.nameAr.trim() && c.nameEn.trim() ? 'done' : 'missing',
          weight: 2,
          severity: 'medium',
          labelAr: 'اسم الشركة (عربي/إنجليزي)',
          labelEn: 'Company name (AR/EN)',
          valueMasked: c.nameEn.trim() || 'REQUIRED',
          moduleIndex: 11,
        }),
        item({
          id: 'company_cr',
          group: 'company',
          status: isPlausibleCr(c.crNumber) ? 'done' : 'missing',
          weight: 5,
          severity: 'critical',
          labelAr: 'رقم السجل التجاري (CR)',
          labelEn: 'Commercial registration (CR)',
          valueMasked: maskTail(c.crNumber),
          moduleIndex: 11,
        }),
        item({
          id: 'company_vat',
          group: 'company',
          status: isPlausibleVat(c.vatNumber) ? 'done' : 'missing',
          weight: 4,
          severity: 'high',
          labelAr: 'الرقم الضريبي (VAT)',
          labelEn: 'VAT number',
          valueMasked: maskTail(c.vatNumber),
          moduleIndex: 11,
        }),
        item({
          id: 'company_address',
          group: 'company',
          status: c.addressAr.trim() && c.addressEn.trim() ? 'done' : 'missing',
          weight: 3,
          severity: 'medium',
          labelAr: 'العنوان (عربي/إنجليزي)',
          labelEn: 'Address (AR/EN)',
          valueMasked:
            c.addressEn.trim() || c.addressAr.trim() ? '••••' : 'REQUIRED',
          moduleIndex: 11,
        }),
        item({
          id: 'company_phone',
          group: 'company',
          status: isValidPhone(c.phone) ? 'done' : 'missing',
          weight: 3,
          severity: 'high',
          labelAr: 'هاتف التواصل',
          labelEn: 'Contact phone',
          valueMasked: maskTail(c.phone),
          moduleIndex: 11,
        }),
        item({
          id: 'company_email',
          group: 'company',
          status: isValidEmail(c.email) ? 'done' : 'missing',
          weight: 3,
          severity: 'high',
          labelAr: 'بريد التواصل (قناة صفحة الاتصال)',
          labelEn: 'Contact email (contact-page channel)',
          valueMasked: maskEmail(c.email),
          moduleIndex: 11,
        }),
      ],
    },
    {
      id: 'domain_env',
      labelAr: 'النطاق والبيئة',
      labelEn: 'Domain & environment',
      items: [
        item({
          id: 'site_url',
          group: 'domain_env',
          status: isValidSiteUrl(g.siteUrl) ? 'done' : 'missing',
          weight: 7,
          severity: 'critical',
          labelAr: 'رابط الموقع الإنتاجي (HTTPS)',
          labelEn: 'Production site URL (HTTPS)',
          valueMasked: g.siteUrl.trim() || 'REQUIRED',
          moduleIndex: null,
        }),
        item({
          id: 'supabase_url',
          group: 'domain_env',
          status: isValidSupabaseUrl(g.supabaseUrl) ? 'done' : 'missing',
          weight: 6,
          severity: 'critical',
          labelAr: 'رابط مشروع Supabase',
          labelEn: 'Supabase project URL',
          valueMasked: g.supabaseUrl.trim() || 'REQUIRED',
          moduleIndex: null,
        }),
        item({
          id: 'supabase_anon_present',
          group: 'domain_env',
          status: g.supabaseAnonKeyPresent ? 'done' : 'missing',
          weight: 6,
          severity: 'critical',
          labelAr: 'مفتاح Supabase العام (anon) مُعدّ على المضيف — حضور فقط',
          labelEn: 'Supabase anon key set on host — presence only',
          valueMasked: g.supabaseAnonKeyPresent ? 'present' : 'REQUIRED',
          moduleIndex: null,
        }),
        item({
          id: 'supabase_service_present',
          group: 'domain_env',
          status: g.supabaseServiceRoleKeyPresent ? 'done' : 'missing',
          weight: 6,
          severity: 'critical',
          labelAr:
            'مفتاح service-role مُعدّ على المضيف — حضور فقط، لا يُخزّن هنا أبداً',
          labelEn:
            'Service-role key set on host — presence only, never stored here',
          valueMasked: g.supabaseServiceRoleKeyPresent ? 'present' : 'REQUIRED',
          moduleIndex: null,
        }),
        item({
          id: 'captcha_optional',
          group: 'domain_env',
          status: 'optional',
          weight: 0,
          severity: 'low',
          labelAr: 'Captcha على المضيف (اختياري)',
          labelEn: 'Captcha configured on host (optional)',
          valueMasked: g.captchaPresent ? 'present' : '—',
          moduleIndex: null,
        }),
        item({
          id: 'preview_env_optional',
          group: 'domain_env',
          status: 'optional',
          weight: 0,
          severity: 'low',
          labelAr: 'بيئة معاينة/تجربة (اختياري)',
          labelEn: 'Preview/staging environment (optional)',
          valueMasked: g.previewEnvPresent ? 'present' : '—',
          moduleIndex: null,
        }),
      ],
    },
    {
      id: 'platforms',
      labelAr: 'أسعار المنصات',
      labelEn: 'Platform rates',
      items: (['hungerstation', 'jahez', 'keeta', 'ninja'] as const).map(
        (code) => {
          const s = input.platformSettings.find((p) => p.code === code);
          const done = Boolean(
            s &&
            s.ratePerDriverSar !== null &&
            s.commissionPercent !== null &&
            s.billingCycle !== null,
          );
          const names: Record<string, [string, string]> = {
            hungerstation: ['هنقرستيشن', 'Hungerstation'],
            jahez: ['جاهز', 'Jahez'],
            keeta: ['كيتا', 'Keeta'],
            ninja: ['نينجا', 'Ninja'],
          };
          return item({
            id: `platform_${code}`,
            group: 'platforms',
            status: done ? 'done' : 'missing',
            weight: 3,
            severity: 'high',
            labelAr: `سعر/عمولة ${names[code]![0]} التعاقدي`,
            labelEn: `${names[code]![1]} contractual rate/commission`,
            // Status only — amounts never enter the readiness report.
            valueMasked: done ? 'set' : 'REQUIRED',
            moduleIndex: 8,
          });
        },
      ),
    },
    {
      id: 'legal',
      labelAr: 'النصوص القانونية',
      labelEn: 'Legal text',
      items: [
        item({
          id: 'legal_privacy',
          group: 'legal',
          status: g.legalPrivacyStatus === 'final' ? 'done' : 'missing',
          weight: 5,
          severity: 'high',
          labelAr: 'سياسة الخصوصية — نص نهائي معتمد',
          labelEn: 'Privacy policy — final approved text',
          valueMasked: g.legalPrivacyStatus,
          moduleIndex: null,
        }),
        item({
          id: 'legal_terms',
          group: 'legal',
          status: g.legalTermsStatus === 'final' ? 'done' : 'missing',
          weight: 5,
          severity: 'high',
          labelAr: 'الشروط والأحكام — نص نهائي معتمد',
          labelEn: 'Terms of service — final approved text',
          valueMasked: g.legalTermsStatus,
          moduleIndex: null,
        }),
      ],
    },
    {
      id: 'arabic',
      labelAr: 'مراجعة العربية',
      labelEn: 'Arabic review',
      items: [
        item({
          id: 'arabic_signoff',
          group: 'arabic',
          status: g.arabicReviewStatus === 'signed_off' ? 'done' : 'missing',
          weight: 5,
          severity: 'medium',
          labelAr: 'اعتماد مراجعة عربية من ناطق أصلي',
          labelEn: 'Native Arabic review sign-off',
          valueMasked: g.arabicReviewStatus,
          moduleIndex: null,
        }),
      ],
    },
    {
      id: 'data',
      labelAr: 'جاهزية البيانات',
      labelEn: 'Data readiness',
      items: [
        item({
          id: 'data_drivers',
          group: 'data',
          status:
            g.realDriversConfirmed && data.driverCount > 0 ? 'done' : 'missing',
          weight: 6,
          severity: 'critical',
          labelAr: `سائقون حقيقيون بدل التجريبيين (${data.driverCount}/${data.demoDriverCount} تجريبي)`,
          labelEn: `Real drivers instead of demo (${data.driverCount} current / ${data.demoDriverCount} demo seed)`,
          valueMasked: `${data.driverCount}`,
          moduleIndex: 1,
        }),
        item({
          id: 'data_vehicles',
          group: 'data',
          status:
            g.realVehiclesConfirmed && data.vehicleCount > 0
              ? 'done'
              : 'missing',
          weight: 4,
          severity: 'high',
          labelAr: `مركبات حقيقية بدل التجريبية (${data.vehicleCount}/${data.demoVehicleCount} تجريبي)`,
          labelEn: `Real vehicles instead of demo (${data.vehicleCount} current / ${data.demoVehicleCount} demo seed)`,
          valueMasked: `${data.vehicleCount}`,
          moduleIndex: 2,
        }),
        item({
          id: 'data_documents',
          group: 'data',
          status: docRatio >= 1 ? 'done' : 'missing',
          weight: 6,
          earned: Math.round(6 * docRatio * 10) / 10,
          severity: 'high',
          labelAr: `اكتمال المستندات (${data.documentsComplete}/${data.documentsTotal})`,
          labelEn: `Documents completeness (${data.documentsComplete}/${data.documentsTotal})`,
          valueMasked: `${Math.round(docRatio * 100)}%`,
          moduleIndex: 9,
        }),
      ],
    },
    {
      id: 'deploy',
      labelAr: 'GitHub والنشر',
      labelEn: 'GitHub & deploy',
      items: [
        item({
          id: 'deploy_branch_pushed',
          group: 'deploy',
          status: g.branchPushedStatus === 'pushed' ? 'done' : 'missing',
          weight: 4,
          severity: 'medium',
          labelAr: 'الفرع الحالي مدفوع إلى GitHub',
          labelEn: 'Current branch pushed to GitHub',
          valueMasked: g.branchPushedStatus,
          moduleIndex: null,
        }),
        item({
          id: 'deploy_merge_decision',
          group: 'deploy',
          status: g.mergeDecision !== 'pending' ? 'done' : 'missing',
          weight: 3,
          severity: 'medium',
          labelAr: 'قرار الدمج إلى main',
          labelEn: 'Merge-to-main decision',
          valueMasked: g.mergeDecision,
          moduleIndex: null,
        }),
        item({
          id: 'deploy_hosting',
          group: 'deploy',
          status: g.hostingTarget.trim() ? 'done' : 'missing',
          weight: 5,
          severity: 'high',
          labelAr: 'هدف الاستضافة محدد',
          labelEn: 'Hosting target chosen',
          valueMasked: g.hostingTarget.trim() || 'REQUIRED',
          moduleIndex: null,
        }),
      ],
    },
  ];

  const groups: ReadinessGroup[] = groupsRaw.map((gr) => {
    const weight = gr.items.reduce((sum, i) => sum + i.weight, 0);
    const earned = gr.items.reduce((sum, i) => sum + i.earned, 0);
    return {
      ...gr,
      weight,
      earned: Math.round(earned * 10) / 10,
      percent: weight > 0 ? Math.round((earned / weight) * 100) : 100,
    };
  });
  const totalWeight = groups.reduce((sum, gr) => sum + gr.weight, 0);
  const earned =
    Math.round(groups.reduce((s, gr) => s + gr.earned, 0) * 10) / 10;
  const blockers = groups
    .flatMap((gr) => gr.items)
    .filter((i) => i.status === 'missing')
    .sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
        b.weight - a.weight ||
        a.id.localeCompare(b.id),
    );

  return {
    percent: totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : 0,
    earned,
    totalWeight,
    groups,
    blockers,
    unlocksAr: UNLOCKS_AR,
    unlocksEn: UNLOCKS_EN,
  };
}

/* ── Masked CSV export (no secrets, no full CR/VAT/phone/email) ───────── */

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function readinessCsv(
  report: ReadinessReport,
  lang: 'ar' | 'en',
): string {
  const header =
    lang === 'ar'
      ? [
          'المجموعة',
          'البند',
          'الحالة',
          'الوزن',
          'المحقق',
          'الأولوية',
          'القيمة (مقنّعة)',
        ]
      : [
          'Group',
          'Item',
          'Status',
          'Weight',
          'Earned',
          'Severity',
          'Value (masked)',
        ];
  const lines = [header.map(csvCell).join(',')];
  for (const gr of report.groups) {
    for (const i of gr.items) {
      lines.push(
        [
          lang === 'ar' ? gr.labelAr : gr.labelEn,
          lang === 'ar' ? i.labelAr : i.labelEn,
          i.status,
          i.weight,
          i.earned,
          i.severity,
          i.valueMasked,
        ]
          .map(csvCell)
          .join(','),
      );
    }
  }
  lines.push(
    [
      lang === 'ar' ? 'الإجمالي' : 'TOTAL',
      `${report.percent}%`,
      '',
      report.totalWeight,
      report.earned,
      '',
      '',
    ]
      .map(csvCell)
      .join(','),
  );
  return lines.join('\n');
}

/* ── Contact-page channel (shared local state) ────────────────────────── */

export interface ContactChannel {
  configured: boolean;
  /** Public contact email when configured, else null. */
  email: string | null;
}

/** Serialize ONLY the public contact email — nothing else crosses over. */
export function serializeContactChannel(email: string): string | null {
  const t = email.trim();
  if (!isValidEmail(t)) return null;
  return JSON.stringify({ email: t });
}

export function parseContactChannel(raw: string | null): ContactChannel {
  if (!raw) return { configured: false, email: null };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const email = typeof parsed.email === 'string' ? parsed.email.trim() : '';
    return isValidEmail(email)
      ? { configured: true, email }
      : { configured: false, email: null };
  } catch {
    return { configured: false, email: null };
  }
}

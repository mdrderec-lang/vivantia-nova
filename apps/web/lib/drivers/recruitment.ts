/**
 * VIVANTIA NOVA Drivers Portal — Phase 13: driver recruitment pipeline.
 *
 * Pure TypeScript, no I/O. Demo candidates are fictional and labelled
 * DEMO. Nothing here invents vacancies, salaries, or benefits — the
 * pipeline only tracks people who expressed interest.
 *
 * RBAC (enforced here and in the UI; production must also enforce
 * server-side via Supabase RLS):
 * - GM / Admin: full pipeline, hire, convert to driver, delete.
 * - Supervisor: operational view, phone/IBAN masked, may move candidates
 *   through screening → checks and on-hold/resume; cannot offer, hire,
 *   reject, convert, or delete.
 * - Accountant: restricted — no recruitment access (no finance role in
 *   hiring; salary data is never part of a candidate record).
 */
import type { DemoDriver, Platform } from './demo-data';
import type { DriverCategory } from './payroll-engine';
import type { Role } from './permissions';

export type CandidateStage =
  | 'new'
  | 'screening'
  | 'interview'
  | 'documents'
  | 'checks'
  | 'offer'
  | 'hired'
  | 'rejected'
  | 'on_hold';

export const CANDIDATE_STAGES: CandidateStage[] = [
  'new',
  'screening',
  'interview',
  'documents',
  'checks',
  'offer',
  'hired',
  'rejected',
  'on_hold',
];

/** Forward hiring path (rejected / on_hold are side states). */
export const PIPELINE_PATH: CandidateStage[] = [
  'new',
  'screening',
  'interview',
  'documents',
  'checks',
  'offer',
  'hired',
];

export type CandidateSource =
  | 'careers_page'
  | 'referral'
  | 'walk_in'
  | 'agency'
  | 'other';

export type ChecklistStatus = 'missing' | 'received' | 'verified';
export type CheckStatus = 'pending' | 'passed' | 'failed';

export interface CandidateDocuments {
  iqama: ChecklistStatus;
  licence: ChecklistStatus;
  passport: ChecklistStatus;
  photo: ChecklistStatus;
  iban: ChecklistStatus;
}

export interface CandidateChecks {
  /** Checklist item only — no medical data is stored. */
  medical: CheckStatus;
  /** Checklist item only — licence validity confirmation. */
  licence: CheckStatus;
}

export interface CandidateNote {
  id: string;
  date: string;
  authorRole: Role;
  text: string;
}

export interface StageEvent {
  stage: CandidateStage;
  date: string;
}

export interface Candidate {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  /** Fictional demo phone; masked by role outside GM/Admin. */
  phone: string;
  nationalityAr?: string;
  nationalityEn?: string;
  licenceType: string;
  licenceExpiry: string | null;
  experienceYears: number;
  platformExperience: Platform[];
  source: CandidateSource;
  desiredCategory?: DriverCategory;
  desiredPlatform?: Platform;
  stage: CandidateStage;
  /** Stage to return to when resuming from on_hold. */
  heldFrom?: CandidateStage;
  appliedDate: string;
  stageEnteredDate: string;
  history: StageEvent[];
  documents: CandidateDocuments;
  checks: CandidateChecks;
  notes: CandidateNote[];
  /** Masked at rest; full iqama is never stored in demo data. */
  iqamaMasked: string;
  /** Demo hash of the normalised iqama, for duplicate detection only. */
  iqamaHash: string;
  /** Masked at rest (e.g. SA•• •••• 1234). */
  ibanMasked: string;
  hiredDriverId?: string;
}

/* ── Duplicate detection (masked-hash demo) ─────────────────────────── */

/** Normalise a Saudi mobile to digits with country code stripped. */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('966')) return `0${digits.slice(3)}`;
  return digits;
}

/**
 * Small deterministic demo hash (FNV-1a). NOT cryptographic — production
 * must hash identifiers server-side with a keyed hash before storage.
 */
export function demoHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `h${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function iqamaHashOf(iqama: string): string {
  return demoHash(iqama.replace(/\D/g, ''));
}

export interface DuplicateMatch {
  candidateId: string;
  code: string;
  byPhone: boolean;
  byIqama: boolean;
}

/** Find other candidates sharing the phone or iqama hash. */
export function findDuplicates(
  candidates: Candidate[],
  probe: { id?: string; phone: string; iqamaHash: string },
): DuplicateMatch[] {
  const phone = normalizePhone(probe.phone);
  return candidates
    .filter((c) => c.id !== probe.id)
    .map((c) => ({
      candidateId: c.id,
      code: c.code,
      byPhone: phone.length > 0 && normalizePhone(c.phone) === phone,
      byIqama: probe.iqamaHash.length > 0 && c.iqamaHash === probe.iqamaHash,
    }))
    .filter((m) => m.byPhone || m.byIqama);
}

/* ── RBAC ───────────────────────────────────────────────────────────── */

export function canViewRecruitment(role: Role): boolean {
  return role !== 'accountant';
}

export function canManageRecruitment(role: Role): boolean {
  return role === 'general_manager' || role === 'admin';
}

/** Stages a Supervisor may move a candidate into (operational only). */
const SUPERVISOR_TARGET_STAGES: CandidateStage[] = [
  'screening',
  'interview',
  'documents',
  'checks',
  'on_hold',
];

export function canMoveToStage(role: Role, to: CandidateStage): boolean {
  if (canManageRecruitment(role)) return true;
  if (role === 'supervisor') return SUPERVISOR_TARGET_STAGES.includes(to);
  return false;
}

export function canDeleteCandidate(role: Role): boolean {
  return canManageRecruitment(role);
}

export function canConvertCandidate(role: Role): boolean {
  return canManageRecruitment(role);
}

/** Full phone only for GM/Admin; Supervisor sees first 4 + last 2. */
export function maskCandidatePhone(phone: string, role: Role): string {
  if (canManageRecruitment(role)) return phone;
  const digits = normalizePhone(phone);
  if (digits.length < 7) return '••••••';
  return `${digits.slice(0, 4)} •••• ${digits.slice(-2)}`;
}

/** IBAN is masked at rest; Supervisor does not even see the tail. */
export function maskCandidateIban(ibanMasked: string, role: Role): string {
  if (canManageRecruitment(role)) return ibanMasked;
  return 'SA•• •••• ••••';
}

/**
 * Role-safe copy of a candidate. Accountant gets null (restricted);
 * Supervisor gets masked phone/IBAN. Notes stay visible to Supervisor
 * (operational), but never contain finance data by design.
 */
export function candidateForRole(
  candidate: Candidate,
  role: Role,
): Candidate | null {
  if (!canViewRecruitment(role)) return null;
  return {
    ...candidate,
    phone: maskCandidatePhone(candidate.phone, role),
    ibanMasked: maskCandidateIban(candidate.ibanMasked, role),
  };
}

/* ── Stage transitions ──────────────────────────────────────────────── */

export type TransitionError =
  | 'restricted_role'
  | 'terminal_stage'
  | 'invalid_transition'
  | 'documents_incomplete'
  | 'checks_incomplete';

export interface TransitionResult {
  ok: boolean;
  candidate?: Candidate;
  error?: TransitionError;
}

function documentsReadyForChecks(c: Candidate): boolean {
  return c.documents.iqama !== 'missing' && c.documents.licence !== 'missing';
}

function checksPassed(c: Candidate): boolean {
  return c.checks.medical === 'passed' && c.checks.licence === 'passed';
}

function isAllowedShape(c: Candidate, to: CandidateStage): boolean {
  if (c.stage === to) return false;
  if (c.stage === 'hired') return false;
  if (c.stage === 'rejected') return to === 'new'; // reopen
  if (c.stage === 'on_hold') {
    return to === (c.heldFrom ?? 'screening') || to === 'rejected';
  }
  if (to === 'rejected' || to === 'on_hold') return true;
  const fromIdx = PIPELINE_PATH.indexOf(c.stage);
  const toIdx = PIPELINE_PATH.indexOf(to);
  if (fromIdx < 0 || toIdx < 0) return false;
  // Forward one step, or back one step for corrections.
  return toIdx === fromIdx + 1 || toIdx === fromIdx - 1;
}

/**
 * Move a candidate to a new stage. Pure: returns a new candidate object
 * with history appended; the caller audit-logs the transition.
 */
export function transitionCandidate(
  candidate: Candidate,
  to: CandidateStage,
  role: Role,
  date: string,
): TransitionResult {
  if (!canMoveToStage(role, to)) {
    // Resuming from on_hold to an early stage is operational for
    // Supervisor even though 'new'/'screening' targets differ.
    const supervisorResume =
      role === 'supervisor' &&
      candidate.stage === 'on_hold' &&
      to === (candidate.heldFrom ?? 'screening');
    if (!supervisorResume) return { ok: false, error: 'restricted_role' };
  }
  if (candidate.stage === 'hired') {
    return { ok: false, error: 'terminal_stage' };
  }
  if (!isAllowedShape(candidate, to)) {
    return { ok: false, error: 'invalid_transition' };
  }
  if (to === 'checks' && !documentsReadyForChecks(candidate)) {
    return { ok: false, error: 'documents_incomplete' };
  }
  if ((to === 'offer' || to === 'hired') && !checksPassed(candidate)) {
    return { ok: false, error: 'checks_incomplete' };
  }
  if (to === 'hired' && candidate.stage !== 'offer') {
    return { ok: false, error: 'invalid_transition' };
  }
  const next: Candidate = {
    ...candidate,
    stage: to,
    heldFrom:
      to === 'on_hold'
        ? candidate.stage
        : to === 'rejected' || to === 'hired'
          ? undefined
          : candidate.heldFrom,
    stageEnteredDate: date,
    history: [...candidate.history, { stage: to, date }],
  };
  return { ok: true, candidate: next };
}

/** Next forward stage on the hiring path, if any. */
export function nextStage(stage: CandidateStage): CandidateStage | null {
  const idx = PIPELINE_PATH.indexOf(stage);
  if (idx < 0 || idx >= PIPELINE_PATH.length - 1) return null;
  return PIPELINE_PATH[idx + 1]!;
}

/* ── KPIs ───────────────────────────────────────────────────────────── */

export interface RecruitmentKpis {
  total: number;
  byStage: Record<CandidateStage, number>;
  active: number;
  hired: number;
  rejected: number;
  /** hired ÷ total applied, percent (0 when no candidates). */
  conversionPercent: number;
  /** hired ÷ (hired + rejected), percent (0 when undecided). */
  decisionConversionPercent: number;
  /** Mean days in current stage across active candidates. */
  avgDaysInStage: number;
  /** Mean applied → hired days across hired candidates (null if none). */
  avgDaysToHire: number | null;
  documentsCompletePercent: number;
}

function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

export function recruitmentKpis(
  candidates: Candidate[],
  today: string,
): RecruitmentKpis {
  const byStage = Object.fromEntries(
    CANDIDATE_STAGES.map((s) => [s, 0]),
  ) as Record<CandidateStage, number>;
  for (const c of candidates) byStage[c.stage] += 1;

  const activeList = candidates.filter(
    (c) => c.stage !== 'hired' && c.stage !== 'rejected',
  );
  const hiredList = candidates.filter((c) => c.stage === 'hired');
  const total = candidates.length;

  const docSlots = candidates.flatMap((c) => Object.values(c.documents));
  const docDone = docSlots.filter((s) => s !== 'missing').length;

  return {
    total,
    byStage,
    active: activeList.length,
    hired: hiredList.length,
    rejected: byStage.rejected,
    conversionPercent:
      total === 0 ? 0 : Math.round((hiredList.length / total) * 100),
    decisionConversionPercent:
      hiredList.length + byStage.rejected === 0
        ? 0
        : Math.round(
            (hiredList.length / (hiredList.length + byStage.rejected)) * 100,
          ),
    avgDaysInStage:
      activeList.length === 0
        ? 0
        : Math.round(
            activeList.reduce(
              (sum, c) => sum + daysBetween(c.stageEnteredDate, today),
              0,
            ) / activeList.length,
          ),
    avgDaysToHire:
      hiredList.length === 0
        ? null
        : Math.round(
            hiredList.reduce((sum, c) => {
              const hiredEvent = [...c.history]
                .reverse()
                .find((h) => h.stage === 'hired');
              return (
                sum +
                daysBetween(
                  c.appliedDate,
                  hiredEvent?.date ?? c.stageEnteredDate,
                )
              );
            }, 0) / hiredList.length,
          ),
    documentsCompletePercent:
      docSlots.length === 0 ? 0 : Math.round((docDone / docSlots.length) * 100),
  };
}

/* ── Convert hired candidate → driver record ────────────────────────── */

/** Fields still REQUIRED before the converted driver can go active. */
export function requiredDriverFields(candidate: Candidate): string[] {
  const required: string[] = [];
  if (!candidate.nationalityEn) required.push('nationality');
  if (!candidate.desiredCategory) required.push('category');
  if (!candidate.desiredPlatform) required.push('platform');
  if (candidate.documents.iqama !== 'verified') required.push('iqama_verified');
  if (candidate.documents.licence !== 'verified')
    required.push('licence_verified');
  if (candidate.documents.iban === 'missing') required.push('iban');
  required.push('city', 'supervisor', 'contract', 'vehicle_assignment');
  return required;
}

export interface ConvertResult {
  ok: boolean;
  driver?: DemoDriver;
  candidate?: Candidate;
  error?: 'restricted_role' | 'not_hired' | 'already_converted';
}

/**
 * Create a driver record from a hired candidate. The driver starts
 * 'inactive' with REQUIRED fields flagged in the timeline — conversion
 * never fabricates contract, city, supervisor, or vehicle details.
 */
export function convertToDriver(
  candidate: Candidate,
  role: Role,
  existingDriverCount: number,
  today: string,
): ConvertResult {
  if (!canConvertCandidate(role)) {
    return { ok: false, error: 'restricted_role' };
  }
  if (candidate.stage !== 'hired') return { ok: false, error: 'not_hired' };
  if (candidate.hiredDriverId) {
    return { ok: false, error: 'already_converted' };
  }
  const n = existingDriverCount + 1;
  const code = `VN-DRV-${String(n).padStart(3, '0')}`;
  const driverId = `drv-rec-${candidate.id}`;
  const licenceDays = candidate.licenceExpiry
    ? daysBetween(today, candidate.licenceExpiry) *
      (candidate.licenceExpiry >= today ? 1 : -1)
    : 0;
  const required = requiredDriverFields(candidate);
  const driver: DemoDriver = {
    id: driverId,
    code,
    nameAr: candidate.nameAr,
    nameEn: candidate.nameEn,
    category: candidate.desiredCategory ?? 'sponsored_t1',
    platform: candidate.desiredPlatform ?? 'hungerstation',
    status: 'inactive',
    phone: candidate.phone,
    nationalityAr: candidate.nationalityAr ?? 'REQUIRED',
    nationalityEn: candidate.nationalityEn ?? 'REQUIRED',
    cityAr: 'REQUIRED',
    cityEn: 'REQUIRED',
    joinDate: today,
    supervisorAr: 'REQUIRED',
    supervisorEn: 'REQUIRED',
    iqamaMasked: candidate.iqamaMasked,
    iqamaExpiryInDays: 0,
    licenseExpiryInDays: licenceDays,
    contractExpiryInDays: 0,
    vehiclePlate: null,
    vehicleModel: null,
    ordersThisMonth: 0,
    activeDays: 0,
    attendanceRate: 0,
    openTasks: required.length,
    deductions: [],
    violations: [],
    documents: [
      {
        id: 'iqama',
        nameAr: 'الإقامة',
        nameEn: 'Iqama',
        status:
          candidate.documents.iqama === 'verified' ? 'expiring' : 'missing',
        expiryInDays: candidate.documents.iqama === 'verified' ? 0 : null,
      },
      {
        id: 'license',
        nameAr: 'رخصة القيادة',
        nameEn: 'Driving licence',
        status:
          candidate.documents.licence === 'missing'
            ? 'missing'
            : licenceDays <= 30
              ? 'expiring'
              : 'valid',
        expiryInDays:
          candidate.documents.licence === 'missing' ? null : licenceDays,
      },
      {
        id: 'contract',
        nameAr: 'عقد العمل',
        nameEn: 'Employment contract',
        status: 'missing',
        expiryInDays: null,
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
        id: `converted-${candidate.id}`,
        date: today,
        titleAr: 'تم التحويل من التوظيف (تجريبي)',
        titleEn: 'Converted from recruitment (demo)',
        detailAr: `مرشح ${candidate.code} — حقول مطلوبة قبل التفعيل: ${required.join('، ')}`,
        detailEn: `Candidate ${candidate.code} — REQUIRED before activation: ${required.join(', ')}`,
      },
    ],
    payrollHistory: [],
  };
  return {
    ok: true,
    driver,
    candidate: { ...candidate, hiredDriverId: driverId },
  };
}

/* ── CSV import / export (RBAC-safe, masked) ────────────────────────── */

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Masked candidate export. Accountant export is restricted (header
 * only, no candidate rows). Phone/IBAN follow role masking; iqama is
 * only ever the masked form.
 */
export function candidatesCsv(candidates: Candidate[], role: Role): string {
  const rows: (string | number)[][] = [
    ['VIVANTIA NOVA — Recruitment pipeline (DEMO DATA)'],
    ['exported_as_role', role],
    [],
  ];
  if (!canViewRecruitment(role)) {
    rows.push(['restricted', 'recruitment is not available for this role']);
    return rows.map((r) => r.map(csvCell).join(',')).join('\n');
  }
  rows.push([
    'code',
    'name_en',
    'name_ar',
    'stage',
    'source',
    'phone',
    'nationality_en',
    'licence_type',
    'licence_expiry',
    'experience_years',
    'platform_experience',
    'desired_category',
    'desired_platform',
    'applied_date',
    'stage_entered_date',
    'iqama_masked',
    'iban_masked',
    'documents_received',
    'hired_driver_id',
  ]);
  for (const c of candidates) {
    const safe = candidateForRole(c, role)!;
    rows.push([
      safe.code,
      safe.nameEn,
      safe.nameAr,
      safe.stage,
      safe.source,
      safe.phone,
      safe.nationalityEn ?? 'REQUIRED',
      safe.licenceType,
      safe.licenceExpiry ?? 'REQUIRED',
      safe.experienceYears,
      safe.platformExperience.join(' '),
      safe.desiredCategory ?? 'REQUIRED',
      safe.desiredPlatform ?? 'REQUIRED',
      safe.appliedDate,
      safe.stageEnteredDate,
      safe.iqamaMasked,
      safe.ibanMasked,
      Object.values(safe.documents).filter((s) => s !== 'missing').length,
      safe.hiredDriverId ?? '',
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

export interface CandidateImportResult {
  candidates: Candidate[];
  errors: string[];
  duplicatesSkipped: number;
}

const IMPORT_PLATFORMS: Platform[] = [
  'hungerstation',
  'jahez',
  'keeta',
  'ninja',
];
const IMPORT_SOURCES: CandidateSource[] = [
  'careers_page',
  'referral',
  'walk_in',
  'agency',
  'other',
];

/**
 * Import candidates from CSV text with header:
 * name_en,name_ar,phone,nationality_en,licence_type,licence_expiry,
 * experience_years,platform_experience,source
 * Full iqama/IBAN columns are rejected outright (masked-only policy,
 * same as Phase 7 import). Duplicates by phone are skipped and counted.
 */
export function parseCandidatesCsv(
  text: string,
  existing: Candidate[],
  today: string,
): CandidateImportResult {
  const errors: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('VIVANTIA NOVA'));
  if (lines.length === 0)
    return { candidates: [], errors: ['empty'], duplicatesSkipped: 0 };
  const header = lines[0]!.split(',').map((h) => h.trim().toLowerCase());
  if (header.includes('iqama') || header.includes('iban')) {
    return {
      candidates: [],
      errors: ['full iqama/iban columns are not accepted (masked only)'],
      duplicatesSkipped: 0,
    };
  }
  const col = (name: string) => header.indexOf(name);
  if (col('name_en') < 0 || col('phone') < 0) {
    return {
      candidates: [],
      errors: ['header must include name_en and phone'],
      duplicatesSkipped: 0,
    };
  }
  const imported: Candidate[] = [];
  let duplicatesSkipped = 0;
  const pool = [...existing];
  lines.slice(1).forEach((line, i) => {
    const cells = line.split(',').map((c) => c.trim());
    const get = (name: string) => {
      const idx = col(name);
      return idx >= 0 ? (cells[idx] ?? '') : '';
    };
    const nameEn = get('name_en');
    const phone = get('phone');
    if (!nameEn || normalizePhone(phone).length < 9) {
      errors.push(`row ${i + 2}: name_en and a valid phone are required`);
      return;
    }
    if (findDuplicates(pool, { phone, iqamaHash: '' }).length > 0) {
      duplicatesSkipped += 1;
      return;
    }
    const platforms = get('platform_experience')
      .split(/\s+/)
      .filter((p): p is Platform => IMPORT_PLATFORMS.includes(p as Platform));
    const sourceRaw = get('source') as CandidateSource;
    const candidate: Candidate = {
      id: `cand-imp-${today}-${i + 1}`,
      code: `VN-CAND-${String(pool.length + 1).padStart(3, '0')}`,
      nameAr: get('name_ar') || `${nameEn} (تجريبي)`,
      nameEn: `${nameEn} (Demo)`,
      phone,
      nationalityEn: get('nationality_en') || undefined,
      nationalityAr: get('nationality_en') || undefined,
      licenceType: get('licence_type') || 'REQUIRED',
      licenceExpiry: get('licence_expiry') || null,
      experienceYears: Math.max(0, Number(get('experience_years')) || 0),
      platformExperience: platforms,
      source: IMPORT_SOURCES.includes(sourceRaw) ? sourceRaw : 'other',
      stage: 'new',
      appliedDate: today,
      stageEnteredDate: today,
      history: [{ stage: 'new', date: today }],
      documents: {
        iqama: 'missing',
        licence: 'missing',
        passport: 'missing',
        photo: 'missing',
        iban: 'missing',
      },
      checks: { medical: 'pending', licence: 'pending' },
      notes: [],
      iqamaMasked: 'REQUIRED',
      iqamaHash: '',
      ibanMasked: 'REQUIRED',
    };
    imported.push(candidate);
    pool.push(candidate);
  });
  return { candidates: imported, errors, duplicatesSkipped };
}

/* ── Demo seed (fictional, labelled DEMO) ───────────────────────────── */

function seedCandidate(
  partial: Partial<Candidate> &
    Pick<Candidate, 'id' | 'code' | 'nameAr' | 'nameEn' | 'phone' | 'stage'>,
): Candidate {
  const applied = partial.appliedDate ?? '2026-12-20';
  return {
    licenceType: 'Private',
    licenceExpiry: '2027-08-15',
    experienceYears: 2,
    platformExperience: [],
    source: 'careers_page',
    appliedDate: applied,
    stageEnteredDate: partial.stageEnteredDate ?? applied,
    history: partial.history ?? [{ stage: 'new', date: applied }],
    documents: {
      iqama: 'missing',
      licence: 'missing',
      passport: 'missing',
      photo: 'missing',
      iban: 'missing',
    },
    checks: { medical: 'pending', licence: 'pending' },
    notes: [],
    iqamaMasked: '2••••••000',
    iqamaHash: demoHash(partial.id),
    ibanMasked: 'SA•• •••• 0000',
    ...partial,
  };
}

const ALL_VERIFIED: CandidateDocuments = {
  iqama: 'verified',
  licence: 'verified',
  passport: 'verified',
  photo: 'received',
  iban: 'received',
};

export const DEMO_CANDIDATES: Candidate[] = [
  seedCandidate({
    id: 'cand-001',
    code: 'VN-CAND-001',
    nameAr: 'مرشح تجريبي ١',
    nameEn: 'Demo Candidate 1',
    phone: '0500000001',
    stage: 'new',
    appliedDate: '2026-12-30',
    stageEnteredDate: '2026-12-30',
    nationalityAr: 'تجريبي',
    nationalityEn: 'Demo',
    experienceYears: 3,
    platformExperience: ['hungerstation'],
    desiredCategory: 'sponsored_t1',
    desiredPlatform: 'hungerstation',
  }),
  seedCandidate({
    id: 'cand-002',
    code: 'VN-CAND-002',
    nameAr: 'مرشح تجريبي ٢',
    nameEn: 'Demo Candidate 2',
    phone: '0500000002',
    stage: 'screening',
    appliedDate: '2026-12-26',
    stageEnteredDate: '2026-12-28',
    source: 'referral',
    experienceYears: 1,
    platformExperience: ['jahez'],
    history: [
      { stage: 'new', date: '2026-12-26' },
      { stage: 'screening', date: '2026-12-28' },
    ],
  }),
  seedCandidate({
    id: 'cand-003',
    code: 'VN-CAND-003',
    nameAr: 'مرشح تجريبي ٣',
    nameEn: 'Demo Candidate 3',
    phone: '0500000003',
    stage: 'interview',
    appliedDate: '2026-12-22',
    stageEnteredDate: '2026-12-27',
    experienceYears: 5,
    platformExperience: ['hungerstation', 'ninja'],
    desiredCategory: 'sponsored_t2',
    desiredPlatform: 'ninja',
    history: [
      { stage: 'new', date: '2026-12-22' },
      { stage: 'screening', date: '2026-12-24' },
      { stage: 'interview', date: '2026-12-27' },
    ],
    notes: [
      {
        id: 'note-003-1',
        date: '2026-12-27',
        authorRole: 'admin',
        text: 'Demo interview note: platform experience confirmed verbally; documents requested.',
      },
    ],
  }),
  seedCandidate({
    id: 'cand-004',
    code: 'VN-CAND-004',
    nameAr: 'مرشح تجريبي ٤',
    nameEn: 'Demo Candidate 4',
    phone: '0500000004',
    stage: 'documents',
    appliedDate: '2026-12-18',
    stageEnteredDate: '2026-12-26',
    source: 'walk_in',
    experienceYears: 2,
    documents: {
      iqama: 'received',
      licence: 'received',
      passport: 'missing',
      photo: 'received',
      iban: 'missing',
    },
    history: [
      { stage: 'new', date: '2026-12-18' },
      { stage: 'screening', date: '2026-12-20' },
      { stage: 'interview', date: '2026-12-23' },
      { stage: 'documents', date: '2026-12-26' },
    ],
  }),
  seedCandidate({
    id: 'cand-005',
    code: 'VN-CAND-005',
    nameAr: 'مرشح تجريبي ٥',
    nameEn: 'Demo Candidate 5',
    phone: '0500000005',
    stage: 'checks',
    appliedDate: '2026-12-14',
    stageEnteredDate: '2026-12-24',
    experienceYears: 4,
    platformExperience: ['keeta'],
    documents: {
      iqama: 'verified',
      licence: 'verified',
      passport: 'received',
      photo: 'received',
      iban: 'missing',
    },
    checks: { medical: 'passed', licence: 'pending' },
    history: [
      { stage: 'new', date: '2026-12-14' },
      { stage: 'screening', date: '2026-12-16' },
      { stage: 'interview', date: '2026-12-19' },
      { stage: 'documents', date: '2026-12-21' },
      { stage: 'checks', date: '2026-12-24' },
    ],
  }),
  seedCandidate({
    id: 'cand-006',
    code: 'VN-CAND-006',
    nameAr: 'مرشح تجريبي ٦',
    nameEn: 'Demo Candidate 6',
    phone: '0500000006',
    stage: 'offer',
    appliedDate: '2026-12-10',
    stageEnteredDate: '2026-12-28',
    nationalityAr: 'تجريبي',
    nationalityEn: 'Demo',
    experienceYears: 6,
    platformExperience: ['hungerstation', 'jahez'],
    desiredCategory: 'sponsored_t1',
    desiredPlatform: 'jahez',
    documents: ALL_VERIFIED,
    checks: { medical: 'passed', licence: 'passed' },
    history: [
      { stage: 'new', date: '2026-12-10' },
      { stage: 'screening', date: '2026-12-12' },
      { stage: 'interview', date: '2026-12-15' },
      { stage: 'documents', date: '2026-12-18' },
      { stage: 'checks', date: '2026-12-22' },
      { stage: 'offer', date: '2026-12-28' },
    ],
    notes: [
      {
        id: 'note-006-1',
        date: '2026-12-28',
        authorRole: 'general_manager',
        text: 'Demo note: offer stage reached; terms are confirmed outside this demo (no salary/benefit data stored here).',
      },
    ],
  }),
  seedCandidate({
    id: 'cand-007',
    code: 'VN-CAND-007',
    nameAr: 'مرشح تجريبي ٧',
    nameEn: 'Demo Candidate 7',
    phone: '0500000007',
    stage: 'hired',
    appliedDate: '2026-12-02',
    stageEnteredDate: '2026-12-20',
    nationalityAr: 'تجريبي',
    nationalityEn: 'Demo',
    experienceYears: 3,
    platformExperience: ['ninja'],
    desiredCategory: 'freelancer',
    desiredPlatform: 'ninja',
    documents: ALL_VERIFIED,
    checks: { medical: 'passed', licence: 'passed' },
    history: [
      { stage: 'new', date: '2026-12-02' },
      { stage: 'screening', date: '2026-12-04' },
      { stage: 'interview', date: '2026-12-07' },
      { stage: 'documents', date: '2026-12-10' },
      { stage: 'checks', date: '2026-12-14' },
      { stage: 'offer', date: '2026-12-17' },
      { stage: 'hired', date: '2026-12-20' },
    ],
  }),
  seedCandidate({
    id: 'cand-008',
    code: 'VN-CAND-008',
    nameAr: 'مرشح تجريبي ٨',
    nameEn: 'Demo Candidate 8',
    phone: '0500000008',
    stage: 'on_hold',
    heldFrom: 'interview',
    appliedDate: '2026-12-16',
    stageEnteredDate: '2026-12-25',
    source: 'agency',
    experienceYears: 2,
    history: [
      { stage: 'new', date: '2026-12-16' },
      { stage: 'screening', date: '2026-12-18' },
      { stage: 'interview', date: '2026-12-21' },
      { stage: 'on_hold', date: '2026-12-25' },
    ],
  }),
  seedCandidate({
    id: 'cand-009',
    code: 'VN-CAND-009',
    nameAr: 'مرشح تجريبي ٩',
    nameEn: 'Demo Candidate 9',
    phone: '0500000009',
    stage: 'rejected',
    appliedDate: '2026-12-08',
    stageEnteredDate: '2026-12-15',
    experienceYears: 0,
    history: [
      { stage: 'new', date: '2026-12-08' },
      { stage: 'screening', date: '2026-12-11' },
      { stage: 'rejected', date: '2026-12-15' },
    ],
  }),
  seedCandidate({
    id: 'cand-010',
    code: 'VN-CAND-010',
    nameAr: 'مرشح تجريبي ١٠',
    nameEn: 'Demo Candidate 10',
    phone: '0500000010',
    stage: 'new',
    appliedDate: '2026-12-31',
    stageEnteredDate: '2026-12-31',
    source: 'referral',
    experienceYears: 4,
    platformExperience: ['jahez', 'keeta'],
  }),
];

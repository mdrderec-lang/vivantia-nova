/**
 * VIVANTIA NOVA Drivers Portal — scoring engines (master prompt v3.0,
 * Part 15). Pure TypeScript, no imports, no I/O.
 *
 * Profile Completeness: weighted sections Identity 20 / Legal docs 25 /
 * Contact 10 / Employment 20 / Compensation 10 / Operations 10 /
 * Emergency contact 5 (= 100). Each section contributes proportionally to
 * the fraction of its checks that pass; missing checks are reported so the
 * UI can show "missing items + CTA to complete".
 *
 * Driver Risk: Part 15 factors with High/Medium/Low impact. Points are the
 * Phase 2 quantification of those impacts (High 35, Medium 15, Low 5) so
 * the output band (low/medium/high/critical) is explainable factor by
 * factor. Bands: <15 low, 15–34 medium, 35–59 high, ≥60 critical — i.e.
 * one High factor alone is "high", two High factors (or High + 2×Medium)
 * is "critical".
 */

export type CompletenessSection =
  | 'identity'
  | 'legal_docs'
  | 'contact'
  | 'employment'
  | 'compensation'
  | 'operations'
  | 'emergency_contact';

export const COMPLETENESS_WEIGHTS: Record<CompletenessSection, number> = {
  identity: 20,
  legal_docs: 25,
  contact: 10,
  employment: 20,
  compensation: 10,
  operations: 10,
  emergency_contact: 5,
};

/** Per-section check results, e.g. { identity: [true, true, false] }. */
export type CompletenessInput = Partial<Record<CompletenessSection, boolean[]>>;

export interface CompletenessResult {
  /** 0–100, rounded. */
  score: number;
  sections: {
    section: CompletenessSection;
    weight: number;
    /** 0–1 fraction of checks passed (1 when no checks supplied). */
    fraction: number;
    earned: number;
  }[];
  /** Sections below 100%, worst first — the "missing items" list. */
  missing: CompletenessSection[];
}

export function completenessScore(
  input: CompletenessInput,
): CompletenessResult {
  const sections = (
    Object.keys(COMPLETENESS_WEIGHTS) as CompletenessSection[]
  ).map((section) => {
    const checks = input[section];
    const fraction =
      !checks || checks.length === 0
        ? 1
        : checks.filter(Boolean).length / checks.length;
    const weight = COMPLETENESS_WEIGHTS[section];
    return { section, weight, fraction, earned: weight * fraction };
  });
  const score = Math.round(sections.reduce((s, x) => s + x.earned, 0));
  const missing = sections
    .filter((s) => s.fraction < 1)
    .sort((a, b) => a.fraction - b.fraction)
    .map((s) => s.section);
  return { score, sections, missing };
}

/* ── Risk score ─────────────────────────────────────────────────────── */

export type RiskFactorKey =
  | 'expired_document'
  | 'document_expiring_30d'
  | 'missing_mandatory_document'
  | 'violations_3plus_month'
  | 'attendance_anomaly'
  | 'payroll_discrepancy'
  | 'no_vehicle'
  | 'no_platform'
  | 'incomplete_profile'
  | 'suspended'
  | 'repeated_maintenance';

export type Impact = 'high' | 'medium' | 'low';

export const RISK_FACTOR_IMPACT: Record<RiskFactorKey, Impact> = {
  expired_document: 'high',
  document_expiring_30d: 'medium',
  missing_mandatory_document: 'high',
  violations_3plus_month: 'medium',
  attendance_anomaly: 'medium',
  payroll_discrepancy: 'high',
  no_vehicle: 'low',
  no_platform: 'low',
  incomplete_profile: 'medium',
  suspended: 'high',
  repeated_maintenance: 'medium',
};

const IMPACT_POINTS: Record<Impact, number> = { high: 35, medium: 15, low: 5 };

export interface RiskInput {
  hasExpiredDocument: boolean;
  /** Any document expiring within 30 days (and not already expired). */
  hasDocumentExpiring30d: boolean;
  hasMissingMandatoryDocument: boolean;
  violationsThisMonth: number;
  attendanceAnomaly: boolean;
  payrollDiscrepancy: boolean;
  hasVehicle: boolean;
  hasPlatform: boolean;
  /** 0–100 from completenessScore. */
  completeness: number;
  suspended: boolean;
  maintenanceIncidents: number;
}

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface RiskResult {
  points: number;
  level: RiskLevel;
  factors: { key: RiskFactorKey; impact: Impact; points: number }[];
}

export function riskScore(input: RiskInput): RiskResult {
  const active: RiskFactorKey[] = [];
  if (input.hasExpiredDocument) active.push('expired_document');
  if (input.hasDocumentExpiring30d) active.push('document_expiring_30d');
  if (input.hasMissingMandatoryDocument)
    active.push('missing_mandatory_document');
  if (input.violationsThisMonth >= 3) active.push('violations_3plus_month');
  if (input.attendanceAnomaly) active.push('attendance_anomaly');
  if (input.payrollDiscrepancy) active.push('payroll_discrepancy');
  if (!input.hasVehicle) active.push('no_vehicle');
  if (!input.hasPlatform) active.push('no_platform');
  if (input.completeness <= 60) active.push('incomplete_profile');
  if (input.suspended) active.push('suspended');
  if (input.maintenanceIncidents >= 2) active.push('repeated_maintenance');

  const factors = active
    .map((key) => {
      const impact = RISK_FACTOR_IMPACT[key];
      return { key, impact, points: IMPACT_POINTS[impact] };
    })
    .sort((a, b) => b.points - a.points);
  const points = factors.reduce((s, f) => s + f.points, 0);
  const level: RiskLevel =
    points >= 60
      ? 'critical'
      : points >= 35
        ? 'high'
        : points >= 15
          ? 'medium'
          : 'low';
  return { points, level, factors };
}

/** Overall health index 0–100 for the Analytics tab header. */
export function healthIndex(completeness: number, riskPoints: number): number {
  return Math.max(0, Math.min(100, Math.round(completeness - riskPoints / 2)));
}

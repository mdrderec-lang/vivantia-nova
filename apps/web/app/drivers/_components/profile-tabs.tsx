'use client';

/**
 * Driver profile tabs — all 15 from master prompt Part 12, in order.
 * RBAC (Part 10) is applied per tab: salary/IBAN/iqama masking, restricted
 * panels instead of silently vanishing tabs, permission-gated actions.
 * Demo data only; notes/tasks/deduction decisions are local state.
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  BadgeCheck,
  CalendarCheck,
  Car,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  Pin,
  Plus,
  Printer,
  ShieldAlert,
  Upload,
  Wallet,
  X,
} from 'lucide-react';

import {
  driverExtras,
  expiryDate,
  type DemoDriver,
  type DemoNote,
  type DemoTask,
  type DriverExtras,
} from '~/lib/drivers/demo-data';
import { demoId, todayIso, type AuditEntry } from '~/lib/drivers/demo-session';
import type { FinanceState } from '~/lib/drivers/finance';
import type { PayrollResult } from '~/lib/drivers/payroll-engine';
import {
  canApproveRun,
  canViewPayslip,
  type PayrollRun,
  type PayrollRunLine,
} from '~/lib/drivers/payroll-runs';
import { can, maskIban, maskIqama, type Role } from '~/lib/drivers/permissions';
import {
  completenessScore,
  healthIndex,
  riskScore,
} from '~/lib/drivers/scoring';

import { fmt, L, P2, P4, P5, type Lang } from './labels';
import { PayslipOverlay } from './payroll';
import { CategoryBadge, ExpiryBadge } from './portal';

export type ProfileTab = keyof (typeof L)['ar']['tabs'];

export const PROFILE_TABS: ProfileTab[] = [
  'overview',
  'identity',
  'employment',
  'compliance',
  'operations',
  'vehicle',
  'attendance',
  'payroll',
  'violations',
  'expenses',
  'maintenance',
  'timeline',
  'notes',
  'templates',
  'analytics',
];

export type PrintTarget = 'card' | 'template';

export interface TabProps {
  driver: DemoDriver;
  lang: Lang;
  role: Role;
  orders: number;
  setOrders: (n: number) => void;
  payroll: PayrollResult;
  basePayroll: PayrollResult;
  alerts: string[];
  auditLog: AuditEntry[];
  printTarget: PrintTarget;
  onPrint: (target: PrintTarget) => void;
  onUpdateDriver: (driver: DemoDriver) => void;
  onAudit: (
    action: string,
    module: string,
    detailAr: string,
    detailEn: string,
  ) => void;
  payrollRuns: PayrollRun[];
  /** Phase 5 live expenses/maintenance linked to this driver (optional). */
  finance?: FinanceState;
}

export function buildScores(driver: DemoDriver, extras: DriverExtras) {
  const completeness = completenessScore({
    identity: [
      Boolean(driver.nameAr),
      Boolean(driver.nameEn),
      Boolean(driver.nationalityEn),
      Boolean(driver.code),
    ],
    legal_docs:
      driver.documents.length > 0
        ? driver.documents.map((d) => d.status !== 'missing')
        : [false, false, false, false],
    contact: [
      Boolean(driver.phone),
      Boolean(extras.email),
      Boolean(extras.secondaryPhone),
    ],
    employment: [
      driver.supervisorEn !== '—',
      driver.contractExpiryInDays > 0,
      Boolean(driver.joinDate),
    ],
    compensation: [
      Boolean(driver.category),
      driver.category !== 'freelancer' || Boolean(driver.freelancerRule),
      Boolean(extras.ibanDemo),
    ],
    operations: [Boolean(driver.platform), Boolean(driver.vehiclePlate)],
    emergency_contact: [Boolean(extras.emergency)],
  });
  const risk = riskScore({
    hasExpiredDocument: driver.documents.some((d) => d.status === 'expired'),
    hasDocumentExpiring30d: driver.documents.some(
      (d) => d.status === 'expiring',
    ),
    hasMissingMandatoryDocument: driver.documents.some(
      (d) => d.status === 'missing',
    ),
    violationsThisMonth: driver.violations.length,
    attendanceAnomaly: driver.attendanceRate < 85 && driver.status === 'active',
    payrollDiscrepancy:
      driver.status === 'suspended' &&
      driver.ordersThisMonth === 0 &&
      driver.deductions.some((d) => d.status === 'approved'),
    hasVehicle: Boolean(driver.vehiclePlate),
    hasPlatform: Boolean(driver.platform),
    completeness: completeness.score,
    suspended: driver.status === 'suspended',
    maintenanceIncidents: extras.maintenance.length,
  });
  return {
    completeness,
    risk,
    health: healthIndex(completeness.score, risk.points),
  };
}

/* ── 21 printable templates (Part 12 Tab 14 / core module 12) ───────── */
type TemplateGroup = 'vehicle' | 'gear' | 'hr' | 'operations';
interface TemplateDef {
  id: string;
  group: TemplateGroup;
  ar: string;
  en: string;
}
const TEMPLATES: TemplateDef[] = [
  {
    id: 'car_handover',
    group: 'vehicle',
    ar: 'محضر تسليم سيارة',
    en: 'Car handover',
  },
  {
    id: 'car_return',
    group: 'vehicle',
    ar: 'محضر استلام سيارة',
    en: 'Car return',
  },
  {
    id: 'vehicle_inspection',
    group: 'vehicle',
    ar: 'فحص مركبة',
    en: 'Vehicle inspection',
  },
  {
    id: 'accident_report',
    group: 'vehicle',
    ar: 'تقرير حادث',
    en: 'Accident report',
  },
  {
    id: 'damage_report',
    group: 'vehicle',
    ar: 'تقرير أضرار',
    en: 'Damage report',
  },
  {
    id: 'gear_handover',
    group: 'gear',
    ar: 'تسليم معدات',
    en: 'Gear handover',
  },
  { id: 'gear_return', group: 'gear', ar: 'استلام معدات', en: 'Gear return' },
  {
    id: 'equipment_loss',
    group: 'gear',
    ar: 'فقدان معدات',
    en: 'Equipment loss',
  },
  {
    id: 'employment_contract',
    group: 'hr',
    ar: 'عقد عمل',
    en: 'Employment contract',
  },
  { id: 'warning_letter', group: 'hr', ar: 'خطاب إنذار', en: 'Warning letter' },
  {
    id: 'termination_letter',
    group: 'hr',
    ar: 'خطاب إنهاء',
    en: 'Termination letter',
  },
  {
    id: 'salary_certificate',
    group: 'hr',
    ar: 'شهادة راتب',
    en: 'Salary certificate',
  },
  {
    id: 'experience_cert',
    group: 'hr',
    ar: 'شهادة خبرة',
    en: 'Experience certificate',
  },
  { id: 'pay_slip', group: 'hr', ar: 'قسيمة راتب', en: 'Pay slip' },
  { id: 'leave_request', group: 'hr', ar: 'طلب إجازة', en: 'Leave request' },
  {
    id: 'advance_approval',
    group: 'hr',
    ar: 'اعتماد سلفة',
    en: 'Advance approval',
  },
  {
    id: 'maintenance_request',
    group: 'operations',
    ar: 'طلب صيانة',
    en: 'Maintenance request',
  },
  {
    id: 'shift_handover',
    group: 'operations',
    ar: 'تسليم وردية',
    en: 'Shift handover',
  },
  {
    id: 'violation_notice',
    group: 'operations',
    ar: 'إشعار مخالفة',
    en: 'Violation notice',
  },
  {
    id: 'receipt_voucher',
    group: 'operations',
    ar: 'سند قبض',
    en: 'Receipt voucher',
  },
  {
    id: 'payment_voucher',
    group: 'operations',
    ar: 'سند صرف',
    en: 'Payment voucher',
  },
];

const card = 'rounded-2xl bg-[#EEF5F1] p-4';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnEmerald =
  'flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2 text-sm font-bold text-[#F8F6EE] hover:bg-[#0E5B43] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const inputCls =
  'w-full rounded-xl border border-[#E1E8E4] px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50';

function Restricted({ lang }: { lang: Lang }) {
  const p = P2[lang];
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-4 text-sm text-[#5c430f]">
      <Lock className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>
        <strong>{p.restricted}.</strong> {p.restrictedNote}
      </p>
    </div>
  );
}

function Empty({ lang }: { lang: Lang }) {
  return <p className="py-4 text-sm text-[#6B7C74]">{L[lang].empty}</p>;
}

function Field({
  label,
  value,
  ltr,
}: {
  label: string;
  value: string;
  ltr?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-[#E1E8E4]">
      <dt className="text-xs text-[#6B7C74]">{label}</dt>
      <dd className="font-semibold" dir={ltr ? 'ltr' : undefined}>
        {value}
      </dd>
    </div>
  );
}

function ScoreBar({ value, danger }: { value: number; danger?: boolean }) {
  return (
    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#E1E8E4]">
      <div
        className={`h-full rounded-full ${danger ? 'bg-red-600' : 'bg-[#0B4A36]'}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function ProfileTabContent({
  tab,
  ...props
}: TabProps & { tab: ProfileTab }) {
  const { driver, lang, role, alerts, basePayroll } = props;
  const t = L[lang];
  const p = P2[lang];
  const extras = useMemo(() => driverExtras(driver), [driver]);
  const scores = useMemo(() => buildScores(driver, extras), [driver, extras]);
  const seeSalary = can(role, 'view_salary');
  const [demoMsg, setDemoMsg] = useState('');
  const [copied, setCopied] = useState('');

  const copy = (value: string) => {
    void navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopied(value);
  };

  if (tab === 'overview') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            {
              label: p.completeness,
              value: `${fmt(scores.completeness.score, lang)}%`,
              bar: scores.completeness.score,
            },
            {
              label: p.health,
              value: fmt(scores.health, lang),
              bar: scores.health,
            },
            {
              label: p.risk,
              value: p.riskLevels[scores.risk.level],
              bar: scores.risk.points,
              danger: scores.risk.points >= 35,
            },
            {
              label: t.attendance,
              value: `${fmt(driver.attendanceRate, lang)}%`,
              bar: driver.attendanceRate,
            },
          ].map((c) => (
            <div key={c.label} className={card}>
              <p className="text-xs text-[#6B7C74]">{c.label}</p>
              <p className="mt-1 text-xl font-extrabold text-[#0B4A36]">
                {c.value}
              </p>
              <ScoreBar value={c.bar} danger={c.danger} />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className={card}>
            <h3 className="flex items-center gap-2 font-bold text-[#0B4A36]">
              <AlertTriangle className="size-5" aria-hidden /> {t.attention}
            </h3>
            {alerts.length ? (
              <ul className="mt-2 list-inside list-disc text-sm">
                {alerts.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm">{t.nothingUrgent}</p>
            )}
            {scores.completeness.missing.length > 0 && (
              <p className="mt-3 text-sm">
                <strong>{p.missingItems}:</strong>{' '}
                {scores.completeness.missing
                  .map((s) => p.sections[s])
                  .join(' · ')}
              </p>
            )}
          </div>
          <div className="rounded-2xl bg-[#FEF8E6] p-4">
            <h3 className="flex items-center gap-2 font-bold text-[#0B4A36]">
              <Wallet className="size-5" aria-hidden /> {t.ruleSummary}
            </h3>
            {seeSalary ? (
              <>
                <p className="mt-2 text-sm">
                  {driver.category === 'sponsored_t1'
                    ? t.t1Rule
                    : driver.category === 'sponsored_t2'
                      ? t.t2Rule
                      : t.frRule}
                </p>
                <p className="mt-2 text-sm font-bold text-[#0B4A36]">
                  {t.netEstimate}: {fmt(basePayroll.netPayroll, lang)} {t.sar}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm">{p.salaryHiddenNote}</p>
            )}
            <p className="mt-2 text-sm text-[#47554e]">
              {t.platforms[driver.platform]} · {driver.vehiclePlate ?? '—'} ·{' '}
              {t.violations}: {fmt(driver.violations.length, lang)} ·{' '}
              {t.openTasks}: {fmt(driver.openTasks, lang)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'identity') {
    return (
      <div>
        <h3 className="font-bold text-[#0B4A36]">{p.identityContact}</h3>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label={t.driver}
            value={lang === 'ar' ? driver.nameAr : driver.nameEn}
          />
          <Field label={t.code} value={driver.code} />
          <Field
            label={p.fullIqama}
            value={maskIqama(extras.iqamaFullDemo, role)}
            ltr
          />
          <Field label={t.phone} value={driver.phone} ltr />
          <Field label={p.secondaryPhone} value={extras.secondaryPhone} ltr />
          <Field label={p.emailLabel} value={extras.email} ltr />
          <Field
            label={t.nationality}
            value={lang === 'ar' ? driver.nationalityAr : driver.nationalityEn}
          />
          <Field
            label={t.city}
            value={lang === 'ar' ? driver.cityAr : driver.cityEn}
          />
          <Field
            label={p.address}
            value={lang === 'ar' ? extras.addressAr : extras.addressEn}
          />
          <Field
            label={p.emergency}
            value={
              extras.emergency
                ? `${lang === 'ar' ? extras.emergency.nameAr : extras.emergency.nameEn} · ${extras.emergency.phone}`
                : p.missingItems
            }
          />
          <Field
            label={p.bank}
            value={lang === 'ar' ? extras.bankAr : extras.bankEn}
          />
          <Field label={p.iban} value={maskIban(extras.ibanDemo, role)} ltr />
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={btnOutline}
            onClick={() => copy(driver.phone)}
          >
            <Copy className="size-4" aria-hidden /> {p.copy} {t.phone}
          </button>
          <button
            type="button"
            className={btnOutline}
            onClick={() => copy(extras.email)}
          >
            <Copy className="size-4" aria-hidden /> {p.copy} {p.emailLabel}
          </button>
          {copied && (
            <span className="flex items-center gap-1 text-sm font-semibold text-[#0B4A36]">
              <Check className="size-4" aria-hidden /> {p.copied}
            </span>
          )}
        </div>
        {!can(role, 'view_full_iqama') && (
          <p className="mt-3 text-xs text-[#6B7C74]">
            {p.fullIqama}: {p.masked} · {p.restrictedNote}
          </p>
        )}
      </div>
    );
  }

  if (tab === 'employment') {
    return (
      <div>
        <h3 className="font-bold text-[#0B4A36]">{p.employmentHr}</h3>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label={t.category}
            value={
              driver.category === 'sponsored_t1'
                ? t.t1
                : driver.category === 'sponsored_t2'
                  ? t.t2
                  : t.freelancer
            }
          />
          <Field label={t.joined} value={driver.joinDate} />
          <Field
            label={t.supervisor}
            value={lang === 'ar' ? driver.supervisorAr : driver.supervisorEn}
          />
          <Field
            label={t.contract}
            value={expiryDate(driver.contractExpiryInDays)}
          />
          <Field
            label={p.leaveBalance}
            value={fmt(extras.leaveBalanceDays, lang)}
          />
          <Field
            label={p.probation}
            value={lang === 'ar' ? extras.probationAr : extras.probationEn}
          />
          <Field label={t.status} value={t.statuses[driver.status]} />
        </dl>
        <h4 className="mt-5 font-bold text-[#0B4A36]">{p.training}</h4>
        <ul className="mt-2 space-y-2 text-sm">
          {extras.training.map((tr) => (
            <li key={tr.date} className="rounded-xl bg-[#EEF5F1] px-4 py-3">
              {lang === 'ar' ? tr.nameAr : tr.nameEn} · {tr.date}
            </li>
          ))}
        </ul>
        <h4 className="mt-5 font-bold text-[#0B4A36]">{p.disciplinary}</h4>
        <p className="mt-2 text-sm text-[#47554e]">
          {t.violations}: {fmt(driver.violations.length, lang)} ·{' '}
          {p.warningLevel}: {fmt(Math.min(3, driver.violations.length), lang)}
        </p>
      </div>
    );
  }

  if (tab === 'compliance') {
    const valid = driver.documents.filter((d) => d.status === 'valid').length;
    const score = driver.documents.length
      ? Math.round((valid / driver.documents.length) * 100)
      : 0;
    return (
      <div>
        <div className="flex flex-wrap items-center gap-4">
          <div className={card}>
            <p className="text-xs text-[#6B7C74]">{p.complianceScore}</p>
            <p className="text-2xl font-extrabold text-[#0B4A36]">
              {fmt(score, lang)}%
            </p>
            <ScoreBar value={score} danger={score < 60} />
          </div>
          <h3 className="font-bold text-[#0B4A36]">{p.mandatoryDocs}</h3>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-[#6B7C74]">
                <th className="py-2 text-start">{t.tabs.compliance}</th>
                <th className="py-2 text-start">{t.docStatus}</th>
                <th className="py-2 text-start">{t.expiry}</th>
                <th className="py-2 text-start">{p.action}</th>
              </tr>
            </thead>
            <tbody>
              {driver.documents.map((doc) => (
                <tr key={doc.id} className="border-b border-[#E1E8E4]">
                  <td className="py-3 font-semibold">
                    <span className="flex items-center gap-2">
                      <FileText className="size-4 text-[#0B4A36]" aria-hidden />
                      {lang === 'ar' ? doc.nameAr : doc.nameEn}
                    </span>
                  </td>
                  <td className="py-3">
                    {doc.expiryInDays !== null ? (
                      <ExpiryBadge days={doc.expiryInDays} lang={lang} />
                    ) : (
                      <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-900">
                        {t.missing}
                      </span>
                    )}
                  </td>
                  <td className="py-3">
                    {doc.expiryInDays === null
                      ? '—'
                      : expiryDate(doc.expiryInDays)}
                  </td>
                  <td className="py-3">
                    <span className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!can(role, 'upload_documents')}
                        className={btnOutline}
                        onClick={() => setDemoMsg(p.demoAction)}
                      >
                        <Upload className="size-4" aria-hidden /> {p.upload}
                      </button>
                      <button
                        type="button"
                        disabled={!can(role, 'verify_documents')}
                        className={btnOutline}
                        onClick={() => setDemoMsg(p.demoAction)}
                      >
                        <BadgeCheck className="size-4" aria-hidden /> {p.verify}
                      </button>
                      <button
                        type="button"
                        disabled={!can(role, 'download_documents')}
                        className={btnOutline}
                        onClick={() => setDemoMsg(p.demoAction)}
                      >
                        <Download className="size-4" aria-hidden /> {p.download}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {demoMsg && <p className="mt-3 text-sm text-[#6B7C74]">{demoMsg}</p>}
      </div>
    );
  }

  if (tab === 'operations') {
    const eligible =
      driver.status === 'active' &&
      driver.licenseExpiryInDays >= 0 &&
      Boolean(driver.vehiclePlate);
    return (
      <div>
        <h3 className="font-bold text-[#0B4A36]">{p.operationsState}</h3>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t.status} value={t.statuses[driver.status]} />
          <Field label={t.platform} value={t.platforms[driver.platform]} />
          <Field
            label={p.shift}
            value={lang === 'ar' ? extras.shiftAr : extras.shiftEn}
          />
          <Field
            label={p.zone}
            value={lang === 'ar' ? extras.zoneAr : extras.zoneEn}
          />
          <Field label={p.dispatchEligible} value={eligible ? p.yes : p.no} />
          <Field
            label={t.category}
            value={
              driver.category === 'sponsored_t1'
                ? t.t1
                : driver.category === 'sponsored_t2'
                  ? t.t2
                  : t.freelancer
            }
          />
          <Field label={t.orders} value={fmt(driver.ordersThisMonth, lang)} />
          <Field
            label={t.supervisor}
            value={lang === 'ar' ? driver.supervisorAr : driver.supervisorEn}
          />
        </dl>
      </div>
    );
  }

  if (tab === 'vehicle') {
    return (
      <div>
        {driver.vehiclePlate ? (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-[#EEF5F1] p-5">
            <Car className="size-10 text-[#0B4A36]" aria-hidden />
            <div>
              <p className="text-lg font-extrabold">{driver.vehiclePlate}</p>
              <p className="text-sm text-[#47554e]">
                {t.model}: {driver.vehicleModel}
              </p>
            </div>
            <CategoryBadge driver={driver} lang={lang} />
            <span className="text-sm text-[#47554e]">
              {t.violations}: {fmt(driver.violations.length, lang)} ·{' '}
              {p.maintenanceIncidents}: {fmt(extras.maintenance.length, lang)}
            </span>
          </div>
        ) : (
          <p className="text-sm text-[#6B7C74]">{t.vehicleNone}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!can(role, 'assign_vehicle')}
            className={btnEmerald}
            onClick={() => setDemoMsg(p.demoAction)}
          >
            <Car className="size-4" aria-hidden /> {p.changeVehicle}
          </button>
        </div>
        <h4 className="mt-5 font-bold text-[#0B4A36]">{p.assignmentHistory}</h4>
        <ul className="mt-2 space-y-2 text-sm">
          <li className="rounded-xl bg-[#EEF5F1] px-4 py-3">
            {driver.joinDate} · {driver.vehiclePlate ?? '—'} ·{' '}
            {driver.vehicleModel ?? t.vehicleNone}
          </li>
        </ul>
        {demoMsg && <p className="mt-3 text-sm text-[#6B7C74]">{demoMsg}</p>}
      </div>
    );
  }

  if (tab === 'attendance') {
    const absent = Math.max(0, 26 - driver.activeDays - 1);
    const late = driver.attendanceRate >= 90 ? 1 : 3;
    const cells = Array.from({ length: 30 }, (_, i) => {
      if (i < driver.activeDays) return 'present';
      if (i < driver.activeDays + late) return 'late';
      if (driver.status === 'on_leave' && i < driver.activeDays + late + 6)
        return 'leave';
      return 'absent';
    });
    return (
      <div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [t.present, driver.activeDays],
            [t.absent, absent],
            [t.late, late],
            [t.leave, driver.status === 'on_leave' ? 6 : 0],
          ].map(([label, value]) => (
            <div
              key={label as string}
              className="rounded-2xl bg-[#EEF5F1] p-4 text-center"
            >
              <CalendarCheck
                className="mx-auto size-5 text-[#0B4A36]"
                aria-hidden
              />
              <p className="mt-1 text-xl font-extrabold">
                {fmt(value as number, lang)}
              </p>
              <p className="text-xs text-[#6B7C74]">{label}</p>
            </div>
          ))}
        </div>
        <h4 className="mt-5 font-bold text-[#0B4A36]">
          {p.attendanceCalendar}
        </h4>
        <div className="mt-2 grid max-w-md grid-cols-7 gap-1.5" dir="ltr">
          {cells.map((c, i) => (
            <span
              key={i}
              title={c}
              className={`flex aspect-square items-center justify-center rounded-lg text-[11px] font-bold ${
                c === 'present'
                  ? 'bg-[#0B4A36] text-[#F8F6EE]'
                  : c === 'late'
                    ? 'bg-[#E8B04B] text-[#00261A]'
                    : c === 'leave'
                      ? 'bg-[#D5E7DD] text-[#0B4A36]'
                      : 'bg-red-100 text-red-900'
              }`}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <p className="mt-3 text-sm text-[#47554e]">
          {p.streak}: {fmt(driver.activeDays, lang)} · {p.anomalies}:{' '}
          {driver.attendanceRate < 85 ? p.riskFactors.attendance_anomaly : p.no}
        </p>
        <p className="mt-2 text-sm text-[#6B7C74]">{t.attendanceNote}</p>
      </div>
    );
  }

  return (
    <TabContentRest tab={tab} {...props} extras={extras} scores={scores} />
  );
}

type Scores = ReturnType<typeof buildScores>;

/** Phase 4: this driver's lines across payroll runs (+ payslip action). */
function RunHistory({
  driver,
  lang,
  role,
  runs,
  onAudit,
}: {
  driver: DemoDriver;
  lang: Lang;
  role: Role;
  runs: PayrollRun[];
  onAudit: TabProps['onAudit'];
}) {
  const t = L[lang];
  const p4 = P4[lang];
  const seeSalary = can(role, 'view_salary');
  const [payslip, setPayslip] = useState<{
    run: PayrollRun;
    line: PayrollRunLine;
  } | null>(null);
  const rows = [...runs]
    .sort((a, b) => b.period.localeCompare(a.period))
    .flatMap((run) => {
      const line = run.lines.find((l) => l.driverId === driver.id);
      return line ? [{ run, line }] : [];
    });
  return (
    <div className="mt-6">
      <h3 className="font-bold text-[#0B4A36]">{p4.runHistoryForDriver}</h3>
      {rows.length ? (
        <ul className="mt-2 space-y-2 text-sm">
          {rows.map(({ run, line }) => (
            <li
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF5F1] px-4 py-3"
            >
              <span>
                {t.period}: <strong>{run.period}</strong> · {t.orders}:{' '}
                {fmt(line.orders, lang)} · {p4.statuses[run.status]}
              </span>
              <span className="flex items-center gap-2">
                <strong className="text-[#0B4A36]">
                  {seeSalary
                    ? `${fmt(line.netPayroll, lang)} ${t.sar}`
                    : '••••••'}
                </strong>
                <button
                  type="button"
                  disabled={!canViewPayslip(role)}
                  title={p4.supervisorLimited}
                  onClick={() => setPayslip({ run, line })}
                  className="flex items-center gap-1.5 rounded-xl border border-[#0B4A36] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <FileText className="size-3.5" aria-hidden />
                  {p4.payslip}
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty lang={lang} />
      )}
      {payslip && (
        <PayslipOverlay
          lang={lang}
          run={payslip.run}
          line={payslip.line}
          onClose={() => setPayslip(null)}
          onAudit={(action, module, entityId, ar, en) =>
            onAudit(action, module, ar, en)
          }
        />
      )}
    </div>
  );
}

function TabContentRest({
  tab,
  extras,
  scores,
  ...props
}: TabProps & { tab: ProfileTab; extras: DriverExtras; scores: Scores }) {
  const { driver, lang, role, orders, setOrders, payroll, auditLog, finance } =
    props;
  const t = L[lang];
  const p = P2[lang];
  const seeSalary = can(role, 'view_salary');
  const [payrollApproved, setPayrollApproved] = useState(false);
  const [notes, setNotes] = useState<DemoNote[]>(extras.notes);
  const [tasks, setTasks] = useState<DemoTask[]>(extras.tasks);
  const [noteText, setNoteText] = useState('');
  const [noteVisibility, setNoteVisibility] = useState<'shared' | 'private'>(
    'shared',
  );
  const [taskText, setTaskText] = useState('');
  const [templateId, setTemplateId] = useState('pay_slip');
  const [generated, setGenerated] = useState<Record<string, string>>({});

  if (tab === 'payroll') {
    if (!seeSalary) {
      // Supervisor: 'limited' payroll-period access (Part 10).
      return (
        <div className="space-y-4">
          <Restricted lang={lang} />
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={p.period} value="2026-12" />
            <Field label={t.orders} value={fmt(driver.ordersThisMonth, lang)} />
            <Field label={t.activeDays} value={fmt(driver.activeDays, lang)} />
          </dl>
          <p className="text-sm text-[#6B7C74]">{p.salaryHiddenNote}</p>
          <RunHistory
            driver={driver}
            lang={lang}
            role={role}
            runs={props.payrollRuns}
            onAudit={props.onAudit}
          />
        </div>
      );
    }
    const decideDeduction = (id: string, decision: 'approved' | 'rejected') => {
      const ded = driver.deductions.find((d) => d.id === id);
      props.onUpdateDriver({
        ...driver,
        deductions: driver.deductions.map((d) =>
          d.id === id ? { ...d, status: decision } : d,
        ),
      });
      props.onAudit(
        decision === 'approved' ? 'deduction_approved' : 'deduction_rejected',
        'payroll',
        `${decision === 'approved' ? 'اعتماد' : 'رفض'} خصم ${fmt(ded?.amount ?? 0, 'ar')} ر.س للسائق ${driver.code}`,
        `${decision === 'approved' ? 'Approved' : 'Rejected'} deduction of ${ded?.amount ?? 0} SAR for ${driver.code}`,
      );
    };
    return (
      <div>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.ordersAchieved}
            <input
              type="number"
              min={0}
              max={2000}
              value={orders}
              disabled={!can(role, 'calculate_payroll')}
              onChange={(e) =>
                setOrders(Math.max(0, Number(e.target.value) || 0))
              }
              className="mt-1 block w-40 rounded-xl border border-[#E1E8E4] px-3 py-2.5 text-base font-bold outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50 disabled:opacity-50"
            />
          </label>
          <input
            type="range"
            min={0}
            max={800}
            value={Math.min(800, orders)}
            disabled={!can(role, 'calculate_payroll')}
            onChange={(e) => setOrders(Number(e.target.value))}
            aria-label={t.ordersAchieved}
            className="min-w-48 flex-1 accent-[#0B4A36]"
          />
          <p className="text-xs text-[#6B7C74]">{t.recalcNote}</p>
        </div>

        <dl className="mt-5 space-y-2 text-sm">
          <MoneyRow label={t.base} value={payroll.baseAmount} lang={lang} />
          {payroll.ordersBonus > 0 && (
            <MoneyRow
              label={t.bonus}
              value={payroll.ordersBonus}
              lang={lang}
              plus
            />
          )}
          {payroll.ordersDeduction > 0 && (
            <MoneyRow
              label={t.ordersDeduction}
              value={-payroll.ordersDeduction}
              lang={lang}
            />
          )}
          {payroll.packageDeduction > 0 && (
            <MoneyRow
              label={t.packageDeduction}
              value={-payroll.packageDeduction}
              lang={lang}
            />
          )}
          {payroll.otherDeductionsTotal > 0 && (
            <MoneyRow
              label={t.otherDeductions}
              value={-payroll.otherDeductionsTotal}
              lang={lang}
            />
          )}
          <MoneyRow
            label={t.totalDeductions}
            value={-payroll.totalDeductions}
            lang={lang}
            bold
          />
        </dl>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#00261A] px-5 py-4">
          <span className="font-bold text-[#F8F6EE]">
            {t.net}
            {payroll.minimumFloorApplied && (
              <span className="ms-2 rounded-full bg-[#E8B04B] px-2 py-0.5 text-xs font-bold text-[#00261A]">
                {t.floorApplied}
              </span>
            )}
          </span>
          <span className="text-2xl font-extrabold text-[#E8B04B]">
            {fmt(payroll.netPayroll, lang)} {t.sar}
          </span>
        </div>
        <p className="mt-2 text-xs text-[#6B7C74]">{t.approvedOnly}</p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canApproveRun(role) || payrollApproved}
            className={btnGold}
            onClick={() => {
              setPayrollApproved(true);
              props.onAudit(
                'payroll_approved',
                'payroll',
                `اعتماد رواتب ${driver.code} لشهر 2026-12 بصافي ${fmt(payroll.netPayroll, 'ar')} ر.س`,
                `Approved 2026-12 payroll for ${driver.code}, net ${payroll.netPayroll} SAR`,
              );
            }}
          >
            <BadgeCheck className="size-4" aria-hidden /> {p.approvePayroll}
          </button>
          {payrollApproved && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
              {p.payrollApproved}
            </span>
          )}
          {!canApproveRun(role) && (
            <span className="text-xs text-[#6B7C74]">
              {P4[lang].gmOnlyApprove}
            </span>
          )}
        </div>

        <h3 className="mt-6 font-bold text-[#0B4A36]">{t.deductionLedger}</h3>
        {driver.deductions.length ? (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-start text-[#6B7C74]">
                  <th className="py-2 text-start">{t.source}</th>
                  <th className="py-2 text-start">{t.reason}</th>
                  <th className="py-2 text-start">{t.amount}</th>
                  <th className="py-2 text-start">{t.status}</th>
                  <th className="py-2 text-start">{p.action}</th>
                </tr>
              </thead>
              <tbody>
                {driver.deductions.map((d) => (
                  <tr key={d.id} className="border-b border-[#E1E8E4]">
                    <td className="py-2 font-mono text-xs">{d.source}</td>
                    <td className="py-2">{d.reason}</td>
                    <td className="py-2 font-semibold">
                      {fmt(d.amount, lang)} {t.sar}
                    </td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${d.status === 'pending' ? 'bg-amber-100 text-amber-900' : d.status === 'rejected' ? 'bg-red-100 text-red-900' : 'bg-emerald-100 text-emerald-900'}`}
                      >
                        {d.status === 'pending' ? p.pendingApproval : d.status}
                      </span>
                    </td>
                    <td className="py-2">
                      {d.status === 'pending' && (
                        <span className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={!can(role, 'approve_deductions')}
                            className={btnEmerald}
                            onClick={() => decideDeduction(d.id, 'approved')}
                          >
                            <Check className="size-4" aria-hidden /> {p.approve}
                          </button>
                          <button
                            type="button"
                            disabled={!can(role, 'approve_deductions')}
                            className={btnOutline}
                            onClick={() => decideDeduction(d.id, 'rejected')}
                          >
                            <X className="size-4" aria-hidden /> {p.reject}
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty lang={lang} />
        )}
        {payroll.advisoryDeductions.length > 0 && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {t.advisory}:{' '}
            {fmt(
              payroll.advisoryDeductions.reduce((s, d) => s + d.amount, 0),
              lang,
            )}{' '}
            {t.sar}
          </p>
        )}

        <RunHistory
          driver={driver}
          lang={lang}
          role={role}
          runs={props.payrollRuns}
          onAudit={props.onAudit}
        />

        <h3 className="mt-6 font-bold text-[#0B4A36]">{t.history}</h3>
        {driver.payrollHistory.length ? (
          <ul className="mt-2 space-y-2 text-sm">
            {driver.payrollHistory.map((h) => (
              <li
                key={h.period}
                className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#EEF5F1] px-4 py-3"
              >
                <span>
                  {t.period}: <strong>{h.period}</strong> · {t.orders}:{' '}
                  {fmt(h.orders, lang)}
                </span>
                <span className="font-bold text-[#0B4A36]">
                  {fmt(h.net, lang)} {t.sar} · {h.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty lang={lang} />
        )}
      </div>
    );
  }

  if (tab === 'violations') {
    const totalPenalties = driver.violations.reduce((s, v) => s + v.amount, 0);
    return (
      <div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [p.totalViolations, fmt(driver.violations.length, lang)],
            [
              p.totalPenalties,
              seeSalary ? `${fmt(totalPenalties, lang)} ${t.sar}` : '••••••',
            ],
            [p.thisMonth, fmt(driver.violations.length, lang)],
            [p.warningLevel, fmt(Math.min(3, driver.violations.length), lang)],
          ].map(([label, value]) => (
            <div key={label} className={card}>
              <p className="text-xs text-[#6B7C74]">{label}</p>
              <p className="mt-1 text-xl font-extrabold text-[#0B4A36]">
                {value}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <button
            type="button"
            disabled={!can(role, 'add_violations')}
            className={btnGold}
            onClick={() => {
              props.onUpdateDriver({
                ...driver,
                violations: [
                  {
                    id: demoId('v'),
                    date: todayIso(),
                    typeAr: 'مخالفة تشغيلية (تجريبية)',
                    typeEn: 'Operational violation (demo)',
                    amount: 0,
                    status: 'pending',
                  },
                  ...driver.violations,
                ],
              });
              props.onAudit(
                'violation_added',
                'violations',
                `إضافة مخالفة تجريبية للسائق ${driver.code}`,
                `Added demo violation for ${driver.code}`,
              );
            }}
          >
            <Plus className="size-4" aria-hidden /> {p.addViolation}
          </button>
        </div>
        {driver.violations.length ? (
          <ul className="mt-4 space-y-2">
            {driver.violations.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#FEF8E6] px-4 py-3 text-sm"
              >
                <ShieldAlert className="size-5 text-[#B07A22]" aria-hidden />
                <span className="font-semibold">
                  {lang === 'ar' ? v.typeAr : v.typeEn}
                </span>
                <span className="text-[#6B7C74]">{v.date}</span>
                <span className="ms-auto font-bold">
                  {seeSalary ? `${fmt(v.amount, lang)} ${t.sar}` : '••••••'} ·{' '}
                  {v.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty lang={lang} />
        )}
      </div>
    );
  }

  if (tab === 'expenses') {
    if (!seeSalary) return <Restricted lang={lang} />;
    const advancesTotal = extras.expenses
      .filter((e) => e.typeEn.startsWith('Advance'))
      .reduce((s, e) => s + e.amount, 0);
    const pending = driver.deductions
      .filter((d) => d.status === 'pending')
      .reduce((s, d) => s + d.amount, 0);
    const exposure =
      extras.expenses.reduce((s, e) => s + e.amount, 0) + pending;
    return (
      <div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [
              p.expensesSummary,
              `${fmt(
                extras.expenses.reduce((s, e) => s + e.amount, 0),
                lang,
              )} ${t.sar}`,
            ],
            [p.advances, `${fmt(advancesTotal, lang)} ${t.sar}`],
            [p.pendingApproval, `${fmt(pending, lang)} ${t.sar}`],
            [p.financialExposure, `${fmt(exposure, lang)} ${t.sar}`],
          ].map(([label, value]) => (
            <div key={label} className={card}>
              <p className="text-xs text-[#6B7C74]">{label}</p>
              <p className="mt-1 text-xl font-extrabold text-[#0B4A36]">
                {value}
              </p>
            </div>
          ))}
        </div>
        {extras.expenses.length ? (
          <ul className="mt-4 space-y-2 text-sm">
            {extras.expenses.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#EEF5F1] px-4 py-3"
              >
                <span>
                  {lang === 'ar' ? e.typeAr : e.typeEn} · {e.date}
                </span>
                <span className="font-bold">
                  {fmt(e.amount, lang)} {t.sar} · {e.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty lang={lang} />
        )}
        {finance && (
          <>
            <h4 className="mt-5 font-bold text-[#0B4A36]">
              {P5[lang].liveExpenses}
            </h4>
            <ul className="mt-2 space-y-2 text-sm">
              {finance.expenses
                .filter((e) => e.driverId === driver.id)
                .map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#FEF8E6] px-4 py-3"
                  >
                    <span>
                      {P5[lang].categories[e.category]} ·{' '}
                      {lang === 'ar' ? e.noteAr : e.noteEn} · {e.date}
                    </span>
                    <span className="font-bold">
                      {fmt(e.amount, lang)} {t.sar} ·{' '}
                      {P5[lang].expenseStatuses[e.status]}
                    </span>
                  </li>
                ))}
              {finance.expenses.filter((e) => e.driverId === driver.id)
                .length === 0 && (
                <li className="text-[#6B7C74]">{P5[lang].noResults}</li>
              )}
            </ul>
          </>
        )}
        <p className="mt-3 text-sm text-[#6B7C74]">{p.reimbursements}</p>
      </div>
    );
  }

  if (tab === 'maintenance') {
    const open = extras.maintenance.filter((m) => m.status === 'open').length;
    const lost = extras.maintenance.reduce((s, m) => s + m.lostDays, 0);
    const caused = extras.maintenance
      .filter((m) => m.driverCaused)
      .reduce((s, m) => s + m.cost, 0);
    return (
      <div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[
            [p.openIssues, fmt(open, lang)],
            [p.lostDays, fmt(lost, lang)],
            [
              p.driverCausedCost,
              seeSalary ? `${fmt(caused, lang)} ${t.sar}` : '••••••',
            ],
          ].map(([label, value]) => (
            <div key={label} className={card}>
              <p className="text-xs text-[#6B7C74]">{label}</p>
              <p className="mt-1 text-xl font-extrabold text-[#0B4A36]">
                {value}
              </p>
            </div>
          ))}
        </div>
        <h4 className="mt-5 font-bold text-[#0B4A36]">
          {p.maintenanceIncidents}
        </h4>
        {extras.maintenance.length ? (
          <ul className="mt-2 space-y-2 text-sm">
            {extras.maintenance.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#EEF5F1] px-4 py-3"
              >
                <span>
                  {lang === 'ar' ? m.issueAr : m.issueEn} · {m.date} ·{' '}
                  {driver.vehiclePlate ?? '—'}
                </span>
                <span className="font-bold">
                  {seeSalary ? `${fmt(m.cost, lang)} ${t.sar}` : '••••••'} ·{' '}
                  {m.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty lang={lang} />
        )}
        {finance && (
          <>
            <h4 className="mt-5 font-bold text-[#0B4A36]">
              {P5[lang].liveMaintenance}
            </h4>
            <ul className="mt-2 space-y-2 text-sm">
              {finance.maintenance
                .filter((m) => m.driverId === driver.id)
                .map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#FEF8E6] px-4 py-3"
                  >
                    <span>
                      {lang === 'ar' ? m.descriptionAr : m.descriptionEn} ·{' '}
                      {m.completedDate ?? m.scheduledDate ?? m.reportedDate} ·{' '}
                      {P5[lang].maintenanceStatuses[m.status]}
                    </span>
                    <span className="font-bold">
                      {seeSalary ? `${fmt(m.cost, lang)} ${t.sar}` : '••••••'}
                    </span>
                  </li>
                ))}
              {finance.maintenance.filter((m) => m.driverId === driver.id)
                .length === 0 && (
                <li className="text-[#6B7C74]">{P5[lang].noResults}</li>
              )}
            </ul>
          </>
        )}
      </div>
    );
  }

  if (tab === 'timeline') {
    const canAudit = can(role, 'view_audit_log');
    const relevant = auditLog.filter(
      (a) => a.entityId === driver.id || a.entityId === 'drivers-portal',
    );
    return (
      <div className="space-y-5">
        <ol className="relative space-y-4 border-s-2 border-[#E8B04B]/60 ps-5">
          {driver.timeline.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute -start-[27px] top-1 size-3 rounded-full bg-[#E8B04B] ring-2 ring-white" />
              <p className="font-bold">
                {lang === 'ar' ? e.titleAr : e.titleEn}{' '}
                <span className="text-xs font-normal text-[#6B7C74]">
                  {e.date}
                </span>
              </p>
              <p className="text-sm text-[#47554e]">
                {lang === 'ar' ? e.detailAr : e.detailEn}
              </p>
            </li>
          ))}
        </ol>
        <div>
          <h4 className="font-bold text-[#0B4A36]">{p.auditLog}</h4>
          {canAudit ? (
            relevant.length ? (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b text-[#6B7C74]">
                      <th className="py-2 text-start">{p.when}</th>
                      <th className="py-2 text-start">{p.actor}</th>
                      <th className="py-2 text-start">{p.action}</th>
                      <th className="py-2 text-start">{t.reason}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relevant.map((a) => (
                      <tr key={a.id} className="border-b border-[#E1E8E4]">
                        <td className="whitespace-nowrap py-2 text-xs">
                          {a.timestamp.replace('T', ' ').slice(0, 19)}
                        </td>
                        <td className="py-2">{p.roles[a.actorRole]}</td>
                        <td className="py-2 font-mono text-xs">{a.action}</td>
                        <td className="py-2">
                          {lang === 'ar' ? a.detailAr : a.detailEn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty lang={lang} />
            )
          ) : (
            <div className="mt-2">
              <Restricted lang={lang} />
            </div>
          )}
          <p className="mt-3 text-xs text-[#6B7C74]">{t.auditNote}</p>
        </div>
      </div>
    );
  }

  if (tab === 'notes') {
    const canWrite = role !== 'accountant';
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h4 className="font-bold text-[#0B4A36]">{p.notesTasks}</h4>
          <ul className="mt-3 space-y-2">
            {[...notes]
              .sort((a, b) => Number(b.pinned) - Number(a.pinned))
              .map((n) => (
                <li key={n.id} className="rounded-2xl bg-[#EEF5F1] p-4 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {n.pinned && (
                      <span className="flex items-center gap-1 rounded-full bg-[#E8B04B] px-2 py-0.5 text-[11px] font-bold text-[#00261A]">
                        <Pin className="size-3" aria-hidden /> {p.pinned}
                      </span>
                    )}
                    {lang === 'ar' ? n.authorAr : n.authorEn}
                    <span className="text-xs font-normal text-[#6B7C74]">
                      {n.date} ·{' '}
                      {n.visibility === 'shared' ? p.shared : p.privateNote}
                    </span>
                  </p>
                  <p className="mt-1">{lang === 'ar' ? n.textAr : n.textEn}</p>
                </li>
              ))}
          </ul>
          {canWrite ? (
            <form
              className="mt-3 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteText.trim()) return;
                setNotes((prev) => [
                  {
                    id: demoId('note'),
                    authorAr: P2.ar.roles[role],
                    authorEn: P2.en.roles[role],
                    date: todayIso(),
                    textAr: noteText.trim(),
                    textEn: noteText.trim(),
                    pinned: false,
                    visibility: noteVisibility,
                  },
                  ...prev,
                ]);
                setNoteText('');
                props.onAudit(
                  'note_created',
                  'notes',
                  `ملاحظة جديدة على ${driver.code}`,
                  `New note on ${driver.code}`,
                );
              }}
            >
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={p.notePlaceholder}
                className={inputCls}
                rows={3}
              />
              <div className="flex flex-wrap gap-2">
                <select
                  value={noteVisibility}
                  onChange={(e) =>
                    setNoteVisibility(e.target.value as 'shared' | 'private')
                  }
                  className="rounded-xl border border-[#E1E8E4] bg-white px-3 py-2 text-sm"
                  aria-label={p.shared}
                >
                  <option value="shared">{p.shared}</option>
                  <option value="private">{p.privateNote}</option>
                </select>
                <button type="submit" className={btnGold}>
                  <Plus className="size-4" aria-hidden /> {p.addNote}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-3">
              <Restricted lang={lang} />
            </div>
          )}
        </div>
        <div>
          <h4 className="font-bold text-[#0B4A36]">{t.openTasks}</h4>
          <ul className="mt-3 space-y-2">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#FEF8E6] px-4 py-3 text-sm"
              >
                <span
                  className={
                    task.done
                      ? 'font-semibold line-through opacity-60'
                      : 'font-semibold'
                  }
                >
                  {lang === 'ar' ? task.titleAr : task.titleEn}
                </span>
                <span className="text-xs text-[#6B7C74]">
                  {p.due}: {task.due}
                </span>
                {task.done ? (
                  <span className="ms-auto rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">
                    {p.done}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!canWrite}
                    className={`${btnEmerald} ms-auto`}
                    onClick={() => {
                      setTasks((prev) =>
                        prev.map((x) =>
                          x.id === task.id ? { ...x, done: true } : x,
                        ),
                      );
                      props.onAudit(
                        'task_completed',
                        'notes',
                        `إكمال مهمة على ${driver.code}`,
                        `Completed a task on ${driver.code}`,
                      );
                    }}
                  >
                    <Check className="size-4" aria-hidden /> {p.complete}
                  </button>
                )}
              </li>
            ))}
            {tasks.length === 0 && <Empty lang={lang} />}
          </ul>
          {canWrite && (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!taskText.trim()) return;
                setTasks((prev) => [
                  ...prev,
                  {
                    id: demoId('task'),
                    titleAr: taskText.trim(),
                    titleEn: taskText.trim(),
                    due: expiryDate(7),
                    done: false,
                  },
                ]);
                setTaskText('');
                props.onAudit(
                  'task_created',
                  'notes',
                  `مهمة جديدة على ${driver.code}`,
                  `New task on ${driver.code}`,
                );
              }}
            >
              <input
                value={taskText}
                onChange={(e) => setTaskText(e.target.value)}
                placeholder={p.taskPlaceholder}
                className={inputCls}
              />
              <button type="submit" className={`${btnGold} shrink-0`}>
                <Plus className="size-4" aria-hidden /> {p.addTask}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'templates') {
    if (role === 'supervisor') return <Restricted lang={lang} />;
    const selected =
      TEMPLATES.find((x) => x.id === templateId) ?? TEMPLATES[13]!;
    const docNo = `DOC-2026-${driver.code.slice(-3)}${String(TEMPLATES.indexOf(selected) + 1).padStart(2, '0')}`;
    const canPrintTemplate = (tpl: TemplateDef) =>
      role === 'admin' ||
      role === 'general_manager' ||
      (role === 'accountant' &&
        (tpl.id === 'pay_slip' || tpl.id === 'salary_certificate'));
    return (
      <div>
        <h3 className="vn-no-print font-bold text-[#0B4A36]">
          {p.templatesTitle}
        </h3>
        <div className="vn-no-print mt-4 grid gap-4 lg:grid-cols-2">
          {(['vehicle', 'gear', 'hr', 'operations'] as TemplateGroup[]).map(
            (g) => (
              <div key={g} className={card}>
                <h4 className="font-bold text-[#0B4A36]">
                  {p.templateGroups[g]} (
                  {fmt(TEMPLATES.filter((x) => x.group === g).length, lang)})
                </h4>
                <ul className="mt-2 space-y-1.5">
                  {TEMPLATES.filter((x) => x.group === g).map((tpl) => (
                    <li key={tpl.id}>
                      <button
                        type="button"
                        onClick={() => setTemplateId(tpl.id)}
                        aria-pressed={templateId === tpl.id}
                        className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm font-semibold ${
                          templateId === tpl.id
                            ? 'bg-[#00261A] text-[#F8F6EE]'
                            : 'bg-white text-[#0C1F18] ring-1 ring-[#E1E8E4] hover:bg-[#EEF5F1]'
                        }`}
                      >
                        <FileText className="size-4 shrink-0" aria-hidden />
                        <span className="flex-1">
                          {lang === 'ar' ? tpl.ar : tpl.en}
                        </span>
                        {generated[tpl.id] && (
                          <span className="text-[11px] opacity-70">
                            {generated[tpl.id]}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ),
          )}
        </div>

        <h4 className="vn-no-print mt-6 font-bold text-[#0B4A36]">
          {p.preview}: {lang === 'ar' ? selected.ar : selected.en}
        </h4>
        <div
          className={`mt-3 rounded-2xl border border-[#E1E8E4] bg-white p-5 ${
            props.printTarget === 'template'
              ? 'vn-print-area'
              : 'vn-print-suppress'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#E8B04B] pb-4">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/vivantia-nova-mark.png"
                alt="VIVANTIA NOVA"
                className="h-12 w-14 rounded-lg object-cover"
              />
              <div>
                <p className="font-extrabold tracking-[0.2em] text-[#0B4A36]">
                  VIVANTIA NOVA
                </p>
                <p className="text-sm text-[#47554e]">
                  {t.brand} · {t.demo}
                </p>
                <p className="text-xs text-[#6B7C74]">
                  {p.crRequired} · {p.vatRequired}
                </p>
              </div>
            </div>
            <div className="text-sm">
              <p>
                <strong>{p.docNumber}:</strong> {docNo}
              </p>
              <p>
                {p.generatedBy}: {p.roles[role]}
              </p>
              <p>{todayIso()}</p>
            </div>
          </div>
          <h5 className="mt-4 text-lg font-extrabold text-[#0B4A36]">
            {selected.id === 'pay_slip'
              ? p.payslip
              : lang === 'ar'
                ? selected.ar
                : selected.en}
          </h5>
          <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label={t.driver}
              value={`${lang === 'ar' ? driver.nameAr : driver.nameEn} · ${driver.code}`}
            />
            <Field
              label={p.fullIqama}
              value={maskIqama(extras.iqamaFullDemo, role)}
              ltr
            />
            <Field
              label={t.category}
              value={
                driver.category === 'sponsored_t1'
                  ? t.t1
                  : driver.category === 'sponsored_t2'
                    ? t.t2
                    : t.freelancer
              }
            />
            <Field label={t.platform} value={t.platforms[driver.platform]} />
            <Field
              label={t.vehicle}
              value={`${driver.vehiclePlate ?? '—'} · ${driver.vehicleModel ?? '—'}`}
            />
            <Field label={t.phone} value={driver.phone} ltr />
            {selected.id === 'pay_slip' && seeSalary && (
              <>
                <Field
                  label={t.base}
                  value={`${fmt(payroll.baseAmount, lang)} ${t.sar}`}
                />
                <Field
                  label={t.totalDeductions}
                  value={`${fmt(payroll.totalDeductions, lang)} ${t.sar}`}
                />
                <Field
                  label={t.net}
                  value={`${fmt(payroll.netPayroll, lang)} ${t.sar}`}
                />
                <Field
                  label={p.iban}
                  value={maskIban(extras.ibanDemo, role)}
                  ltr
                />
              </>
            )}
          </dl>
          <div className="mt-6 grid grid-cols-3 gap-4 text-center text-xs text-[#6B7C74]">
            {[t.driver, t.supervisor, p.roles.admin].map((s) => (
              <div key={s} className="border-t border-[#E1E8E4] pt-2">
                {s}
              </div>
            ))}
          </div>
        </div>
        <div className="vn-no-print mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canPrintTemplate(selected)}
            className={btnGold}
            onClick={() => {
              setGenerated((prev) => ({ ...prev, [selected.id]: docNo }));
              props.onAudit(
                'template_printed',
                'templates',
                `طباعة قالب ${selected.ar} ${docNo} للسائق ${driver.code}`,
                `Printed template ${selected.en} ${docNo} for ${driver.code}`,
              );
              props.onPrint('template');
            }}
          >
            <Printer className="size-4" aria-hidden /> {p.print}:{' '}
            {lang === 'ar' ? selected.ar : selected.en}
          </button>
          <button
            type="button"
            className={btnEmerald}
            onClick={() => props.onPrint('card')}
          >
            <Printer className="size-4" aria-hidden /> {p.print}: {p.driverCard}
          </button>
          {!canPrintTemplate(selected) && (
            <span className="flex items-center text-xs text-[#6B7C74]">
              {p.restricted}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'analytics') {
    const payrollSeries = [
      ...[...driver.payrollHistory]
        .reverse()
        .map((h) => ({ period: h.period, value: h.net })),
      { period: '2026-12', value: props.basePayroll.netPayroll },
    ];
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div className={card}>
            <p className="text-xs text-[#6B7C74]">{p.health}</p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B4A36]">
              {fmt(scores.health, lang)}
            </p>
            <ScoreBar value={scores.health} />
          </div>
          <div className={card}>
            <p className="text-xs text-[#6B7C74]">{p.completeness}</p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B4A36]">
              {fmt(scores.completeness.score, lang)}%
            </p>
            <ScoreBar value={scores.completeness.score} />
          </div>
          <div className={card}>
            <p className="text-xs text-[#6B7C74]">{p.risk}</p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B4A36]">
              {p.riskLevels[scores.risk.level]}
            </p>
            <ScoreBar
              value={scores.risk.points}
              danger={scores.risk.points >= 35}
            />
          </div>
          <div className={card}>
            <p className="text-xs text-[#6B7C74]">{p.missingItems}</p>
            <p className="mt-1 text-sm font-semibold">
              {scores.completeness.missing.length
                ? scores.completeness.missing
                    .map((s) => p.sections[s])
                    .join(' · ')
                : p.no}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Bars
            title={p.ordersTrend}
            lang={lang}
            data={extras.trend.map((x) => ({
              period: x.period,
              value: x.orders,
            }))}
          />
          <Bars
            title={p.attendanceTrend}
            lang={lang}
            data={extras.trend.map((x) => ({
              period: x.period,
              value: x.attendance,
            }))}
            max={100}
          />
          <Bars
            title={p.violationsTrend}
            lang={lang}
            data={extras.trend.map((x) => ({
              period: x.period,
              value: x.violations,
            }))}
          />
          {seeSalary ? (
            <Bars
              title={p.payrollTrend}
              lang={lang}
              data={payrollSeries}
              gold
            />
          ) : (
            <div className={card}>
              <h4 className="font-bold text-[#0B4A36]">{p.payrollTrend}</h4>
              <div className="mt-3">
                <Restricted lang={lang} />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className={card}>
            <h4 className="font-bold text-[#0B4A36]">{p.riskBreakdown}</h4>
            {scores.risk.factors.length ? (
              <ul className="mt-2 space-y-2 text-sm">
                {scores.risk.factors.map((f) => (
                  <li
                    key={f.key}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-[#E1E8E4]"
                  >
                    <span>{p.riskFactors[f.key]}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${f.impact === 'high' ? 'bg-red-100 text-red-900' : f.impact === 'medium' ? 'bg-amber-100 text-amber-900' : 'bg-[#EEF5F1] text-[#0B4A36]'}`}
                    >
                      {f.impact} · +{fmt(f.points, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm">{t.nothingUrgent}</p>
            )}
            <h4 className="mt-4 font-bold text-[#0B4A36]">{p.completeness}</h4>
            <ul className="mt-2 space-y-2 text-sm">
              {scores.completeness.sections.map((s) => (
                <li key={s.section}>
                  <span className="flex justify-between">
                    <span>
                      {p.sections[s.section]} ({fmt(s.weight, lang)}%)
                    </span>
                    <strong>{fmt(Math.round(s.fraction * 100), lang)}%</strong>
                  </span>
                  <ScoreBar value={s.fraction * 100} />
                </li>
              ))}
            </ul>
          </div>
          <div className={card}>
            <h4 className="font-bold text-[#0B4A36]">{p.expiryTimeline}</h4>
            <ul className="mt-2 space-y-2 text-sm">
              {driver.documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-[#E1E8E4]"
                >
                  <span className="font-semibold">
                    {lang === 'ar' ? doc.nameAr : doc.nameEn}
                  </span>
                  {doc.expiryInDays !== null ? (
                    <ExpiryBadge days={doc.expiryInDays} lang={lang} />
                  ) : (
                    <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-900">
                      {t.missing}
                    </span>
                  )}
                  <span className="text-xs text-[#6B7C74]">
                    {doc.expiryInDays === null
                      ? '—'
                      : expiryDate(doc.expiryInDays)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return <Empty lang={lang} />;
}

function MoneyRow({
  label,
  value,
  lang,
  plus = false,
  bold = false,
}: {
  label: string;
  value: number;
  lang: Lang;
  plus?: boolean;
  bold?: boolean;
}) {
  const t = L[lang];
  return (
    <div
      className={`flex justify-between border-b border-[#E1E8E4] pb-2 ${bold ? 'font-bold' : ''}`}
    >
      <dt>{label}</dt>
      <dd
        className={
          value < 0
            ? 'font-semibold text-red-700'
            : 'font-semibold text-[#0B4A36]'
        }
      >
        {plus && value > 0 ? '+' : ''}
        {fmt(value, lang)} {t.sar}
      </dd>
    </div>
  );
}

function Bars({
  title,
  data,
  lang,
  max,
  gold = false,
}: {
  title: string;
  data: { period: string; value: number }[];
  lang: Lang;
  max?: number;
  gold?: boolean;
}) {
  const peak = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <div className={card}>
      <h4 className="font-bold text-[#0B4A36]">{title}</h4>
      <div className="mt-3 flex h-36 items-end gap-3" dir="ltr">
        {data.map((d) => (
          <div
            key={d.period}
            className="flex flex-1 flex-col items-center gap-1"
          >
            <span className="text-xs font-bold text-[#0B4A36]">
              {fmt(d.value, lang)}
            </span>
            <div
              className={`w-full max-w-14 rounded-t-xl ${gold ? 'bg-[#E8B04B]' : 'bg-[#0B4A36]'}`}
              style={{ height: `${Math.max(4, (d.value / peak) * 96)}px` }}
              title={`${d.period}: ${d.value}`}
            />
            <span className="text-[11px] text-[#6B7C74]">{d.period}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

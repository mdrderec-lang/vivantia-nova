'use client';

/**
 * VIVANTIA NOVA — Phase 10 driver self-service mobile view (demo).
 * Mobile-first, bottom navigation, large touch targets, Arabic RTL
 * default + EN toggle, emerald/gold brand, dark/light via the portal's
 * data-vn-theme overrides. The component receives ONLY the signed-in
 * driver's records (selectors in lib/drivers/driver-self.ts) — no other
 * drivers, no fleet/finance totals, no settings/audit/expense approval.
 * Demo auth only; production needs Supabase Auth + RLS isolation.
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Car,
  CheckCircle2,
  FileText,
  Home,
  LogIn,
  LogOut,
  Printer,
  ShieldAlert,
  Smartphone,
  UserRound,
  Wallet,
} from 'lucide-react';

import type { PortalAlert } from '~/lib/drivers/alerts-audit-print';
import {
  driverExtras,
  expiryDate,
  type DemoDriver,
} from '~/lib/drivers/demo-data';
import {
  estimateOwnPay,
  isPlausiblePhone,
  latestOwnPayslip,
  maskOwnIban,
  maskOwnIqama,
  targetFor,
  targetProgress,
  todayCheckState,
  type CheckAction,
  type DriverRequest,
} from '~/lib/drivers/driver-self';
import {
  monthOf,
  summarizeAttendance,
  todayIso,
  warningLevel,
  type AttendanceRecord,
  type AttendanceStatus,
  type DemoVehicle,
  type ViolationRecord,
} from '~/lib/drivers/operations';
import { payrollRuleFor, type PortalSettings } from '~/lib/drivers/overview';
import { calculateDriverPayroll } from '~/lib/drivers/payroll-engine';
import { buildPayslip, type PayrollRun } from '~/lib/drivers/payroll-runs';

import { fmt, L, P2, P10, type Lang } from './labels';

export interface DriverSelfProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  theme: 'dark' | 'light';
  driver: DemoDriver;
  vehicle: DemoVehicle | null;
  attendance: AttendanceRecord[];
  violations: ViolationRecord[];
  runs: PayrollRun[];
  settings: PortalSettings;
  alerts: PortalAlert[];
  requests: DriverRequest[];
  onCheck: (action: CheckAction) => void;
  onRenewalRequest: (
    documentId: string,
    nameAr: string,
    nameEn: string,
  ) => void;
  onContactRequest: (phone: string) => void;
  onPrintPayslip: () => void;
  onSignOut: () => void;
}

type Tab = 'home' | 'pay' | 'attendance' | 'documents' | 'account';

const card =
  'rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';
const btnGold =
  'flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#E8B04B] px-4 py-3 text-base font-extrabold text-[#00261A] hover:bg-[#f0c169] disabled:cursor-not-allowed disabled:opacity-50';
const btnGreen =
  'flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0B4A36] px-4 py-3 text-base font-extrabold text-[#F8F6EE] hover:bg-[#0E5B43] disabled:cursor-not-allowed disabled:opacity-50';
const btnOutline =
  'flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-50';

const STATUS_CELL: Record<AttendanceStatus, string> = {
  present: 'bg-[#0B4A36] text-[#F8F6EE]',
  late: 'bg-[#E8B04B] text-[#00261A]',
  absent: 'bg-red-700 text-white',
  sick_leave: 'bg-[#EEF5F1] text-[#0B4A36]',
  annual_leave: 'bg-[#EEF5F1] text-[#0B4A36]',
  holiday: 'bg-[#F1F5F2] text-[#6B7C74]',
};

function expiryBadge(days: number | null, lang: Lang) {
  const t = L[lang];
  if (days === null)
    return (
      <span className="rounded-full bg-[#FEF8E6] px-2 py-0.5 text-xs font-bold text-[#5c430f]">
        {t.missing}
      </span>
    );
  if (days < 0)
    return (
      <span className="rounded-full bg-red-700 px-2 py-0.5 text-xs font-bold text-white">
        {t.expired} · {fmt(-days, lang)} {t.daysLeft}
      </span>
    );
  if (days <= 30)
    return (
      <span className="rounded-full bg-[#E8B04B] px-2 py-0.5 text-xs font-bold text-[#00261A]">
        {fmt(days, lang)} {t.daysLeft}
      </span>
    );
  return (
    <span className="rounded-full bg-[#EEF5F1] px-2 py-0.5 text-xs font-bold text-[#0B4A36]">
      {t.valid} · {fmt(days, lang)} {t.daysLeft}
    </span>
  );
}

export function DriverSelfService(props: DriverSelfProps) {
  const { lang, driver } = props;
  const t = L[lang];
  const p = P10[lang];
  const [tab, setTab] = useState<Tab>('home');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const today = todayIso();
  const month = monthOf(today);
  const rule = payrollRuleFor(
    props.settings,
    driver.category,
    driver.freelancerRule,
  );
  const estimate = useMemo(
    () => estimateOwnPay(driver, rule, calculateDriverPayroll),
    // rule is derived from settings; recompute when settings/driver change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [driver, props.settings],
  );
  const progress = targetProgress(
    driver.ordersThisMonth,
    targetFor(driver.category, rule, driver.freelancerRule),
  );
  const payslip = useMemo(
    () => latestOwnPayslip(props.runs, driver.id, buildPayslip),
    [props.runs, driver.id],
  );
  const checkState = todayCheckState(props.attendance, driver.id, today);
  const todayRecord = props.attendance.find((r) => r.date === today);
  const summary = summarizeAttendance(props.attendance, driver.id, month);
  const extras = driverExtras(driver);
  const name = lang === 'ar' ? driver.nameAr : driver.nameEn;
  const categoryLabel =
    driver.category === 'sponsored_t1'
      ? t.t1
      : driver.category === 'sponsored_t2'
        ? t.t2
        : t.freelancer;

  const tabs: { id: Tab; label: string; icon: typeof Home; badge?: number }[] =
    [
      { id: 'home', label: p.tabs.home, icon: Home },
      { id: 'pay', label: p.tabs.pay, icon: Wallet },
      { id: 'attendance', label: p.tabs.attendance, icon: CalendarCheck },
      { id: 'documents', label: p.tabs.documents, icon: FileText },
      {
        id: 'account',
        label: p.tabs.account,
        icon: UserRound,
        badge: props.alerts.length || undefined,
      },
    ];

  const lineLabel = (key: string, detail: string) => {
    if (key === 'base') return t.base;
    if (key === 'orders_bonus') return t.bonus;
    if (key === 'orders_deduction') return t.ordersDeduction;
    if (key === 'package_deduction') return t.packageDeduction;
    if (key === 'per_order')
      return lang === 'ar' ? 'أجر بالطلب' : 'Per-order pay';
    if (key.startsWith('deduction_'))
      return lang === 'ar'
        ? `خصم معتمد — ${detail}`
        : `Approved deduction — ${detail}`;
    return detail;
  };

  const calendar = useMemo(() => {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const days = new Date(y, m, 0).getDate();
    const firstDow = new Date(y, m - 1, 1).getDay();
    const byDate = new Map(props.attendance.map((r) => [r.date, r]));
    return { days, firstDow, byDate };
  }, [month, props.attendance]);

  const openRenewalFor = (docId: string) =>
    props.requests.some(
      (r) =>
        r.kind === 'document_renewal' &&
        r.documentId === docId &&
        r.status === 'open',
    );

  return (
    <div
      dir={t.dir}
      lang={lang}
      data-vn-theme={props.theme}
      data-testid="driver-self-service"
      className="vn-portal min-h-screen bg-[#F1F5F2] text-[#0C1F18]"
    >
      {/* Header */}
      <header className="vn-no-print sticky top-0 z-20 border-b border-[#E1E8E4] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/vivantia-nova-mark.png"
            alt="VIVANTIA NOVA"
            className="h-11 w-12 rounded-lg object-cover max-[420px]:hidden"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-extrabold text-[#0B4A36]">
              {p.selfService}
            </h1>
            <p className="truncate text-xs text-[#6B7C74]">
              {t.brand} · {t.demo}
            </p>
          </div>
          <span className="rounded-full bg-[#E8B04B] px-2.5 py-1 text-xs font-extrabold text-[#00261A] max-[420px]:hidden">
            {t.demo}
          </span>
          <div
            className="flex overflow-hidden rounded-xl border border-[#0B4A36] text-sm font-bold"
            role="group"
            aria-label="Language / اللغة"
          >
            {(['ar', 'en'] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => props.onLangChange(l)}
                aria-pressed={lang === l}
                className={
                  lang === l
                    ? 'min-h-11 bg-[#0B4A36] px-3 py-2 text-[#F8F6EE]'
                    : 'min-h-11 bg-white px-3 py-2 text-[#0B4A36]'
                }
              >
                {l === 'ar' ? 'عربي' : 'EN'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={props.onSignOut}
            aria-label={P2[lang].signOut}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0B4A36] bg-white px-3 py-2 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
          >
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">{P2[lang].signOut}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-28 pt-4 sm:px-6">
        <div
          role="alert"
          className="vn-no-print flex items-start gap-3 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm text-[#5c430f]"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p>
            <strong>{t.demo}.</strong> {p.driverDemoNote} {p.onlyMine}
          </p>
        </div>

        {notice && (
          <div
            role="status"
            data-testid="driver-notice"
            className="vn-no-print flex items-start gap-2 rounded-2xl border border-[#0B4A36] bg-[#EEF5F1] px-4 py-3 text-sm font-semibold text-[#0B4A36]"
          >
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
            {notice}
          </div>
        )}

        {tab === 'home' && (
          <>
            {/* Identity card */}
            <section
              data-testid="driver-identity"
              className="vn-identity rounded-2xl p-5 text-[#F8F6EE] shadow-sm ring-1 ring-[#E8B04B]/50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-wide text-[#E8B04B]">
                    {p.identityCard} · {t.demo}
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold leading-snug">
                    {p.hello}، {name}
                  </h2>
                  <p className="mt-1 text-sm text-[#A4B3AB]" dir="ltr">
                    {driver.code}
                  </p>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/vivantia-nova-mark.png"
                  alt=""
                  className="h-14 w-16 shrink-0 rounded-xl object-cover ring-1 ring-[#E8B04B]/60"
                />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-[#A4B3AB]">{t.category}</dt>
                  <dd className="font-bold">{categoryLabel}</dd>
                </div>
                <div>
                  <dt className="text-[#A4B3AB]">{t.platform}</dt>
                  <dd className="font-bold">{t.platforms[driver.platform]}</dd>
                </div>
                <div>
                  <dt className="text-[#A4B3AB]">{p.iqama}</dt>
                  <dd className="font-bold" dir="ltr">
                    {maskOwnIqama(driver.iqamaMasked)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#A4B3AB]">{p.iban}</dt>
                  <dd className="font-bold" dir="ltr">
                    {maskOwnIban(extras.ibanDemo)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#A4B3AB]">{t.city}</dt>
                  <dd className="font-bold">
                    {lang === 'ar' ? driver.cityAr : driver.cityEn}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#A4B3AB]">{t.supervisor}</dt>
                  <dd className="font-bold">
                    {lang === 'ar' ? driver.supervisorAr : driver.supervisorEn}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Check-in/out */}
            <section
              className={`${card} vn-no-print`}
              data-testid="driver-checkin"
            >
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <CalendarCheck className="size-5" aria-hidden /> {t.attendance}{' '}
                · <span dir="ltr">{today}</span>
              </h2>
              <p
                className="mt-2 text-sm text-[#47554e]"
                data-testid="check-state"
              >
                {checkState === 'on_leave'
                  ? p.onLeaveToday
                  : checkState === 'checked_in'
                    ? `${p.checkedInAt}: ${todayRecord?.checkIn ?? ''}`
                    : checkState === 'checked_out'
                      ? `${p.checkedInAt}: ${todayRecord?.checkIn ?? ''} · ${p.checkedOutAt}: ${todayRecord?.checkOut ?? ''}`
                      : p.notCheckedIn}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  data-action="check-in"
                  disabled={checkState !== 'not_checked_in'}
                  onClick={() => props.onCheck('check_in')}
                  className={btnGreen}
                >
                  <LogIn className="size-5" aria-hidden /> {p.checkIn}
                </button>
                <button
                  type="button"
                  data-action="check-out"
                  disabled={checkState !== 'checked_in'}
                  onClick={() => props.onCheck('check_out')}
                  className={btnGold}
                >
                  <LogOut className="size-5" aria-hidden /> {p.checkOut}
                </button>
              </div>
              <p className="mt-2 text-xs text-[#6B7C74]">{p.checkDemoNote}</p>
            </section>

            {/* Orders / target */}
            <section className={card} data-testid="driver-orders">
              <h2 className="text-lg font-extrabold text-[#0B4A36]">
                {p.ordersTarget}
              </h2>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-3xl font-extrabold text-[#0C1F18]">
                  {fmt(progress.orders, lang)}{' '}
                  <span className="text-sm font-bold text-[#6B7C74]">
                    {p.orders}
                  </span>
                </p>
                {progress.target !== null && (
                  <p className="text-sm font-bold text-[#0B4A36]">
                    {p.target}: {fmt(progress.target, lang)}
                  </p>
                )}
              </div>
              {progress.percent !== null ? (
                <>
                  <div
                    className="mt-3 h-4 overflow-hidden rounded-full bg-[#EEF5F1]"
                    role="progressbar"
                    aria-valuenow={progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-[#E8B04B]"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#47554e]">
                    {fmt(progress.percent, lang)}% ·{' '}
                    {progress.reached
                      ? p.targetReached
                      : `${p.remaining}: ${fmt(progress.remaining ?? 0, lang)} ${p.orders}`}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-[#6B7C74]">{p.noTarget}</p>
              )}
            </section>

            {/* Estimated net summary */}
            <section className={card} data-testid="driver-estimate-summary">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <Wallet className="size-5" aria-hidden /> {p.estimatedNet}
              </h2>
              <p className="mt-2 text-3xl font-extrabold text-[#0C1F18]">
                {fmt(estimate.netPayroll, lang)}{' '}
                <span className="text-sm font-bold text-[#6B7C74]">
                  {t.sar}
                </span>
              </p>
              <button
                type="button"
                onClick={() => setTab('pay')}
                className={`${btnOutline} vn-no-print mt-3 w-full`}
              >
                {p.breakdown} · {p.latestPayslip}
              </button>
            </section>

            {/* Vehicle + alerts summary */}
            <section className={card}>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <Car className="size-5" aria-hidden /> {p.vehicleTitle}
              </h2>
              {props.vehicle ? (
                <p className="mt-2 text-sm font-semibold text-[#47554e]">
                  {props.vehicle.make} {props.vehicle.model}{' '}
                  {props.vehicle.year} ·{' '}
                  {lang === 'ar'
                    ? props.vehicle.plateAr
                    : props.vehicle.plateEn}
                </p>
              ) : (
                <p className="mt-2 text-sm text-[#6B7C74]">{p.noVehicle}</p>
              )}
              <button
                type="button"
                onClick={() => setTab('account')}
                className={`${btnOutline} vn-no-print mt-3 w-full`}
              >
                <Bell className="size-4" aria-hidden /> {p.notificationsTitle} (
                {fmt(props.alerts.length, lang)})
              </button>
            </section>
          </>
        )}

        {tab === 'pay' && (
          <>
            <section className={card} data-testid="driver-estimate">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <Wallet className="size-5" aria-hidden /> {p.estimatedNet}
              </h2>
              <p className="mt-2 text-3xl font-extrabold">
                {fmt(estimate.netPayroll, lang)}{' '}
                <span className="text-sm font-bold text-[#6B7C74]">
                  {t.sar}
                </span>
              </p>
              <h3 className="mt-4 text-sm font-extrabold text-[#0B4A36]">
                {p.breakdown}
              </h3>
              <ul className="mt-2 divide-y divide-[#E1E8E4] text-sm">
                {estimate.lines.map((line) => (
                  <li
                    key={line.key}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <span className="font-semibold text-[#47554e]">
                      {lineLabel(line.key, line.detail)}
                    </span>
                    <span
                      className={`font-extrabold ${line.amount < 0 ? 'text-red-700' : 'text-[#0B4A36]'}`}
                      dir="ltr"
                    >
                      {line.amount < 0 ? '−' : '+'}
                      {fmt(Math.abs(line.amount), lang)} {t.sar}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between gap-3 py-2.5 font-extrabold">
                  <span>{t.net}</span>
                  <span>
                    {fmt(estimate.netPayroll, lang)} {t.sar}
                  </span>
                </li>
              </ul>
              {estimate.advisoryDeductions.length > 0 && (
                <p className="mt-3 rounded-xl bg-[#FEF8E6] px-3 py-2 text-sm font-semibold text-[#5c430f]">
                  {t.advisory}:{' '}
                  {fmt(
                    estimate.advisoryDeductions.reduce(
                      (s, d) => s + d.amount,
                      0,
                    ),
                    lang,
                  )}{' '}
                  {t.sar}
                </p>
              )}
              <p className="mt-3 text-xs text-[#6B7C74]">{p.estimateNote}</p>
            </section>

            <section className={card} data-testid="driver-payslip">
              <div className="vn-no-print flex flex-wrap items-center gap-3">
                <h2 className="flex-1 text-lg font-extrabold text-[#0B4A36]">
                  {p.latestPayslip}
                </h2>
                {payslip && (
                  <button
                    type="button"
                    data-action="print-payslip"
                    onClick={() => {
                      props.onPrintPayslip();
                      window.print();
                    }}
                    className={btnOutline}
                  >
                    <Printer className="size-4" aria-hidden /> {p.printPayslip}
                  </button>
                )}
              </div>
              {!payslip ? (
                <p className="mt-2 text-sm text-[#6B7C74]">{p.noPayslip}</p>
              ) : (
                <div className="vn-print-area mt-3 rounded-2xl border border-[#E1E8E4] p-4">
                  <div className="flex items-start justify-between gap-3 border-b border-[#E8B04B] pb-3">
                    <div>
                      <p className="font-extrabold text-[#0B4A36]">
                        VIVANTIA NOVA · {p.latestPayslip}
                      </p>
                      <p className="text-xs text-[#6B7C74]" dir="ltr">
                        {payslip.payslip.docNumber}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#E8B04B] px-2.5 py-1 text-xs font-extrabold text-[#00261A]">
                      {t.demo}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-[#6B7C74]">{t.driver}</dt>
                      <dd className="font-bold">{name}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7C74]">{p.period}</dt>
                      <dd className="font-bold" dir="ltr">
                        {payslip.period} · {p.payslipStatus[payslip.runStatus]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7C74]">{p.iqama}</dt>
                      <dd className="font-bold" dir="ltr">
                        {payslip.payslip.iqamaMasked}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7C74]">{p.iban}</dt>
                      <dd className="font-bold" dir="ltr">
                        {payslip.payslip.ibanMasked}
                      </dd>
                    </div>
                  </dl>
                  <h3 className="mt-4 text-sm font-extrabold text-[#0B4A36]">
                    {p.earnings}
                  </h3>
                  <ul className="divide-y divide-[#E1E8E4] text-sm">
                    {payslip.payslip.earnings.map((l) => (
                      <li
                        key={l.key}
                        className="flex justify-between gap-3 py-2"
                      >
                        <span>{lang === 'ar' ? l.labelAr : l.labelEn}</span>
                        <span className="font-bold">
                          {fmt(l.amount, lang)} {t.sar}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-3 py-2 font-extrabold">
                      <span>{p.totalEarnings}</span>
                      <span>
                        {fmt(payslip.payslip.totalEarnings, lang)} {t.sar}
                      </span>
                    </li>
                  </ul>
                  <h3 className="mt-4 text-sm font-extrabold text-[#0B4A36]">
                    {p.deductions}
                  </h3>
                  <ul className="divide-y divide-[#E1E8E4] text-sm">
                    {payslip.payslip.deductions.length === 0 && (
                      <li className="py-2 text-[#6B7C74]">—</li>
                    )}
                    {payslip.payslip.deductions.map((l) => (
                      <li
                        key={l.key}
                        className="flex justify-between gap-3 py-2"
                      >
                        <span>{lang === 'ar' ? l.labelAr : l.labelEn}</span>
                        <span className="font-bold text-red-700">
                          −{fmt(l.amount, lang)} {t.sar}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-3 py-2 font-extrabold">
                      <span>{p.totalDeductions}</span>
                      <span>
                        {fmt(payslip.payslip.totalDeductions, lang)} {t.sar}
                      </span>
                    </li>
                  </ul>
                  <p className="mt-4 flex justify-between rounded-xl bg-[#EEF5F1] px-3 py-3 text-base font-extrabold text-[#0B4A36]">
                    <span>{p.netPayable}</span>
                    <span data-testid="payslip-net">
                      {fmt(payslip.payslip.netPayable, lang)} {t.sar}
                    </span>
                  </p>
                  <p className="mt-3 text-xs font-semibold text-[#5c430f]">
                    {p.required}: {p.companyPlaceholders} (CR / VAT /{' '}
                    {lang === 'ar' ? 'العنوان / التواصل' : 'address / contact'})
                  </p>
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'attendance' && (
          <>
            <section className={card} data-testid="driver-attendance">
              <h2 className="text-lg font-extrabold text-[#0B4A36]">
                {p.attendanceCalendar} · <span dir="ltr">{month}</span>
              </h2>
              <div className="mt-3 grid grid-cols-7 gap-1.5" dir="ltr">
                {Array.from({ length: calendar.firstDow }).map((_, i) => (
                  <span key={`blank-${i}`} />
                ))}
                {Array.from({ length: calendar.days }).map((_, i) => {
                  const day = i + 1;
                  const date = `${month}-${String(day).padStart(2, '0')}`;
                  const rec = calendar.byDate.get(date);
                  return (
                    <span
                      key={date}
                      title={rec ? `${date} ${rec.status}` : date}
                      className={`flex aspect-square items-center justify-center rounded-lg text-xs font-bold ${
                        rec
                          ? STATUS_CELL[rec.status]
                          : 'bg-[#F1F5F2] text-[#6B7C74]'
                      } ${date === today ? 'ring-2 ring-[#E8B04B]' : ''}`}
                    >
                      {day}
                    </span>
                  );
                })}
              </div>
              <h3 className="mt-4 text-sm font-extrabold text-[#0B4A36]">
                {p.attendanceSummary}
              </h3>
              <dl className="mt-2 grid grid-cols-3 gap-3 text-center text-sm sm:grid-cols-5">
                {[
                  [p.present, summary.present + summary.late],
                  [p.absent, summary.absent],
                  [p.late, summary.late],
                  [p.leave, summary.sick + summary.annual],
                  [p.rate, `${fmt(summary.rate, lang)}%`],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl bg-[#EEF5F1] px-2 py-3"
                  >
                    <dd className="text-lg font-extrabold text-[#0B4A36]">
                      {typeof value === 'number' ? fmt(value, lang) : value}
                    </dd>
                    <dt className="text-xs font-semibold text-[#47554e]">
                      {label}
                    </dt>
                  </div>
                ))}
              </dl>
            </section>

            <section className={card} data-testid="driver-violations">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <ShieldAlert className="size-5" aria-hidden />{' '}
                {p.violationsTitle}
              </h2>
              {props.violations.length === 0 ? (
                <p className="mt-2 text-sm text-[#6B7C74]">{p.noViolations}</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#E1E8E4]">
                  {props.violations.map((v, idx) => {
                    const prior = props.violations
                      .slice(idx + 1)
                      .filter((x) => x.status !== 'rejected').length;
                    return (
                      <li key={v.id} className="py-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold">
                            {lang === 'ar' ? v.noteAr : v.noteEn}
                          </span>
                          <span className="font-extrabold text-red-700">
                            {fmt(v.amount, lang)} {t.sar}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#6B7C74]">
                          <span dir="ltr">{v.date}</span> · {p.warningLevel}{' '}
                          {fmt(warningLevel(prior), lang)} · {v.status}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}

        {tab === 'documents' && (
          <>
            <section className={card} data-testid="driver-vehicle">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <Car className="size-5" aria-hidden /> {p.vehicleTitle}
              </h2>
              {!props.vehicle ? (
                <p className="mt-2 text-sm text-[#6B7C74]">{p.noVehicle}</p>
              ) : (
                <>
                  <p className="mt-2 text-base font-extrabold">
                    {props.vehicle.make} {props.vehicle.model}{' '}
                    {props.vehicle.year}
                  </p>
                  <p className="text-sm font-semibold text-[#47554e]">
                    {lang === 'ar'
                      ? props.vehicle.plateAr
                      : props.vehicle.plateEn}{' '}
                    ·{' '}
                    {lang === 'ar'
                      ? props.vehicle.colorAr
                      : props.vehicle.colorEn}
                  </p>
                  <ul className="mt-3 divide-y divide-[#E1E8E4] text-sm">
                    {(
                      [
                        [p.insurance, props.vehicle.insuranceExpiryInDays],
                        [p.inspection, props.vehicle.inspectionExpiryInDays],
                        [
                          p.registration,
                          props.vehicle.registrationExpiryInDays,
                        ],
                      ] as [string, number][]
                    ).map(([label, days]) => (
                      <li
                        key={label}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <span className="font-semibold">
                          {label} · <span dir="ltr">{expiryDate(days)}</span>
                        </span>
                        {expiryBadge(days, lang)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className={card} data-testid="driver-documents">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <FileText className="size-5" aria-hidden /> {p.documentsTitle}
              </h2>
              <ul className="mt-3 divide-y divide-[#E1E8E4]">
                {driver.documents.map((doc) => {
                  const urgent =
                    doc.expiryInDays === null || doc.expiryInDays <= 60;
                  return (
                    <li key={doc.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          {lang === 'ar' ? doc.nameAr : doc.nameEn}
                          {urgent && (
                            <span className="ms-2 rounded-full bg-[#FEF8E6] px-2 py-0.5 text-xs font-bold text-[#5c430f]">
                              {p.expiryAlert}
                            </span>
                          )}
                        </span>
                        {expiryBadge(doc.expiryInDays, lang)}
                      </div>
                      <p className="mt-1 text-xs text-[#6B7C74]">
                        {doc.expiryInDays !== null && (
                          <span dir="ltr">{expiryDate(doc.expiryInDays)}</span>
                        )}
                      </p>
                      <button
                        type="button"
                        data-action={`renew-${doc.id}`}
                        disabled={openRenewalFor(doc.id)}
                        onClick={() => {
                          props.onRenewalRequest(
                            doc.id,
                            doc.nameAr,
                            doc.nameEn,
                          );
                          setNotice(p.renewalSent);
                        }}
                        className={`${btnOutline} vn-no-print mt-2 w-full sm:w-auto`}
                      >
                        {openRenewalFor(doc.id)
                          ? p.requestOpen
                          : p.requestRenewal}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}

        {tab === 'account' && (
          <>
            <section className={card} data-testid="driver-notifications">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <Bell className="size-5" aria-hidden /> {p.notificationsTitle} (
                {fmt(props.alerts.length, lang)})
              </h2>
              {props.alerts.length === 0 ? (
                <p className="mt-2 text-sm text-[#6B7C74]">
                  {p.noNotifications}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {props.alerts.map((a) => (
                    <li
                      key={a.id}
                      className="rounded-xl border border-[#E1E8E4] bg-[#F1F5F2] px-3 py-3 text-sm"
                    >
                      <p className="font-bold">
                        {lang === 'ar' ? a.titleAr : a.titleEn}
                      </p>
                      <p className="mt-0.5 text-[#47554e]">
                        {lang === 'ar' ? a.detailAr : a.detailEn}
                        {a.amountSar !== null &&
                          ` · ${fmt(a.amountSar, lang)} ${t.sar}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={card} data-testid="driver-requests">
              <h2 className="text-lg font-extrabold text-[#0B4A36]">
                {p.myRequests}
              </h2>
              {props.requests.length === 0 ? (
                <p className="mt-2 text-sm text-[#6B7C74]">{p.noRequests}</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#E1E8E4] text-sm">
                  {props.requests.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                    >
                      <span className="font-semibold">
                        {lang === 'ar' ? r.titleAr : r.titleEn}
                        {r.detail && (
                          <span
                            className="block text-xs text-[#6B7C74]"
                            dir="ltr"
                          >
                            {r.detail}
                          </span>
                        )}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          r.status === 'open'
                            ? 'bg-[#E8B04B] text-[#00261A]'
                            : 'bg-[#EEF5F1] text-[#0B4A36]'
                        }`}
                      >
                        {r.status === 'open' ? p.requestOpen : p.requestDone}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              className={`${card} vn-no-print`}
              data-testid="driver-contact"
            >
              <h2 className="text-lg font-extrabold text-[#0B4A36]">
                {p.contactTitle}
              </h2>
              <p className="mt-1 text-sm text-[#47554e]">
                {t.phone}: <span dir="ltr">{driver.phone}</span>
              </p>
              <label className="mt-3 block text-sm font-semibold text-[#0B4A36]">
                {p.newPhone}
                <input
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05xxxxxxxx"
                  className="mt-1 min-h-12 w-full rounded-xl border border-[#E1E8E4] bg-white px-3 py-3 text-base outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
                />
              </label>
              {phoneError && (
                <p
                  role="alert"
                  className="mt-2 text-sm font-semibold text-red-700"
                >
                  {p.invalidPhone}
                </p>
              )}
              <button
                type="button"
                data-action="contact-request"
                className={`${btnGreen} mt-3 w-full`}
                onClick={() => {
                  if (!isPlausiblePhone(phone)) {
                    setPhoneError(true);
                    return;
                  }
                  setPhoneError(false);
                  props.onContactRequest(phone.trim());
                  setPhone('');
                  setNotice(p.contactSent);
                }}
              >
                {p.sendRequest}
              </button>
              <p className="mt-2 text-xs text-[#6B7C74]">{p.contactNote}</p>
            </section>

            <section className={`${card} vn-no-print`}>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
                <Smartphone className="size-5" aria-hidden /> {p.installApp}{' '}
                (PWA)
              </h2>
              <p className="mt-2 text-sm text-[#47554e]">{p.installNote}</p>
            </section>
          </>
        )}
      </main>

      {/* Bottom navigation (mobile-first; also used on desktop) */}
      <nav
        aria-label={p.selfService}
        className="vn-no-print fixed inset-x-0 bottom-0 z-20 border-t border-[#E8B04B]/40 bg-[#00261A] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {tabs.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              type="button"
              data-tab={id}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
              className={`relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-bold ${
                tab === id ? 'text-[#E8B04B]' : 'text-[#F8F6EE]'
              }`}
            >
              <Icon className="size-6" aria-hidden />
              <span className="max-w-full truncate">{label}</span>
              {badge !== undefined && (
                <span className="absolute end-2 top-1.5 rounded-full bg-[#E8B04B] px-1.5 py-0.5 text-[10px] font-extrabold text-[#00261A]">
                  {fmt(badge, lang)}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

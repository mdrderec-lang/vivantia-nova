'use client';

/**
 * Driver profile shell (Phase 2): identity card with RBAC masking, alert
 * banner, stat row, status actions, and the 15 Part 12 tabs (content in
 * profile-tabs.tsx). Demo data only.
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BadgeCheck,
  Lock,
  MapPin,
  Phone,
  Printer,
  RotateCcw,
  UserRound,
  UserX,
} from 'lucide-react';

import {
  driverExtras,
  expiryDate,
  type DemoDriver,
} from '~/lib/drivers/demo-data';
import type { AuditEntry } from '~/lib/drivers/demo-session';
import type { PortalSettings } from '~/lib/drivers/overview';
import type { PayrollRun } from '~/lib/drivers/payroll-runs';
import { can, maskIqama, type Role } from '~/lib/drivers/permissions';

import { fmt, L, P2, type Lang } from './labels';
import { Avatar, ExpiryBadge, payrollFor, StatusBadge } from './portal';
import {
  PROFILE_TABS,
  ProfileTabContent,
  type PrintTarget,
  type ProfileTab,
} from './profile-tabs';

export function DriverProfile({
  driver,
  lang,
  role,
  auditLog,
  onBack,
  onUpdateDriver,
  onAudit,
  payrollRuns,
  finance,
  settings,
}: {
  driver: DemoDriver;
  lang: Lang;
  role: Role;
  auditLog: AuditEntry[];
  onBack: () => void;
  onUpdateDriver: (driver: DemoDriver) => void;
  onAudit: (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
  payrollRuns: PayrollRun[];
  finance?: import('~/lib/drivers/finance').FinanceState;
  settings?: PortalSettings;
}) {
  const t = L[lang];
  const p = P2[lang];
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [orders, setOrders] = useState(driver.ordersThisMonth);
  const [printTarget, setPrintTarget] = useState<PrintTarget>('card');
  const payroll = useMemo(
    () => payrollFor(driver, orders, settings),
    [driver, orders, settings],
  );
  const basePayroll = useMemo(
    () => payrollFor(driver, driver.ordersThisMonth, settings),
    [driver, settings],
  );
  const extras = useMemo(() => driverExtras(driver), [driver]);
  const seeSalary = can(role, 'view_salary');

  const audit = (
    action: string,
    module: string,
    detailAr: string,
    detailEn: string,
  ) => onAudit(action, module, driver.id, detailAr, detailEn);

  const handlePrint = (target: PrintTarget) => {
    setPrintTarget(target);
    // Let React apply print-suppress classes before opening print dialog.
    setTimeout(() => window.print(), 60);
  };

  const alerts: string[] = [];
  if (driver.iqamaExpiryInDays <= 30)
    alerts.push(
      `${t.iqama}: ${driver.iqamaExpiryInDays < 0 ? t.expired : `${fmt(driver.iqamaExpiryInDays, lang)} ${t.daysLeft}`} (${expiryDate(driver.iqamaExpiryInDays)})`,
    );
  if (driver.licenseExpiryInDays <= 30)
    alerts.push(
      `${t.license}: ${driver.licenseExpiryInDays < 0 ? t.expired : `${fmt(driver.licenseExpiryInDays, lang)} ${t.daysLeft}`} (${expiryDate(driver.licenseExpiryInDays)})`,
    );
  if (driver.contractExpiryInDays <= 30)
    alerts.push(
      `${t.contract}: ${fmt(Math.max(0, driver.contractExpiryInDays), lang)} ${t.daysLeft} (${expiryDate(driver.contractExpiryInDays)})`,
    );
  if (!driver.vehiclePlate) alerts.push(t.vehicleNone);

  const chips = [
    { label: t.iqama, days: driver.iqamaExpiryInDays },
    { label: t.license, days: driver.licenseExpiryInDays },
    { label: t.contract, days: driver.contractExpiryInDays },
  ];

  const statusAction = (
    action: string,
    status: DemoDriver['status'],
    labelAr: string,
    labelEn: string,
  ) => {
    if (!window.confirm(p.confirmAction)) return;
    onUpdateDriver({ ...driver, status });
    audit(
      action,
      'drivers',
      `${labelAr} السائق ${driver.code} (تجريبي)`,
      `${labelEn} driver ${driver.code} (demo)`,
    );
  };

  const tabLocked = (key: ProfileTab) =>
    (key === 'timeline' && !can(role, 'view_audit_log')) ||
    (key === 'templates' && role === 'supervisor') ||
    (key === 'expenses' && !seeSalary) ||
    (key === 'payroll' && !seeSalary);

  return (
    <div>
      <div className="vn-no-print mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 rounded-xl bg-[#0B4A36] px-4 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#0E5B43]"
        >
          <ArrowLeft
            className={`size-4 ${lang === 'ar' ? 'rotate-180' : ''}`}
            aria-hidden
          />
          {t.back}
        </button>
        <button
          type="button"
          onClick={() => handlePrint('card')}
          className="flex items-center gap-2 rounded-xl bg-[#E8B04B] px-4 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A]"
        >
          <Printer className="size-4" aria-hidden />
          {t.printCard}
        </button>
        <span className="ms-auto flex flex-wrap gap-2">
          {driver.status !== 'suspended' && driver.status !== 'archived' && (
            <button
              type="button"
              disabled={!can(role, 'suspend_driver')}
              onClick={() =>
                statusAction(
                  'driver_suspended',
                  'suspended',
                  'إيقاف',
                  'Suspended',
                )
              }
              className="flex items-center gap-2 rounded-xl border border-red-300 bg-white px-3 py-2.5 text-sm font-bold text-red-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <UserX className="size-4" aria-hidden /> {p.suspend}
            </button>
          )}
          {driver.status !== 'inactive' && driver.status !== 'archived' && (
            <button
              type="button"
              disabled={!can(role, 'terminate_driver')}
              onClick={() =>
                statusAction(
                  'driver_terminated',
                  'inactive',
                  'إنهاء',
                  'Terminated',
                )
              }
              className="flex items-center gap-2 rounded-xl border border-red-300 bg-white px-3 py-2.5 text-sm font-bold text-red-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <UserX className="size-4" aria-hidden /> {p.terminate}
            </button>
          )}
          {driver.status !== 'archived' ? (
            <button
              type="button"
              disabled={!can(role, 'archive_driver')}
              onClick={() =>
                statusAction('driver_archived', 'archived', 'أرشفة', 'Archived')
              }
              className="flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Archive className="size-4" aria-hidden /> {p.archive}
            </button>
          ) : (
            <button
              type="button"
              disabled={!can(role, 'restore_archived_driver')}
              onClick={() =>
                statusAction('driver_restored', 'active', 'استعادة', 'Restored')
              }
              className="flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2.5 text-sm font-bold text-[#F8F6EE] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="size-4" aria-hidden /> {p.restore}
            </button>
          )}
        </span>
      </div>

      {/* ── Identity card (printable) ─────────────────────── */}
      <section
        className={`vn-identity overflow-hidden rounded-2xl border border-[#E8B04B]/30 shadow-lg ${
          printTarget === 'card' ? 'vn-print-area' : 'vn-print-suppress'
        }`}
      >
        <div className="flex flex-col gap-5 p-5 sm:p-7 md:flex-row md:items-center">
          <Avatar driver={driver} lang={lang} large />
          <div className="min-w-0 flex-1 text-[#F8F6EE]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {lang === 'ar' ? driver.nameAr : driver.nameEn}
              </h2>
              {alerts.length === 0 && (
                <BadgeCheck className="size-6 text-[#E8B04B]" aria-hidden />
              )}
            </div>
            <p className="mt-1 text-sm text-[#A4B3AB]">
              {lang === 'ar' ? driver.nameEn : driver.nameAr} · {driver.code} ·{' '}
              {t.demo}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-[#E8B04B] px-3 py-1 text-xs font-bold text-[#00261A]">
                {driver.category === 'sponsored_t1'
                  ? t.t1
                  : driver.category === 'sponsored_t2'
                    ? t.t2
                    : t.freelancer}
              </span>
              <span className="rounded-full border border-[#E8B04B]/50 px-3 py-1 text-xs font-bold text-[#E8B04B]">
                {t.platforms[driver.platform]}
              </span>
              {driver.vehiclePlate && (
                <span className="rounded-full border border-white/25 px-3 py-1 text-xs font-semibold text-[#F8F6EE]">
                  {driver.vehiclePlate} · {driver.vehicleModel}
                </span>
              )}
              <StatusBadge driver={driver} lang={lang} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <Info
                icon={<Phone className="size-4" aria-hidden />}
                label={t.phone}
                value={driver.phone}
                ltr
              />
              <Info
                icon={<UserRound className="size-4" aria-hidden />}
                label={t.nationality}
                value={
                  lang === 'ar' ? driver.nationalityAr : driver.nationalityEn
                }
              />
              <Info
                icon={<MapPin className="size-4" aria-hidden />}
                label={t.city}
                value={lang === 'ar' ? driver.cityAr : driver.cityEn}
              />
              <Info label={t.joined} value={driver.joinDate} />
              <Info
                label={t.supervisor}
                value={
                  lang === 'ar' ? driver.supervisorAr : driver.supervisorEn
                }
              />
              <Info
                label={p.fullIqama}
                value={maskIqama(extras.iqamaFullDemo, role)}
              />
            </dl>
          </div>
          <div className="shrink-0 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vivantia-nova-logo.png"
              alt="VIVANTIA NOVA"
              className="mx-auto w-28 rounded-2xl ring-1 ring-[#E8B04B]/40"
            />
            <p className="mt-2 text-[10px] font-bold tracking-[0.25em] text-[#E8B04B]">
              VIVANTIA NOVA
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-[#E8B04B]/25 bg-black/20 px-5 py-3 sm:px-7">
          {chips.map((c) => (
            <span
              key={c.label}
              className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F8F6EE]"
            >
              {c.label}
              <ExpiryBadge days={c.days} lang={lang} />
            </span>
          ))}
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F8F6EE]">
            {t.attendance}: {fmt(driver.attendanceRate, lang)}%
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F8F6EE]">
            {t.payroll}:{' '}
            {seeSalary
              ? `${fmt(basePayroll.netPayroll, lang)} ${t.sar}`
              : '••••••'}
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F8F6EE]">
            {t.violations}: {fmt(driver.violations.length, lang)}
          </span>
        </div>
      </section>

      {alerts.length > 0 && (
        <div
          role="alert"
          className="vn-no-print mt-4 flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <strong>{t.attention}:</strong>
            <ul className="mt-1 list-inside list-disc">
              {alerts.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <section className="vn-no-print mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          [t.orders, fmt(driver.ordersThisMonth, lang)],
          [
            t.netEstimate,
            seeSalary
              ? `${fmt(basePayroll.netPayroll, lang)} ${t.sar}`
              : '••••••',
          ],
          [t.activeDays, fmt(driver.activeDays, lang)],
          [t.openTasks, fmt(driver.openTasks, lang)],
          [t.openAlerts, fmt(alerts.length, lang)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm"
          >
            <p className="text-xs text-[#6B7C74]">{label}</p>
            <p className="mt-1 text-lg font-extrabold text-[#0B4A36]">
              {value}
            </p>
          </div>
        ))}
      </section>

      {/* 15 tabs (Part 12), scrollable; locked tabs stay visible */}
      <div
        role="tablist"
        aria-label={t.portal}
        className="vn-no-print mt-5 flex gap-1 overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white p-1.5 shadow-sm"
      >
        {PROFILE_TABS.map((key) => (
          <button
            key={key}
            role="tab"
            data-tab={key}
            aria-selected={tab === key}
            type="button"
            onClick={(e) => {
              setTab(key);
              e.currentTarget.scrollIntoView({
                inline: 'center',
                block: 'nearest',
              });
            }}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-bold ${
              tab === key
                ? 'bg-[#0B4A36] text-[#F8F6EE]'
                : 'text-[#0B4A36] hover:bg-[#EEF5F1]'
            }`}
          >
            {tabLocked(key) && <Lock className="size-3.5" aria-hidden />}
            {t.tabs[key]}
          </button>
        ))}
      </div>

      <section
        className={`mt-4 rounded-2xl border border-[#E1E8E4] bg-white p-5 shadow-sm ${
          printTarget === 'card' ? 'vn-print-suppress' : ''
        }`}
      >
        <ProfileTabContent
          key={driver.id}
          tab={tab}
          driver={driver}
          lang={lang}
          role={role}
          orders={orders}
          setOrders={setOrders}
          payroll={payroll}
          basePayroll={basePayroll}
          alerts={alerts}
          auditLog={auditLog}
          printTarget={printTarget}
          onPrint={handlePrint}
          onUpdateDriver={onUpdateDriver}
          onAudit={audit}
          payrollRuns={payrollRuns}
          finance={finance}
        />
      </section>
    </div>
  );
}

function Info({
  icon,
  label,
  value,
  ltr = false,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  ltr?: boolean;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-[#A4B3AB]">
        {icon}
        {label}
      </dt>
      <dd className="font-semibold" dir={ltr ? 'ltr' : undefined}>
        {value}
      </dd>
    </div>
  );
}

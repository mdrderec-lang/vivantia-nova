'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 12: analytics & forecasting.
 *
 * All figures derive from shared demo state via lib/drivers/analytics.ts
 * and are labelled DEMO DATA. Forecasts are a simple linear projection
 * (current pace extended to month-end) — labelled as such, never a
 * statistical claim. RBAC: Supervisor operational only (no finance
 * amounts anywhere, including CSV), Accountant finance + forecast,
 * Admin/GM everything.
 */
import { useMemo, useState } from 'react';

import { Download, Info, TrendingUp } from 'lucide-react';

import {
  analyticsCsv,
  buildAnalytics,
  canViewAnalyticsFinance,
  canViewAnalyticsOperations,
  forecastMonthEnd,
  PLATFORMS,
  type AnalyticsRange,
} from '~/lib/drivers/analytics';
import type { DemoDriver, Platform } from '~/lib/drivers/demo-data';
import type { FinanceState } from '~/lib/drivers/finance';
import {
  todayIso,
  type AttendanceRecord,
  type DemoVehicle,
} from '~/lib/drivers/operations';
import {
  payrollRuleFor,
  type DocumentRecord,
  type PortalSettings,
} from '~/lib/drivers/overview';
import { calculateDriverPayroll } from '~/lib/drivers/payroll-engine';
import type { PayrollRun } from '~/lib/drivers/payroll-runs';
import type { Role } from '~/lib/drivers/permissions';

import { fmt, L, type Lang } from './labels';

const card =
  'min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1]';

const PLATFORM_COLORS: Record<Platform, string> = {
  hungerstation: '#E8B04B',
  jahez: '#0B4A36',
  keeta: '#3A9188',
  ninja: '#8A6D3B',
};

const A = {
  ar: {
    title: 'التحليلات والتوقعات',
    demoNote:
      'بيانات تجريبية: كل الأرقام محسوبة من حالة العرض التجريبي (سائقون وهميون) وليست إحصاءات حقيقية. التوقع إسقاط خطي بسيط على وتيرة الشهر الحالية.',
    analytics: 'التحليلات',
    forecast: 'توقع نهاية الشهر',
    month: 'الشهر الحالي',
    quarter: 'آخر ٣ أشهر',
    exportCsv: 'تصدير CSV',
    ordersTrend: 'اتجاه الطلبات حسب المنصة',
    noData: 'لا بيانات',
    attainment: 'توزيع تحقيق الهدف (الشهر الحالي)',
    attainmentNote: 'الهدف: T1 ‏٤٥٠ · T2 ‏٤٠٠ · المستقل حسب قاعدته',
    buckets: ['<٧٠٪', '٧٠–٨٩٪', '٩٠–٩٩٪', '١٠٠–١٠٩٪', '≥١١٠٪'],
    driversCount: 'سائق',
    average: 'المتوسط',
    atTarget: 'عند الهدف أو فوقه',
    payrollCost: 'تكلفة الرواتب حسب الفئة',
    costs: 'اتجاه المصروفات والصيانة',
    costsNote:
      'المصروفات المعتمدة/المدفوعة فقط؛ الصيانة المكتملة سلسلة منفصلة (لا تُجمع لتجنب الازدواج).',
    expenses: 'مصروفات',
    maintenance: 'صيانة مكتملة',
    attendance: 'نسبة الحضور',
    documents: 'امتثال المستندات',
    vehicles: 'استغلال المركبات',
    net: 'الصافي',
    gross: 'الإجمالي',
    deductions: 'الخصومات',
    orders: 'طلب',
    financeHidden: 'المبالغ المالية مخفية لدور المشرف (الصلاحيات — الجزء ١٠).',
    opsHidden:
      'التفاصيل التشغيلية خارج نطاق دور المحاسب؛ تظهر المالية والتوقع.',
    forecastNote:
      'إسقاط خطي بسيط على بيانات تجريبية: الوتيرة الحالية (طلبات ÷ أيام نشطة) ممتدة حتى نهاية الشهر. ليست توقعاً إحصائياً. الرواتب بمحرك الرواتب الدقيق (T1/T2/مستقل).',
    elapsed: 'يوم منقضٍ',
    remaining: 'يوم متبقٍ',
    whatIf: 'ماذا لو تغيّرت الطلبات؟',
    projectedOrders: 'طلبات متوقعة',
    projectedNet: 'صافي رواتب متوقع',
    whatIfNet: 'الصافي عند السيناريو',
    driver: 'السائق',
    platform: 'المنصة',
    soFar: 'حتى الآن',
    pace: 'طلب/يوم',
    projected: 'المتوقع',
    target: 'الهدف',
    onTrack: 'على المسار',
    below: 'دون الهدف',
    byPlatform: 'الطلبات المتوقعة حسب المنصة',
  },
  en: {
    title: 'Analytics & Forecasting',
    demoNote:
      'DEMO DATA: every figure is computed from the demo state (fictional drivers), not real statistics. The forecast is a simple linear projection of the current month pace.',
    analytics: 'Analytics',
    forecast: 'Month-end forecast',
    month: 'Current month',
    quarter: 'Last 3 months',
    exportCsv: 'Export CSV',
    ordersTrend: 'Orders trend by platform',
    noData: 'No data',
    attainment: 'Target attainment distribution (current month)',
    attainmentNote: 'Target: T1 450 · T2 400 · freelancer per own rule',
    buckets: ['<70%', '70–89%', '90–99%', '100–109%', '≥110%'],
    driversCount: 'drivers',
    average: 'Average',
    atTarget: 'At or above target',
    payrollCost: 'Payroll cost by driver type',
    costs: 'Expense & maintenance cost trend',
    costsNote:
      'Approved/paid expenses only; completed maintenance is a separate series (not summed, to avoid double-counting).',
    expenses: 'Expenses',
    maintenance: 'Completed maintenance',
    attendance: 'Attendance rate',
    documents: 'Document compliance',
    vehicles: 'Vehicle utilization',
    net: 'Net',
    gross: 'Gross',
    deductions: 'Deductions',
    orders: 'orders',
    financeHidden:
      'Finance amounts are hidden for the Supervisor role (Part 10 RBAC).',
    opsHidden:
      'Operational detail is outside the Accountant scope; finance and forecast are shown.',
    forecastNote:
      'Simple linear projection on demo data: current pace (orders ÷ active days) extended to month-end. Not a statistical forecast. Payroll uses the exact engine (T1/T2/freelancer).',
    elapsed: 'days elapsed',
    remaining: 'days remaining',
    whatIf: 'What if orders change?',
    projectedOrders: 'Projected orders',
    projectedNet: 'Projected net payroll',
    whatIfNet: 'Net at scenario',
    driver: 'Driver',
    platform: 'Platform',
    soFar: 'So far',
    pace: 'orders/day',
    projected: 'Projected',
    target: 'Target',
    onTrack: 'On track',
    below: 'Below target',
    byPlatform: 'Projected orders by platform',
  },
} as const;

export interface AnalyticsProps {
  lang: Lang;
  role: Role;
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  runs: PayrollRun[];
  finance: FinanceState;
  documents: DocumentRecord[];
  attendance: AttendanceRecord[];
  settings: PortalSettings;
  onAudit: (
    action: string,
    module: string,
    targetId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
}

/** Grouped vertical bars as inline SVG (no chart library). */
function GroupedBars({
  groups,
  series,
  lang,
  format,
}: {
  groups: { label: string; values: number[]; note?: string }[];
  series: { label: string; color: string }[];
  lang: Lang;
  format: (n: number) => string;
}) {
  const max = Math.max(1, ...groups.flatMap((g) => g.values));
  const width = 640;
  const height = 220;
  const padBottom = 34;
  const padTop = 26;
  const chartH = height - padBottom - padTop;
  const groupW = width / Math.max(1, groups.length);
  const barW = Math.min(44, (groupW - 24) / Math.max(1, series.length));
  return (
    <div className="min-w-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={series.map((s) => s.label).join(', ')}
      >
        {groups.map((g, gi) => {
          const groupX = gi * groupW + groupW / 2;
          const totalW = barW * series.length;
          return (
            <g key={g.label}>
              {g.values.map((v, si) => {
                const h = Math.max(v > 0 ? 3 : 0, (v / max) * chartH);
                const x = groupX - totalW / 2 + si * barW;
                const y = padTop + chartH - h;
                return (
                  <g key={series[si]?.label ?? si}>
                    <rect
                      x={x + 1}
                      y={y}
                      width={barW - 2}
                      height={h}
                      rx={4}
                      fill={series[si]?.color ?? '#0B4A36'}
                    />
                    {v > 0 && (
                      <text
                        x={x + barW / 2}
                        y={y - 5}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="#0C1F18"
                      >
                        {format(v)}
                      </text>
                    )}
                  </g>
                );
              })}
              <text
                x={groupX}
                y={height - 16}
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="#42554C"
              >
                {g.label}
              </text>
              {g.note && (
                <text
                  x={groupX}
                  y={height - 2}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#8A9A92"
                >
                  {g.note}
                </text>
              )}
            </g>
          );
        })}
        <line
          x1={0}
          x2={width}
          y1={padTop + chartH}
          y2={padTop + chartH}
          stroke="#E1E8E4"
          strokeWidth={1.5}
        />
      </svg>
      <div
        className="mt-1 flex flex-wrap gap-x-4 gap-y-1"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {series.map((s) => (
          <span
            key={s.label}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#42554C]"
          >
            <span
              className="inline-block size-3 rounded"
              style={{ backgroundColor: s.color }}
              aria-hidden
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-[#6B7C74]">{label}</p>
      <p className="mt-1 truncate text-xl font-extrabold text-[#0C1F18] sm:text-2xl">
        {value}
      </p>
      {sub && <p className="mt-0.5 truncate text-xs text-[#6B7C74]">{sub}</p>}
      <span className="mt-1 block h-1 w-10 rounded bg-[#E8B04B]" />
    </div>
  );
}

export function AnalyticsModule(props: AnalyticsProps) {
  const { lang, role } = props;
  const t = L[lang];
  const a = A[lang];
  const [range, setRange] = useState<AnalyticsRange>('quarter');
  const [tab, setTab] = useState<'analytics' | 'forecast'>('analytics');
  const [whatIf, setWhatIf] = useState(0);
  const today = todayIso();
  const seeFinance = canViewAnalyticsFinance(role);
  const seeOps = canViewAnalyticsOperations(role);

  const summary = useMemo(
    () =>
      buildAnalytics({
        drivers: props.drivers,
        runs: props.runs,
        expenses: props.finance.expenses,
        maintenance: props.finance.maintenance,
        attendance: props.attendance,
        documents: props.documents,
        vehicles: props.vehicles,
        today,
        range,
      }),
    [props, today, range],
  );

  const forecast = useMemo(
    () =>
      forecastMonthEnd({
        drivers: props.drivers,
        today,
        whatIfPercent: whatIf,
        engine: calculateDriverPayroll,
        ruleFor: (d) =>
          payrollRuleFor(props.settings, d.category, d.freelancerRule),
      }),
    [props.drivers, props.settings, today, whatIf],
  );

  const exportCsv = () => {
    const csv = analyticsCsv(summary, forecast, role);
    const blob = new Blob([`﻿${csv}`], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vivantia-nova-analytics-demo.csv';
    link.click();
    URL.revokeObjectURL(url);
    props.onAudit(
      'export_analytics',
      'analytics',
      range,
      `تصدير تحليلات تجريبية CSV (${range})`,
      `Exported demo analytics CSV (${range})`,
    );
  };

  const categoryLabel = (c: string) =>
    c === 'sponsored_t1' ? t.t1 : c === 'sponsored_t2' ? t.t2 : t.freelancer;

  const maxBucket = Math.max(
    1,
    ...summary.attainment.buckets.map((b) => b.count),
  );
  const maxPayrollNet = Math.max(1, ...summary.payrollCost.map((s) => s.net));

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0C1F18]">
          <TrendingUp className="size-5 text-[#0B4A36]" aria-hidden />
          {a.title}
        </h2>
        <span className="rounded-full bg-[#FFF3D6] px-2.5 py-1 text-xs font-bold text-[#8A6D3B]">
          {t.demo}
        </span>
        <span className="flex-1" />
        <div
          className="flex rounded-xl border border-[#E1E8E4] bg-white p-1"
          role="tablist"
          aria-label={a.title}
        >
          {(
            [
              ['analytics', a.analytics],
              ['forecast', a.forecast],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-2 text-sm font-bold ${
                tab === key
                  ? 'bg-[#0B4A36] text-white'
                  : 'text-[#42554C] hover:bg-[#EEF5F1]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={exportCsv} className={btnOutline}>
          <Download className="size-4" aria-hidden />
          {a.exportCsv}
        </button>
      </div>

      <p className="flex items-start gap-2 rounded-2xl border border-[#F0DFAE] bg-[#FFF9EA] p-3 text-sm text-[#6B5410]">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {a.demoNote}
      </p>
      {!seeFinance && (
        <p className="rounded-2xl border border-[#E1E8E4] bg-white p-3 text-sm font-semibold text-[#42554C]">
          {a.financeHidden}
        </p>
      )}
      {!seeOps && (
        <p className="rounded-2xl border border-[#E1E8E4] bg-white p-3 text-sm font-semibold text-[#42554C]">
          {a.opsHidden}
        </p>
      )}

      {tab === 'analytics' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['month', a.month],
                ['quarter', a.quarter],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={range === key}
                onClick={() => setRange(key)}
                className={`rounded-xl px-3 py-2 text-sm font-bold ${
                  range === key
                    ? 'bg-[#E8B04B] text-[#00261A]'
                    : 'border border-[#E1E8E4] bg-white text-[#42554C] hover:bg-[#EEF5F1]'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="text-xs font-semibold text-[#6B7C74]">
              {summary.periods.join(' · ')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {seeOps && (
              <>
                <Kpi
                  label={a.attendance}
                  value={`${fmt(summary.attendance.rate, lang)}٪`.replace(
                    '٪',
                    lang === 'ar' ? '٪' : '%',
                  )}
                  sub={`${fmt(summary.attendance.present + summary.attendance.late, lang)} / ${fmt(summary.attendance.scheduled, lang)}`}
                />
                <Kpi
                  label={a.documents}
                  value={`${fmt(summary.documents.compliancePercent, lang)}${lang === 'ar' ? '٪' : '%'}`}
                  sub={`${fmt(summary.documents.valid + summary.documents.expiring, lang)} / ${fmt(summary.documents.total, lang)}`}
                />
                <Kpi
                  label={a.vehicles}
                  value={`${fmt(summary.vehicles.utilizationPercent, lang)}${lang === 'ar' ? '٪' : '%'}`}
                  sub={`${fmt(summary.vehicles.assigned, lang)} / ${fmt(summary.vehicles.total - summary.vehicles.retired, lang)}`}
                />
                <Kpi
                  label={a.atTarget}
                  value={`${fmt(summary.attainment.atOrAboveTarget, lang)} / ${fmt(summary.attainment.measured, lang)}`}
                  sub={`${a.average}: ${fmt(summary.attainment.averagePercent, lang)}${lang === 'ar' ? '٪' : '%'}`}
                />
              </>
            )}
            {seeFinance && !seeOps && (
              <>
                <Kpi
                  label={a.payrollCost}
                  value={`${fmt(
                    summary.payrollCost.reduce((s, x) => s + x.net, 0),
                    lang,
                  )} ${t.sar}`}
                  sub={summary.periods.join(' · ')}
                />
                <Kpi
                  label={a.expenses}
                  value={`${fmt(
                    summary.costs.reduce((s, x) => s + x.expenses, 0),
                    lang,
                  )} ${t.sar}`}
                />
                <Kpi
                  label={a.maintenance}
                  value={`${fmt(
                    summary.costs.reduce((s, x) => s + x.maintenance, 0),
                    lang,
                  )} ${t.sar}`}
                />
                <Kpi
                  label={a.projectedNet}
                  value={`${fmt(forecast.totalProjectedNet, lang)} ${t.sar}`}
                />
              </>
            )}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            {seeOps && (
              <div className={card}>
                <h3 className="mb-2 font-extrabold text-[#0C1F18]">
                  {a.ordersTrend}
                </h3>
                <GroupedBars
                  lang={lang}
                  format={(n) => fmt(n, lang)}
                  series={PLATFORMS.map((p) => ({
                    label: t.platforms[p],
                    color: PLATFORM_COLORS[p],
                  }))}
                  groups={summary.orders.map((p) => ({
                    label: p.period,
                    values: PLATFORMS.map((platform) => p.byPlatform[platform]),
                    note: p.hasData ? undefined : a.noData,
                  }))}
                />
              </div>
            )}

            {seeOps && (
              <div className={card}>
                <h3 className="font-extrabold text-[#0C1F18]">
                  {a.attainment}
                </h3>
                <p className="mb-3 text-xs text-[#6B7C74]">
                  {a.attainmentNote}
                </p>
                <div className="space-y-2.5">
                  {summary.attainment.buckets.map((b, i) => (
                    <div key={b.key} className="flex items-center gap-2">
                      <span className="w-20 shrink-0 text-xs font-bold text-[#42554C]">
                        {a.buckets[i]}
                      </span>
                      <div className="h-6 min-w-0 flex-1 overflow-hidden rounded-lg bg-[#EEF5F1]">
                        <div
                          className={`h-full rounded-lg ${
                            i >= 3
                              ? 'bg-[#0B4A36]'
                              : i === 2
                                ? 'bg-[#3A9188]'
                                : 'bg-[#E8B04B]'
                          }`}
                          style={{
                            width: `${Math.max(b.count > 0 ? 6 : 0, (b.count / maxBucket) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="w-16 shrink-0 text-xs font-bold text-[#0C1F18]">
                        {fmt(b.count, lang)} {a.driversCount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {seeFinance && (
              <div className={card}>
                <h3 className="mb-3 font-extrabold text-[#0C1F18]">
                  {a.payrollCost} ({t.sar})
                </h3>
                <div className="space-y-3">
                  {summary.payrollCost.map((s) => (
                    <div key={s.category}>
                      <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="font-bold text-[#0C1F18]">
                          {categoryLabel(s.category)}
                        </span>
                        <span className="text-xs text-[#6B7C74]">
                          {fmt(s.drivers, lang)} {a.driversCount} ·{' '}
                          {fmt(s.orders, lang)} {a.orders}
                        </span>
                        <span className="flex-1" />
                        <span className="font-extrabold text-[#0B4A36]">
                          {a.net}: {fmt(s.net, lang)} {t.sar}
                        </span>
                      </div>
                      <div className="h-5 overflow-hidden rounded-lg bg-[#EEF5F1]">
                        <div
                          className="h-full rounded-lg bg-[#0B4A36]"
                          style={{
                            width: `${Math.max(s.net > 0 ? 4 : 0, (s.net / maxPayrollNet) * 100)}%`,
                          }}
                        />
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B7C74]">
                        {a.gross}: {fmt(s.gross, lang)} · {a.deductions}:{' '}
                        {fmt(s.deductions, lang)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {seeFinance && (
              <div className={card}>
                <h3 className="font-extrabold text-[#0C1F18]">
                  {a.costs} ({t.sar})
                </h3>
                <p className="mb-2 text-xs text-[#6B7C74]">{a.costsNote}</p>
                <GroupedBars
                  lang={lang}
                  format={(n) => fmt(n, lang)}
                  series={[
                    { label: a.expenses, color: '#0B4A36' },
                    { label: a.maintenance, color: '#E8B04B' },
                  ]}
                  groups={summary.costs.map((c) => ({
                    label: c.period,
                    values: [c.expenses, c.maintenance],
                  }))}
                />
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="flex items-start gap-2 rounded-2xl border border-[#F0DFAE] bg-[#FFF9EA] p-3 text-sm text-[#6B5410]">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {a.forecastNote}
          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label={`${fmt(forecast.elapsedDays, lang)} / ${fmt(forecast.daysInMonth, lang)}`}
              value={`${fmt(forecast.remainingDays, lang)}`}
              sub={`${a.elapsed} · ${a.remaining}`}
            />
            <Kpi
              label={a.projectedOrders}
              value={fmt(forecast.totalProjectedOrders, lang)}
              sub={`${a.soFar}: ${fmt(forecast.totalOrdersSoFar, lang)}`}
            />
            {seeFinance && (
              <Kpi
                label={a.projectedNet}
                value={`${fmt(forecast.totalProjectedNet, lang)} ${t.sar}`}
              />
            )}
            {seeFinance && (
              <Kpi
                label={`${a.whatIfNet} (${whatIf > 0 ? '+' : ''}${fmt(whatIf, lang)}${lang === 'ar' ? '٪' : '%'})`}
                value={`${fmt(forecast.totalWhatIfNet, lang)} ${t.sar}`}
                sub={`${fmt(forecast.totalWhatIfOrders, lang)} ${a.orders}`}
              />
            )}
          </div>

          <div className={card}>
            <label
              htmlFor="vn-what-if"
              className="flex flex-wrap items-baseline gap-2 font-extrabold text-[#0C1F18]"
            >
              {a.whatIf}
              <span className="rounded-full bg-[#0B4A36] px-2.5 py-0.5 text-sm font-bold text-white">
                {whatIf > 0 ? '+' : ''}
                {fmt(whatIf, lang)}
                {lang === 'ar' ? '٪' : '%'}
              </span>
              <span className="text-xs font-semibold text-[#6B7C74]">
                {fmt(forecast.totalWhatIfOrders, lang)} {a.orders}
                {seeFinance &&
                  ` · ${fmt(forecast.totalWhatIfNet, lang)} ${t.sar}`}
              </span>
            </label>
            <input
              id="vn-what-if"
              type="range"
              min={-50}
              max={50}
              step={5}
              value={whatIf}
              onChange={(e) => setWhatIf(Number(e.target.value))}
              className="mt-3 w-full accent-[#0B4A36]"
              aria-label={a.whatIf}
            />
            <div className="flex justify-between text-xs font-bold text-[#6B7C74]">
              <span>-50{lang === 'ar' ? '٪' : '%'}</span>
              <span>0</span>
              <span>+50{lang === 'ar' ? '٪' : '%'}</span>
            </div>
          </div>

          {seeOps && (
            <div className={card}>
              <h3 className="mb-2 font-extrabold text-[#0C1F18]">
                {a.byPlatform}
              </h3>
              <GroupedBars
                lang={lang}
                format={(n) => fmt(n, lang)}
                series={PLATFORMS.map((p) => ({
                  label: t.platforms[p],
                  color: PLATFORM_COLORS[p],
                }))}
                groups={[
                  {
                    label: today.slice(0, 7),
                    values: forecast.byPlatform.map((x) => x.projectedOrders),
                  },
                ]}
              />
            </div>
          )}

          <div className={`${card} overflow-x-auto`}>
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-[#E1E8E4] text-start text-xs text-[#6B7C74]">
                  <th className="py-2 pe-2 text-start font-bold">{a.driver}</th>
                  <th className="py-2 pe-2 text-start font-bold">
                    {a.platform}
                  </th>
                  <th className="py-2 pe-2 text-start font-bold">{a.soFar}</th>
                  <th className="py-2 pe-2 text-start font-bold">{a.pace}</th>
                  <th className="py-2 pe-2 text-start font-bold">
                    {a.projected}
                  </th>
                  <th className="py-2 pe-2 text-start font-bold">{a.target}</th>
                  {seeFinance && (
                    <th className="py-2 pe-2 text-start font-bold">
                      {a.projectedNet}
                    </th>
                  )}
                  {seeFinance && (
                    <th className="py-2 text-start font-bold">{a.whatIfNet}</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {forecast.drivers.map((d) => (
                  <tr
                    key={d.driverId}
                    className="border-b border-[#F0F4F1] last:border-0"
                  >
                    <td className="py-2 pe-2 font-bold text-[#0C1F18]">
                      {lang === 'ar' ? d.nameAr : d.nameEn}
                      <span className="block text-xs font-semibold text-[#6B7C74]">
                        {d.code} · {categoryLabel(d.category)}
                      </span>
                    </td>
                    <td className="py-2 pe-2">{t.platforms[d.platform]}</td>
                    <td className="py-2 pe-2">{fmt(d.ordersSoFar, lang)}</td>
                    <td className="py-2 pe-2">
                      {d.pacePerDay.toLocaleString(
                        lang === 'ar' ? 'ar-SA' : 'en-US',
                      )}
                    </td>
                    <td className="py-2 pe-2 font-extrabold text-[#0B4A36]">
                      {fmt(d.projectedOrders, lang)}
                    </td>
                    <td className="py-2 pe-2">
                      {d.target === null ? '—' : fmt(d.target, lang)}
                      {d.onTrack !== null && (
                        <span
                          className={`ms-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            d.onTrack
                              ? 'bg-[#E4F2EA] text-[#0B4A36]'
                              : 'bg-[#FFF3D6] text-[#8A6D3B]'
                          }`}
                        >
                          {d.onTrack ? a.onTrack : a.below}
                        </span>
                      )}
                    </td>
                    {seeFinance && (
                      <td className="py-2 pe-2 font-bold">
                        {fmt(d.projectedNet, lang)} {t.sar}
                      </td>
                    )}
                    {seeFinance && (
                      <td className="py-2 font-bold">
                        {fmt(d.whatIfNet, lang)} {t.sar}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

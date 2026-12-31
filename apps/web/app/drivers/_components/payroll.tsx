'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 4: payroll runs, payslips, reports.
 * Demo data only. RBAC: Supervisor sees period+orders only (no amounts,
 * no export, no payslip); Accountant calculates/submits/exports but cannot
 * approve; approval is GM/Admin (founder decision 2026-12-31 — see payroll-runs.ts);
 * mark-paid is GM/Admin. Approved/paid runs are locked.
 */
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  ArrowLeft,
  BadgeCheck,
  Calculator,
  Download,
  FileText,
  Lock,
  Plus,
  Printer,
  Send,
  Wallet,
  X,
} from 'lucide-react';

import type { DemoDriver } from '~/lib/drivers/demo-data';
import {
  expenseTotals,
  maintenanceCostByVehicle,
  platformSummaries,
  type FinanceState,
} from '~/lib/drivers/finance';
import type { DemoVehicle, ViolationRecord } from '~/lib/drivers/operations';
import {
  aggregateByCategory,
  aggregateByMonth,
  aggregateByPlatform,
  buildPayslip,
  canApproveRun,
  canCalculateRun,
  canCreateRun,
  canExportPayroll,
  canMarkPaid,
  canSubmitRun,
  canViewPayslip,
  deductionTotalsBySource,
  isLocked,
  nextStatus,
  type PayrollRun,
  type PayrollRunLine,
  type RunAction,
  type RunError,
} from '~/lib/drivers/payroll-runs';
import { can, type Role } from '~/lib/drivers/permissions';

import { fmt, L, P4, P5, type Lang } from './labels';

export type AuditFn = (
  action: string,
  module: string,
  entityId: string,
  detailAr: string,
  detailEn: string,
) => void;

const MASK = '••••••';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnEmerald =
  'flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#0E5B43] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const card =
  'rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const blob = new Blob(
    [
      '\uFEFF# VIVANTIA NOVA payroll export — DEMO DATA\n',
      rows.map((r) => r.map(esc).join(',')).join('\n'),
    ],
    { type: 'text/csv;charset=utf-8' },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function StatusBadge({ run, lang }: { run: PayrollRun; lang: Lang }) {
  const cls =
    run.status === 'paid'
      ? 'bg-emerald-100 text-emerald-900'
      : run.status === 'approved'
        ? 'bg-[#0B4A36] text-[#F8F6EE]'
        : run.status === 'pending_approval'
          ? 'bg-amber-100 text-amber-900'
          : run.status === 'calculated'
            ? 'bg-[#EEF5F1] text-[#0B4A36] ring-1 ring-[#0B4A36]/30'
            : 'bg-gray-200 text-gray-700';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}
    >
      {isLocked(run) && <Lock className="size-3" aria-hidden />}
      {P4[lang].statuses[run.status]}
    </span>
  );
}

const catLabel = (lang: Lang, c: PayrollRunLine['category']) =>
  c === 'sponsored_t1'
    ? L[lang].t1
    : c === 'sponsored_t2'
      ? L[lang].t2
      : L[lang].freelancer;

const platformLabel = (lang: Lang, p: string) =>
  (L[lang].platforms as Record<string, string>)[p] ?? p;

/* ── Payroll runs module ─────────────────────────────────────────────── */

export interface PayrollModuleProps {
  lang: Lang;
  role: Role;
  runs: PayrollRun[];
  onCreate: (period: string) => RunError | null;
  onCalculate: (runId: string) => RunError | null;
  onTransition: (
    runId: string,
    action: Exclude<RunAction, 'calculate'>,
  ) => RunError | null;
  onAudit: AuditFn;
}

export function PayrollModule({
  lang,
  role,
  runs,
  onCreate,
  onCalculate,
  onTransition,
  onAudit,
}: PayrollModuleProps) {
  const t = L[lang];
  const p = P4[lang];
  const seeSalary = can(role, 'view_salary');
  const [openId, setOpenId] = useState<string | null>(null);
  const [newPeriod, setNewPeriod] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [payslip, setPayslip] = useState<{
    run: PayrollRun;
    line: PayrollRunLine;
  } | null>(null);

  const sorted = useMemo(
    () => [...runs].sort((a, b) => b.period.localeCompare(a.period)),
    [runs],
  );
  const open = runs.find((r) => r.id === openId) ?? null;
  const money = (n: number) => (seeSalary ? `${fmt(n, lang)} ${t.sar}` : MASK);

  const act = (fn: () => RunError | null) => {
    const err = fn();
    setError(err ? p.errors[err] : null);
  };

  const exportRun = (run: PayrollRun) => {
    if (!canExportPayroll(role)) return;
    onAudit(
      'payroll_export',
      'payroll',
      run.id,
      `تصدير CSV لمسيرة رواتب ${run.period} (تجريبي)`,
      `Exported demo payroll run CSV for ${run.period}`,
    );
    downloadCsv(`vivantia-nova-payroll-${run.period}-demo.csv`, [
      [
        'period',
        'code',
        'name_en',
        'category',
        'platform',
        'orders',
        'target',
        'base_sar',
        'bonus_sar',
        'under_target_sar',
        'car_rent_sar',
        'other_deductions_sar',
        'advances_sar',
        'gross_sar',
        'total_deductions_sar',
        'net_sar',
        'status',
      ],
      ...run.lines.map((l) => [
        run.period,
        l.code,
        l.nameEn,
        l.category,
        l.platform,
        l.orders,
        l.targetOrders ?? '',
        l.baseAmount,
        l.ordersBonus,
        l.ordersDeduction,
        l.packageDeduction,
        l.otherDeductionsTotal,
        l.advancesTotal,
        l.grossEarnings,
        l.totalDeductions,
        l.netPayroll,
        run.status,
      ]),
    ]);
  };

  if (open) {
    const locked = isLocked(open);
    const actions: {
      action: RunAction;
      label: string;
      icon: React.ReactNode;
      enabled: boolean;
      hint: string;
      run: () => RunError | null;
      gold?: boolean;
    }[] = [
      {
        action: 'calculate',
        label: p.calculate,
        icon: <Calculator className="size-4" aria-hidden />,
        enabled:
          canCalculateRun(role) &&
          nextStatus(open.status, 'calculate') !== null,
        hint: locked ? p.lockedNote : p.recalcNote,
        run: () => onCalculate(open.id),
      },
      {
        action: 'submit',
        label: p.submit,
        icon: <Send className="size-4" aria-hidden />,
        enabled:
          canSubmitRun(role) && nextStatus(open.status, 'submit') !== null,
        hint: p.errors.invalid_transition,
        run: () => onTransition(open.id, 'submit'),
      },
      {
        action: 'approve',
        label: p.approve,
        icon: <BadgeCheck className="size-4" aria-hidden />,
        enabled:
          canApproveRun(role) && nextStatus(open.status, 'approve') !== null,
        hint: role === 'accountant' ? p.accountantNoApprove : p.gmOnlyApprove,
        run: () => onTransition(open.id, 'approve'),
        gold: true,
      },
      {
        action: 'mark_paid',
        label: p.markPaid,
        icon: <Wallet className="size-4" aria-hidden />,
        enabled:
          canMarkPaid(role) && nextStatus(open.status, 'mark_paid') !== null,
        hint: canMarkPaid(role) ? p.errors.invalid_transition : p.markPaidRoles,
        run: () => onTransition(open.id, 'mark_paid'),
      },
    ];
    return (
      <div className="space-y-4">
        <div className="vn-no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOpenId(null)}
            className={btnOutline}
          >
            <ArrowLeft
              className={`size-4 ${lang === 'ar' ? 'rotate-180' : ''}`}
              aria-hidden
            />
            {p.backToRuns}
          </button>
          <h2 className="text-lg font-extrabold text-[#0B4A36]">
            {p.runPeriod}: {open.period}
          </h2>
          <StatusBadge run={open} lang={lang} />
          <span className="text-sm font-bold text-[#0B4A36]">
            {p.totalNet}: {money(open.totals.netPayroll)}
          </span>
          <button
            type="button"
            data-testid="export-run"
            disabled={!canExportPayroll(role)}
            title={p.supervisorLimited}
            onClick={() => exportRun(open)}
            className={`${btnOutline} ms-auto`}
          >
            <Download className="size-4" aria-hidden />
            {p.exportRunCsv}
          </button>
        </div>

        {!seeSalary && (
          <p className="rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm text-[#5c430f]">
            {p.supervisorLimited}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
          >
            {error}
          </p>
        )}

        <section className={`${card} vn-no-print`}>
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <span key={a.action} className="flex flex-col gap-1">
                <button
                  type="button"
                  data-action={a.action}
                  disabled={!a.enabled}
                  title={a.enabled ? a.label : a.hint}
                  onClick={() => act(a.run)}
                  className={a.gold ? btnGold : btnEmerald}
                >
                  {a.icon}
                  {a.label}
                </button>
                {!a.enabled && (
                  <span className="max-w-52 text-[11px] text-[#6B7C74]">
                    {a.hint}
                  </span>
                )}
              </span>
            ))}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            {[
              [
                p.createdBy,
                `${open.createdBy} · ${open.createdAt.slice(0, 10)}`,
              ],
              [
                p.calculatedBy,
                open.calculatedBy
                  ? `${open.calculatedBy} · ${open.calculatedAt?.slice(0, 10)}`
                  : '—',
              ],
              [
                p.approvedBy,
                open.approvedBy
                  ? `${open.approvedBy} · ${open.approvedAt?.slice(0, 10)}`
                  : '—',
              ],
              [
                p.paidBy,
                open.paidBy
                  ? `${open.paidBy} · ${open.paidAt?.slice(0, 10)}`
                  : '—',
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[#6B7C74]">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Lines table (desktop) */}
        <section className="hidden overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm md:block">
          <table className="w-full min-w-[1080px] text-sm">
            <thead>
              <tr className="bg-[#0B4A36] text-[#F8F6EE]">
                {[
                  p.colDriver,
                  p.colCategory,
                  p.colPlatform,
                  p.colOrders,
                  p.colBase,
                  p.colBonus,
                  p.colPenalty,
                  p.colRent,
                  p.colDeductions,
                  p.colNet,
                  p.colAttendance,
                  p.colVehicle,
                  p.payslip,
                ].map((h) => (
                  <th key={h} className="px-3 py-3 text-start font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {open.lines.map((l) => (
                <tr key={l.driverId} className="border-t border-[#E1E8E4]">
                  <td className="px-3 py-3">
                    <p className="font-bold">
                      {lang === 'ar' ? l.nameAr : l.nameEn}
                    </p>
                    <p className="font-mono text-xs text-[#6B7C74]">{l.code}</p>
                  </td>
                  <td className="px-3 py-3">{catLabel(lang, l.category)}</td>
                  <td className="px-3 py-3">
                    {platformLabel(lang, l.platform)}
                  </td>
                  <td className="px-3 py-3 font-semibold">
                    {fmt(l.orders, lang)}
                    {l.targetOrders !== null &&
                      ` / ${fmt(l.targetOrders, lang)}`}
                  </td>
                  <td className="px-3 py-3">{money(l.baseAmount)}</td>
                  <td className="px-3 py-3">
                    {l.ordersBonus > 0 ? `+${money(l.ordersBonus)}` : '—'}
                  </td>
                  <td className="px-3 py-3">
                    {l.ordersDeduction > 0
                      ? `-${money(l.ordersDeduction)}`
                      : '—'}
                  </td>
                  <td className="px-3 py-3">
                    {l.packageDeduction > 0
                      ? `-${money(l.packageDeduction)}`
                      : '—'}
                  </td>
                  <td className="px-3 py-3">
                    {l.otherDeductionsTotal > 0
                      ? `-${money(l.otherDeductionsTotal)}`
                      : '—'}
                    {l.advancesTotal > 0 && seeSalary && (
                      <span className="block text-xs text-[#6B7C74]">
                        {p.colAdvances}: {money(l.advancesTotal)}
                      </span>
                    )}
                    {l.advisoryTotal > 0 && seeSalary && (
                      <span className="block text-xs text-amber-800">
                        {p.advisoryPending}: {money(l.advisoryTotal)}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 font-extrabold text-[#0B4A36]">
                    {money(l.netPayroll)}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    {l.attendance
                      ? `${fmt(l.attendance.present, lang)}✓ · ${fmt(l.attendance.absent, lang)}✗ · ${fmt(l.attendance.rate, lang)}%`
                      : '—'}
                  </td>
                  <td className="px-3 py-3">{l.vehiclePlate ?? '—'}</td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      data-testid={`payslip-${l.code}`}
                      disabled={!canViewPayslip(role)}
                      title={p.supervisorLimited}
                      onClick={() => setPayslip({ run: open, line: l })}
                      className="flex items-center gap-1.5 rounded-xl border border-[#0B4A36] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FileText className="size-3.5" aria-hidden />
                      {p.payslip}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {open.lines.length === 0 && (
            <p className="p-8 text-center text-sm text-[#6B7C74]">
              {p.calculate} — {p.statuses.draft}
            </p>
          )}
        </section>

        {/* Lines cards (mobile) */}
        <section className="space-y-3 md:hidden">
          {open.lines.map((l) => (
            <div key={l.driverId} className={card}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold">
                    {lang === 'ar' ? l.nameAr : l.nameEn}
                  </p>
                  <p className="text-xs text-[#6B7C74]">
                    {l.code} · {catLabel(lang, l.category)} ·{' '}
                    {platformLabel(lang, l.platform)}
                  </p>
                </div>
                <p className="font-extrabold text-[#0B4A36]">
                  {money(l.netPayroll)}
                </p>
              </div>
              <p className="mt-2 text-sm">
                {p.colOrders}: {fmt(l.orders, lang)}
                {l.targetOrders !== null && ` / ${fmt(l.targetOrders, lang)}`}
                {l.vehiclePlate ? ` · ${l.vehiclePlate}` : ''}
              </p>
              <button
                type="button"
                disabled={!canViewPayslip(role)}
                onClick={() => setPayslip({ run: open, line: l })}
                className="mt-3 flex items-center gap-1.5 rounded-xl border border-[#0B4A36] bg-white px-3 py-2 text-xs font-bold text-[#0B4A36] disabled:opacity-40"
              >
                <FileText className="size-3.5" aria-hidden />
                {p.payslip}
              </button>
            </div>
          ))}
        </section>

        <section className={`${card} vn-no-print`}>
          <h3 className="font-bold text-[#0B4A36]">{p.runHistory}</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {open.history.map((h, i) => (
              <li key={i} className="flex flex-wrap gap-2">
                <span className="font-mono text-xs">{h.at.slice(0, 10)}</span>
                <span className="font-semibold">{h.action}</span>
                <span className="text-[#6B7C74]">
                  {h.from ?? '—'} → {h.to} · {h.actorLabel}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {payslip && (
          <PayslipOverlay
            lang={lang}
            run={payslip.run}
            line={payslip.line}
            onClose={() => setPayslip(null)}
            onAudit={onAudit}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="text-lg font-extrabold text-[#0B4A36]">{p.runsTitle}</h2>
        <p className="mt-1 text-sm text-[#6B7C74]">{p.runsNote}</p>
        {!seeSalary && (
          <p className="mt-2 rounded-xl bg-[#FEF8E6] px-3 py-2 text-sm text-[#5c430f]">
            {p.supervisorLimited}
          </p>
        )}
        <div className="vn-no-print mt-4 flex flex-wrap items-end gap-2">
          <label className="text-sm font-semibold text-[#0B4A36]">
            {p.periodMonth}
            <input
              type="month"
              value={newPeriod}
              onChange={(e) => setNewPeriod(e.target.value)}
              className="mt-1 block rounded-xl border border-[#E1E8E4] px-3 py-2.5 text-sm font-bold outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
            />
          </label>
          <button
            type="button"
            data-testid="create-run"
            disabled={!canCreateRun(role) || !newPeriod}
            title={p.supervisorLimited}
            onClick={() =>
              act(() => {
                const err = onCreate(newPeriod);
                if (!err) setNewPeriod('');
                return err;
              })
            }
            className={btnGold}
          >
            <Plus className="size-4" aria-hidden />
            {p.createRun}
          </button>
        </div>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800"
          >
            {error}
          </p>
        )}
      </section>

      <section className="space-y-3">
        {sorted.map((run) => (
          <div
            key={run.id}
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="min-w-36">
              <p className="text-lg font-extrabold text-[#0B4A36]">
                {run.period}
              </p>
              <StatusBadge run={run} lang={lang} />
            </div>
            <dl className="grid flex-1 grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <div>
                <dt className="text-xs text-[#6B7C74]">{p.driversCount}</dt>
                <dd className="font-bold">{fmt(run.totals.drivers, lang)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7C74]">{p.orders}</dt>
                <dd className="font-bold">{fmt(run.totals.orders, lang)}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7C74]">{p.totalNet}</dt>
                <dd className="font-extrabold text-[#0B4A36]">
                  {money(run.totals.netPayroll)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B7C74]">{p.createdBy}</dt>
                <dd className="font-semibold">
                  {run.createdBy} · {run.createdAt.slice(0, 10)}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              data-testid={`open-run-${run.period}`}
              onClick={() => setOpenId(run.id)}
              className={btnEmerald}
            >
              {p.openRun}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}

/* ── Payslip (master prompt 5.5) ─────────────────────────────────────── */

export function PayslipOverlay({
  lang,
  run,
  line,
  onClose,
  onAudit,
}: {
  lang: Lang;
  run: PayrollRun;
  line: PayrollRunLine;
  onClose: () => void;
  onAudit: AuditFn;
}) {
  const t = L[lang];
  const p = P4[lang];
  const slip = buildPayslip(run, line);
  const money = (n: number) => `${fmt(n, lang)} ${t.sar}`;

  const print = () => {
    onAudit(
      'payslip_printed',
      'payroll',
      slip.docNumber,
      `طباعة قسيمة راتب ${slip.docNumber} (تجريبية)`,
      `Printed demo payslip ${slip.docNumber}`,
    );
    document.body.classList.add('vn-printing-payslip');
    const cleanup = () => {
      document.body.classList.remove('vn-printing-payslip');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => window.print(), 60);
    setTimeout(cleanup, 4000);
  };

  return createPortal(
    <div
      className="vn-payslip-overlay fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={p.payslipTitle}
      dir={t.dir}
      lang={lang}
    >
      <div className="mx-auto max-w-2xl">
        <div className="vn-no-print mb-3 flex gap-2">
          <button type="button" onClick={print} className={btnGold}>
            <Printer className="size-4" aria-hidden />
            {p.printPayslip}
          </button>
          <button type="button" onClick={onClose} className={btnOutline}>
            <X className="size-4" aria-hidden />
            {p.close}
          </button>
        </div>

        <article
          data-testid="payslip"
          className="vn-print-area relative overflow-hidden rounded-2xl bg-white p-5 shadow-xl sm:p-7"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 flex rotate-[-18deg] items-center justify-center text-3xl font-extrabold tracking-widest text-[#0B4A36]/10"
          >
            DEMO DATA
          </span>
          <header className="relative flex items-start justify-between gap-4 border-b-2 border-[#E8B04B] pb-4">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/vivantia-nova-lockup.png"
                alt="VIVANTIA NOVA"
                className="w-36 rounded-lg"
              />
              <p className="mt-2 font-extrabold text-[#0B4A36]">
                فيفانتيا نوفا · VIVANTIA NOVA
              </p>
              <p className="mt-1 text-xs font-semibold text-red-700">
                {p.crVatRequired}
              </p>
            </div>
            <div className="flex size-24 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-[#E8B04B] bg-[#FEF8E6] p-2 text-center text-[10px] font-bold text-[#5c430f]">
              {p.qrRequired}
            </div>
          </header>

          <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-extrabold text-[#0B4A36]">
              {p.payslipTitle}
            </h3>
            <span className="rounded-full bg-[#E8B04B] px-2.5 py-0.5 text-xs font-bold text-[#00261A]">
              {p.demoWatermark}
            </span>
          </div>
          <p className="relative mt-1 text-sm text-[#6B7C74]">
            {p.runPeriod}: <strong>{slip.period}</strong> · {p.docNo}:{' '}
            <strong className="font-mono">{slip.docNumber}</strong> ·{' '}
            {p.statuses[slip.runStatus]}
          </p>

          <dl className="relative mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            {[
              [lang === 'ar' ? 'الاسم (عربي)' : 'Name (AR)', slip.nameAr],
              [lang === 'ar' ? 'الاسم (إنجليزي)' : 'Name (EN)', slip.nameEn],
              [t.code, slip.driverCode],
              [p.colCategory, catLabel(lang, slip.category)],
              [p.joinDate, slip.joinDate],
              [
                p.supervisor,
                lang === 'ar' ? slip.supervisorAr : slip.supervisorEn,
              ],
              [p.iqamaMasked, slip.iqamaMasked],
              [p.ibanMasked, slip.ibanMasked],
              [
                p.colOrders,
                `${fmt(slip.orders, lang)}${slip.targetOrders !== null ? ` / ${fmt(slip.targetOrders, lang)}` : ''}`,
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[#6B7C74]">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <h4 className="relative mt-5 font-bold text-[#0B4A36]">
            {p.earnings}
          </h4>
          <dl className="relative mt-1 space-y-1 text-sm">
            {slip.earnings.map((l) => (
              <div key={l.key} className="flex justify-between gap-3">
                <dt>{lang === 'ar' ? l.labelAr : l.labelEn}</dt>
                <dd className="font-semibold">{money(l.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-[#E1E8E4] pt-1 font-bold">
              <dt>{p.totalEarnings}</dt>
              <dd>{money(slip.totalEarnings)}</dd>
            </div>
          </dl>

          <h4 className="relative mt-4 font-bold text-[#0B4A36]">
            {p.deductions}
          </h4>
          <dl className="relative mt-1 space-y-1 text-sm">
            {slip.deductions.length === 0 && (
              <div className="flex justify-between gap-3">
                <dt>—</dt>
                <dd className="font-semibold">{money(0)}</dd>
              </div>
            )}
            {slip.deductions.map((l) => (
              <div key={l.key} className="flex justify-between gap-3">
                <dt>
                  {lang === 'ar' ? l.labelAr : l.labelEn}
                  {l.reference && (
                    <span className="ms-2 font-mono text-xs text-[#6B7C74]">
                      {p.reference}: {l.reference}
                    </span>
                  )}
                </dt>
                <dd className="font-semibold">-{money(l.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-[#E1E8E4] pt-1 font-bold">
              <dt>{p.totalDeductions}</dt>
              <dd>-{money(slip.totalDeductions)}</dd>
            </div>
          </dl>

          <div className="relative mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#00261A] px-5 py-4">
            <span className="font-bold text-[#F8F6EE]">{p.netPayable}</span>
            <span className="text-2xl font-extrabold text-[#E8B04B]">
              {money(slip.netPayable)}
            </span>
          </div>

          <div className="relative mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
            {[
              [p.preparedBy, slip.preparedBy ?? '—'],
              [p.approvedByLabel, slip.approvedBy ?? '—'],
              [p.driverSignature, ''],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs text-[#6B7C74]">{label}</p>
                <p className="mt-4 border-b border-[#0B4A36]/40 pb-1 font-semibold">
                  {value || '\u00A0'}
                </p>
                <p className="mt-1 text-xs text-[#6B7C74]">
                  {p.date}: ____________
                </p>
              </div>
            ))}
          </div>
        </article>
      </div>
    </div>,
    document.body,
  );
}

/* ── Reports module ──────────────────────────────────────────────────── */

export interface ReportsModuleProps {
  lang: Lang;
  role: Role;
  runs: PayrollRun[];
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  violations: ViolationRecord[];
  /** Phase 5 finance data for expense/maintenance/platform sections. */
  finance?: FinanceState;
  onAudit: AuditFn;
}

function BarRows({
  rows,
  lang,
  money,
}: {
  rows: { label: string; value: number; detail: string }[];
  lang: Lang;
  money: (n: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span className="font-semibold">{r.label}</span>
            <span className="font-bold text-[#0B4A36]">
              {money(r.value)}{' '}
              <span className="text-xs font-normal text-[#6B7C74]">
                {r.detail}
              </span>
            </span>
          </div>
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#EEF5F1]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0B4A36] to-[#E8B04B]"
              style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
            />
          </div>
          <span className="sr-only">{fmt(r.value, lang)}</span>
        </div>
      ))}
      {rows.length === 0 && <p className="text-sm text-[#6B7C74]">—</p>}
    </div>
  );
}

export function ReportsModule({
  lang,
  role,
  runs,
  drivers,
  vehicles,
  violations,
  finance,
  onAudit,
}: ReportsModuleProps) {
  const t = L[lang];
  const p = P4[lang];
  const seeSalary = can(role, 'view_salary');
  const money = (n: number) => (seeSalary ? `${fmt(n, lang)} ${t.sar}` : MASK);

  const byMonth = aggregateByMonth(runs);
  const latest = [...runs].sort((a, b) => b.period.localeCompare(a.period))[0];
  const latestLines = latest?.lines ?? [];
  const byCategory = aggregateByCategory(latestLines);
  const byPlatform = aggregateByPlatform(latestLines);
  const dedTotals = deductionTotalsBySource(latestLines);
  const p5 = P5[lang];
  const expTotals = finance ? expenseTotals(finance.expenses) : null;
  const maintByVehicle = finance
    ? maintenanceCostByVehicle(finance.maintenance)
    : [];
  const platformRows = finance
    ? platformSummaries(drivers, finance.expenses, finance.platformSettings)
    : [];
  const plateOf = (id: string) => {
    const v = vehicles.find((x) => x.id === id);
    return v ? (lang === 'ar' ? v.plateAr : v.plateEn) : id;
  };

  const violationRows = useMemo(() => {
    const map = new Map<
      string,
      { type: string; status: string; count: number; amount: number }
    >();
    for (const v of violations) {
      const key = `${v.type}|${v.status}`;
      const row = map.get(key) ?? {
        type: v.type,
        status: v.status,
        count: 0,
        amount: 0,
      };
      row.count += 1;
      row.amount += v.amount;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }, [violations]);

  const expiryRows = [
    {
      label: p.iqama,
      expiring: drivers.filter(
        (d) => d.iqamaExpiryInDays >= 0 && d.iqamaExpiryInDays <= 30,
      ).length,
      expired: drivers.filter((d) => d.iqamaExpiryInDays < 0).length,
    },
    {
      label: p.licence,
      expiring: drivers.filter(
        (d) => d.licenseExpiryInDays >= 0 && d.licenseExpiryInDays <= 30,
      ).length,
      expired: drivers.filter((d) => d.licenseExpiryInDays < 0).length,
    },
    {
      label: p.contract,
      expiring: drivers.filter(
        (d) => d.contractExpiryInDays >= 0 && d.contractExpiryInDays <= 30,
      ).length,
      expired: drivers.filter((d) => d.contractExpiryInDays < 0).length,
    },
    {
      label: p.vehicleDocs,
      expiring: vehicles.filter((v) =>
        [
          v.insuranceExpiryInDays,
          v.inspectionExpiryInDays,
          v.registrationExpiryInDays,
        ].some((d) => d >= 0 && d <= 30),
      ).length,
      expired: vehicles.filter((v) =>
        [
          v.insuranceExpiryInDays,
          v.inspectionExpiryInDays,
          v.registrationExpiryInDays,
        ].some((d) => d < 0),
      ).length,
    },
  ];

  const exportReport = () => {
    if (!canExportPayroll(role)) return;
    onAudit(
      'report_export',
      'reports',
      'payroll-report',
      'تصدير تقرير رواتب CSV (تجريبي)',
      'Exported demo payroll report CSV',
    );
    downloadCsv('vivantia-nova-payroll-report-demo.csv', [
      [
        'section',
        'key',
        'drivers_or_count',
        'orders',
        'gross_sar',
        'deductions_sar',
        'net_sar',
      ],
      ...byMonth.map((r) => [
        'by_month',
        `${r.period} (${r.status})`,
        r.drivers,
        r.orders,
        r.grossEarnings,
        r.totalDeductions,
        r.netPayroll,
      ]),
      ...byCategory.map((r) => [
        'by_category_latest',
        r.key,
        r.drivers,
        r.orders,
        r.grossEarnings,
        r.totalDeductions,
        r.netPayroll,
      ]),
      ...byPlatform.map((r) => [
        'by_platform_latest',
        r.key,
        r.drivers,
        r.orders,
        r.grossEarnings,
        r.totalDeductions,
        r.netPayroll,
      ]),
      ...latestLines.map((l) => [
        'cost_per_driver_latest',
        `${l.code} ${l.nameEn}`,
        1,
        l.orders,
        l.grossEarnings,
        l.totalDeductions,
        l.netPayroll,
      ]),
      ...dedTotals.map((r) => [
        'deductions_by_type_latest',
        r.source,
        r.count,
        '',
        '',
        r.amount,
        '',
      ]),
      ...(expTotals
        ? [
            ...expTotals.byCategory.map((r) => [
              'expenses_by_category',
              r.key,
              r.count,
              '',
              '',
              r.total,
              '',
            ]),
            ...expTotals.byMonth.map((r) => [
              'expenses_by_month',
              r.key,
              r.count,
              '',
              '',
              r.total,
              '',
            ]),
            ...expTotals.byVehicle.map((r) => [
              'expenses_by_vehicle',
              plateOf(r.key),
              r.count,
              '',
              '',
              r.total,
              '',
            ]),
            ...expTotals.byPlatform.map((r) => [
              'expenses_by_platform',
              r.key,
              r.count,
              '',
              '',
              r.total,
              '',
            ]),
          ]
        : []),
      ...maintByVehicle.map((r) => [
        'maintenance_cost_by_vehicle',
        plateOf(r.vehicleId),
        r.count,
        '',
        '',
        r.total,
        '',
      ]),
      ...platformRows.map((r) => [
        'platform_summary',
        r.code,
        r.activeDrivers,
        r.orders,
        r.estimatedCycleValue ?? 'REQUIRED',
        r.expenseTotal,
        '',
      ]),
    ]);
  };

  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="me-auto">
            <h2 className="text-lg font-extrabold text-[#0B4A36]">
              {p.reportsTitle}
            </h2>
            <p className="mt-1 text-sm text-[#6B7C74]">{p.reportsNote}</p>
            {latest && (
              <p className="mt-1 text-sm font-semibold text-[#0B4A36]">
                {p.latestRun}: {latest.period} · {p.statuses[latest.status]}
              </p>
            )}
          </div>
          <button
            type="button"
            data-testid="export-report"
            disabled={!canExportPayroll(role)}
            title={p.supervisorLimited}
            onClick={exportReport}
            className={`${btnOutline} vn-no-print`}
          >
            <Download className="size-4" aria-hidden />
            {p.exportReportCsv}
          </button>
          <button
            type="button"
            onClick={() => {
              onAudit(
                'report_printed',
                'reports',
                'payroll-report',
                'طباعة تقرير الرواتب (تجريبي)',
                'Printed demo payroll report',
              );
              window.print();
            }}
            className={`${btnEmerald} vn-no-print`}
          >
            <Printer className="size-4" aria-hidden />
            {p.printReport}
          </button>
        </div>
        {!seeSalary && (
          <p className="mt-3 rounded-xl bg-[#FEF8E6] px-3 py-2 text-sm text-[#5c430f]">
            {p.supervisorLimited}
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className={card}>
          <h3 className="mb-3 font-bold text-[#0B4A36]">{p.byMonth}</h3>
          <BarRows
            lang={lang}
            money={money}
            rows={byMonth.map((r) => ({
              label: `${r.period} · ${p.statuses[r.status]}`,
              value: r.netPayroll,
              detail: `${fmt(r.drivers, lang)} ${p.driversCount} · ${fmt(r.orders, lang)} ${p.orders}`,
            }))}
          />
        </section>
        <section className={card}>
          <h3 className="mb-3 font-bold text-[#0B4A36]">{p.byCategory}</h3>
          <BarRows
            lang={lang}
            money={money}
            rows={byCategory.map((r) => ({
              label: catLabel(lang, r.key as PayrollRunLine['category']),
              value: r.netPayroll,
              detail: `${fmt(r.drivers, lang)} ${p.driversCount}`,
            }))}
          />
          <h3 className="mb-3 mt-6 font-bold text-[#0B4A36]">{p.byPlatform}</h3>
          <BarRows
            lang={lang}
            money={money}
            rows={byPlatform.map((r) => ({
              label: platformLabel(lang, r.key),
              value: r.netPayroll,
              detail: `${fmt(r.drivers, lang)} ${p.driversCount}`,
            }))}
          />
        </section>
      </div>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <h3 className="px-5 pt-4 font-bold text-[#0B4A36]">
          {p.costPerDriver}
        </h3>
        <table className="mt-2 w-full min-w-[720px] text-sm">
          <thead>
            <tr className="bg-[#0B4A36] text-[#F8F6EE]">
              {[
                p.colDriver,
                p.colCategory,
                p.colPlatform,
                p.orders,
                p.gross,
                p.totalDeductions,
                p.colNet,
              ].map((h) => (
                <th key={h} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {latestLines.map((l) => (
              <tr key={l.driverId} className="border-t border-[#E1E8E4]">
                <td className="px-4 py-3 font-bold">
                  {lang === 'ar' ? l.nameAr : l.nameEn}{' '}
                  <span className="font-mono text-xs font-normal text-[#6B7C74]">
                    {l.code}
                  </span>
                </td>
                <td className="px-4 py-3">{catLabel(lang, l.category)}</td>
                <td className="px-4 py-3">{platformLabel(lang, l.platform)}</td>
                <td className="px-4 py-3 font-semibold">
                  {fmt(l.orders, lang)}
                </td>
                <td className="px-4 py-3">{money(l.grossEarnings)}</td>
                <td className="px-4 py-3">-{money(l.totalDeductions)}</td>
                <td className="px-4 py-3 font-extrabold text-[#0B4A36]">
                  {money(l.netPayroll)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className={card}>
          <h3 className="mb-3 font-bold text-[#0B4A36]">{p.deductionTotals}</h3>
          <ul className="space-y-2 text-sm">
            {dedTotals.map((r) => (
              <li key={r.source} className="flex justify-between gap-2">
                <span className="font-mono text-xs">{r.source}</span>
                <span>
                  {fmt(r.count, lang)} ·{' '}
                  <strong className="text-[#0B4A36]">{money(r.amount)}</strong>
                </span>
              </li>
            ))}
            {dedTotals.length === 0 && <li className="text-[#6B7C74]">—</li>}
          </ul>
        </section>
        <section className={card}>
          <h3 className="mb-3 font-bold text-[#0B4A36]">{p.violationTotals}</h3>
          <ul className="space-y-2 text-sm">
            {violationRows.map((r) => (
              <li
                key={`${r.type}-${r.status}`}
                className="flex justify-between gap-2"
              >
                <span className="font-mono text-xs">
                  {r.type} · {r.status}
                </span>
                <span>
                  {fmt(r.count, lang)} ·{' '}
                  <strong className="text-[#0B4A36]">{money(r.amount)}</strong>
                </span>
              </li>
            ))}
            {violationRows.length === 0 && (
              <li className="text-[#6B7C74]">—</li>
            )}
          </ul>
        </section>
        <section className={card}>
          <h3 className="mb-3 font-bold text-[#0B4A36]">{p.expirySummary}</h3>
          <ul className="space-y-2 text-sm">
            {expiryRows.map((r) => (
              <li key={r.label} className="flex justify-between gap-2">
                <span className="font-semibold">{r.label}</span>
                <span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                    {p.expiring30}: {fmt(r.expiring, lang)}
                  </span>{' '}
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900">
                    {p.expired}: {fmt(r.expired, lang)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {expTotals && (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className={card}>
              <h3 className="mb-3 font-bold text-[#0B4A36]">
                {p5.reportsExpensesByCategory}
              </h3>
              <BarRows
                lang={lang}
                money={money}
                rows={expTotals.byCategory.map((r) => ({
                  label: p5.categories[r.key],
                  value: r.total,
                  detail: `${fmt(r.count, lang)}`,
                }))}
              />
              <h3 className="mb-3 mt-6 font-bold text-[#0B4A36]">
                {p5.reportsExpensesByMonth}
              </h3>
              <BarRows
                lang={lang}
                money={money}
                rows={expTotals.byMonth.map((r) => ({
                  label: r.key,
                  value: r.total,
                  detail: `${fmt(r.count, lang)}`,
                }))}
              />
            </section>
            <section className={card}>
              <h3 className="mb-3 font-bold text-[#0B4A36]">
                {p5.reportsExpensesByVehicle}
              </h3>
              <BarRows
                lang={lang}
                money={money}
                rows={expTotals.byVehicle.map((r) => ({
                  label: plateOf(r.key),
                  value: r.total,
                  detail: `${fmt(r.count, lang)}`,
                }))}
              />
              <h3 className="mb-3 mt-6 font-bold text-[#0B4A36]">
                {p5.reportsExpensesByPlatform}
              </h3>
              <BarRows
                lang={lang}
                money={money}
                rows={expTotals.byPlatform.map((r) => ({
                  label: platformLabel(lang, r.key),
                  value: r.total,
                  detail: `${fmt(r.count, lang)}`,
                }))}
              />
            </section>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className={card}>
              <h3 className="mb-3 font-bold text-[#0B4A36]">
                {p5.reportsMaintenanceByVehicle}
              </h3>
              <BarRows
                lang={lang}
                money={money}
                rows={maintByVehicle.map((r) => ({
                  label: plateOf(r.vehicleId),
                  value: r.total,
                  detail: `${fmt(r.count, lang)}`,
                }))}
              />
            </section>
            <section className={card}>
              <h3 className="mb-3 font-bold text-[#0B4A36]">
                {p5.reportsPlatformSummary}
              </h3>
              <ul className="space-y-2 text-sm">
                {platformRows.map((r) => (
                  <li
                    key={r.code}
                    className="flex flex-wrap justify-between gap-2"
                  >
                    <span className="font-semibold">
                      {platformLabel(lang, r.code)}
                    </span>
                    <span>
                      {fmt(r.activeDrivers, lang)} {p5.activeDrivers} ·{' '}
                      {fmt(r.orders, lang)} {p.orders} ·{' '}
                      <strong className="text-[#0B4A36]">
                        {r.estimatedCycleValue === null
                          ? p5.required
                          : money(r.estimatedCycleValue)}
                      </strong>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-[#6B7C74]">{p5.payrollContext}</p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 5: Expenses, Maintenance, Platforms.
 * Demo data only (shared local state in portal.tsx, localStorage,
 * resettable). RBAC: Supervisor amounts masked + no expense
 * create/approve/export; Accountant runs finance but is read-only on
 * maintenance/platform assignment and cannot approve payroll (Phase 4);
 * platform settings Admin/GM only, rates seed as REQUIRED (not in spec).
 * Driver-borne advance/maintenance expenses create pending advisory
 * deductions only — never a silent pay deduction.
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  BadgeCheck,
  Download,
  Pencil,
  Plus,
  Receipt,
  Wrench,
  X,
} from 'lucide-react';

import type { DemoDriver } from '~/lib/drivers/demo-data';
import {
  canApproveExpense,
  canAssignPlatform,
  canCreateExpense,
  canEditPlatformSettings,
  canExportFinance,
  canManageMaintenance,
  canMarkExpensePaid,
  canViewAmounts,
  EXPENSE_CATEGORIES,
  expenseTotals,
  filterExpenses,
  maintenanceDue,
  PLATFORM_CODES,
  platformSummaries,
  validateExpense,
  type ExpenseCategory,
  type ExpenseError,
  type ExpenseRecord,
  type ExpenseStatus,
  type FinanceState,
  type MaintenanceRecord,
  type MaintenanceStatus,
  type MaintenanceType,
  type PlatformCode,
  type PlatformSettings,
} from '~/lib/drivers/finance';
import { todayIso, type DemoVehicle } from '~/lib/drivers/operations';
import type { Role } from '~/lib/drivers/permissions';

import { fmt, L, P5, type Lang } from './labels';
import type { AuditFn } from './payroll';

export interface FinanceProps {
  lang: Lang;
  role: Role;
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  finance: FinanceState;
  onUpsertExpense: (e: ExpenseRecord, isNew: boolean) => void;
  onExpenseAction: (
    id: string,
    action: 'approve' | 'reject' | 'mark_paid',
  ) => ExpenseError | null;
  onUpsertMaintenance: (m: MaintenanceRecord, isNew: boolean) => void;
  onStartMaintenance: (id: string) => void;
  onCancelMaintenance: (id: string) => void;
  onCompleteMaintenance: (
    id: string,
    input: { date: string; cost: number; odometerKm: number },
  ) => ExpenseError | null;
  onAssignPlatform: (driverId: string, platform: PlatformCode) => void;
  onSavePlatformSettings: (s: PlatformSettings) => void;
  onAudit: AuditFn;
}

const MASK = '••••••';
const inputCls =
  'w-full rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50 disabled:opacity-40';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnEmerald =
  'flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#0E5B43] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const btnSmall =
  'rounded-lg border border-[#0B4A36] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const card =
  'rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const blob = new Blob(
    [
      '\uFEFF# VIVANTIA NOVA finance export — DEMO DATA\n',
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

const driverName = (drivers: DemoDriver[], id: string | null, lang: Lang) => {
  const d = drivers.find((x) => x.id === id);
  return d ? (lang === 'ar' ? d.nameAr : d.nameEn) : '—';
};
const vehiclePlate = (
  vehicles: DemoVehicle[],
  id: string | null,
  lang: Lang,
) => {
  const v = vehicles.find((x) => x.id === id);
  return v ? (lang === 'ar' ? v.plateAr : v.plateEn) : '—';
};

function Kpis({
  items,
}: {
  items: { label: string; value: string; danger?: boolean }[];
}) {
  return (
    <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {items.map((k) => (
        <div
          key={k.label}
          className="rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm"
        >
          <p className="text-xs font-medium text-[#6B7C74]">{k.label}</p>
          <p
            className={`mt-1 truncate text-xl font-extrabold sm:text-2xl ${
              k.danger ? 'text-red-700' : 'text-[#0C1F18]'
            }`}
          >
            {k.value}
          </p>
        </div>
      ))}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-[#0B4A36]">{label}</span>
      {children}
    </label>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start gap-3">
          <h2 className="flex-1 text-lg font-extrabold text-[#0B4A36]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl border border-[#E1E8E4] p-2 hover:bg-[#EEF5F1]"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const statusCls = (s: ExpenseStatus | MaintenanceStatus) =>
  s === 'paid' || s === 'completed'
    ? 'bg-emerald-100 text-emerald-900'
    : s === 'approved' || s === 'in_progress'
      ? 'bg-[#0B4A36] text-[#F8F6EE]'
      : s === 'pending' || s === 'scheduled'
        ? 'bg-amber-100 text-amber-900'
        : 'bg-gray-200 text-gray-700';

/* ── Expenses module ─────────────────────────────────────────────────── */

export function ExpensesModule(props: FinanceProps) {
  const { lang, role, drivers, vehicles, finance } = props;
  const t = L[lang];
  const p = P5[lang];
  const seeAmounts = canViewAmounts(role);
  const money = (n: number) => (seeAmounts ? `${fmt(n, lang)} ${t.sar}` : MASK);
  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all');
  const [status, setStatus] = useState<ExpenseStatus | 'all'>('all');
  const [month, setMonth] = useState('');
  const [vehicleId, setVehicleId] = useState('all');
  const [driverId, setDriverId] = useState('all');
  const [platform, setPlatform] = useState<PlatformCode | 'all'>('all');
  const [editing, setEditing] = useState<ExpenseRecord | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(
    () => expenseTotals(finance.expenses),
    [finance.expenses],
  );
  const rows = useMemo(
    () =>
      filterExpenses(finance.expenses, {
        category,
        status,
        month: month || undefined,
        vehicleId,
        driverId,
        platform,
      }).sort((a, b) => b.date.localeCompare(a.date)),
    [finance.expenses, category, status, month, vehicleId, driverId, platform],
  );
  const thisMonth = todayIso().slice(0, 7);
  const thisMonthTotal = finance.expenses
    .filter(
      (e) =>
        e.date.startsWith(thisMonth) &&
        (e.status === 'approved' || e.status === 'paid'),
    )
    .reduce((s, e) => s + e.amount, 0);

  const act = (id: string, action: 'approve' | 'reject' | 'mark_paid') => {
    const err = props.onExpenseAction(id, action);
    setError(err ? p.errors[err] : null);
  };

  const exportCsv = () => {
    if (!canExportFinance(role)) return;
    props.onAudit(
      'expense_export',
      'expenses',
      'drivers-portal',
      `تصدير CSV مصروفات تجريبية (${rows.length} سجل)`,
      `Exported demo expenses CSV (${rows.length} records)`,
    );
    downloadCsv('vivantia-nova-expenses-demo.csv', [
      [
        'id',
        'date',
        'category',
        'amount_sar',
        'status',
        'bearer',
        'driver',
        'vehicle',
        'platform',
        'note_en',
        'receipt_name',
      ],
      ...rows.map((e) => [
        e.id,
        e.date,
        e.category,
        e.amount,
        e.status,
        e.bearer,
        driverName(drivers, e.driverId, 'en'),
        vehiclePlate(vehicles, e.vehicleId, 'en'),
        e.platform ?? '',
        e.noteEn,
        e.receiptName ?? '',
      ]),
    ]);
  };

  return (
    <div>
      <section className={`${card} mb-5`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="me-auto">
            <h2 className="text-lg font-extrabold text-[#0B4A36]">
              {p.expensesTitle}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-[#6B7C74]">
              {p.expensesNote}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0B4A36]">
              {role === 'supervisor' ? p.supervisorMasked : p.accountantFinance}
            </p>
          </div>
          <button
            type="button"
            data-testid="export-expenses"
            disabled={!canExportFinance(role)}
            title={canExportFinance(role) ? undefined : p.restricted}
            onClick={exportCsv}
            className={btnOutline}
          >
            <Download className="size-4" aria-hidden /> {p.exportCsv}
          </button>
          <button
            type="button"
            data-testid="add-expense"
            disabled={!canCreateExpense(role)}
            title={canCreateExpense(role) ? undefined : p.restricted}
            onClick={() => setEditing('new')}
            className={btnGold}
          >
            <Plus className="size-4" aria-hidden /> {p.addExpense}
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

      <Kpis
        items={[
          { label: p.totalCounted, value: money(totals.countedTotal) },
          {
            label: p.pendingTotal,
            value: money(totals.pendingTotal),
            danger: totals.pendingCount > 0,
          },
          { label: p.pendingCount, value: fmt(totals.pendingCount, lang) },
          { label: p.thisMonth, value: money(thisMonthTotal) },
          { label: p.category, value: fmt(totals.byCategory.length, lang) },
        ]}
      />

      <section className={`${card} mb-4`}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Field label={p.category}>
            <select
              aria-label={p.category}
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as ExpenseCategory | 'all')
              }
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {p.categories[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={p.status}>
            <select
              aria-label={p.status}
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as ExpenseStatus | 'all')
              }
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {(Object.keys(p.expenseStatuses) as ExpenseStatus[]).map((s) => (
                <option key={s} value={s}>
                  {p.expenseStatuses[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={p.month}>
            <input
              aria-label={p.month}
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label={p.vehicle}>
            <select
              aria-label={p.vehicle}
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {lang === 'ar' ? v.plateAr : v.plateEn}
                </option>
              ))}
            </select>
          </Field>
          <Field label={p.driver}>
            <select
              aria-label={p.driver}
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ar' ? d.nameAr : d.nameEn}
                </option>
              ))}
            </select>
          </Field>
          <Field label={p.platform}>
            <select
              aria-label={p.platform}
              value={platform}
              onChange={(e) =>
                setPlatform(e.target.value as PlatformCode | 'all')
              }
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {PLATFORM_CODES.map((c) => (
                <option key={c} value={c}>
                  {t.platforms[c]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <table
          className="w-full min-w-[900px] text-sm"
          data-testid="expenses-table"
        >
          <thead>
            <tr className="bg-[#0B4A36] text-[#F8F6EE]">
              {[
                p.date,
                p.category,
                p.note,
                p.driver,
                p.vehicle,
                p.platform,
                p.bearer,
                p.amount,
                p.status,
                '',
              ].map((h, i) => (
                <th key={i} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-[#E1E8E4]">
                <td className="whitespace-nowrap px-4 py-3">{e.date}</td>
                <td className="px-4 py-3 font-semibold">
                  {p.categories[e.category]}
                </td>
                <td className="px-4 py-3">
                  {lang === 'ar' ? e.noteAr : e.noteEn}
                  <span className="block text-xs text-[#6B7C74]">
                    <Receipt className="me-1 inline size-3.5" aria-hidden />
                    {e.receiptName ?? p.receiptNone}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {driverName(drivers, e.driverId, lang)}
                </td>
                <td className="px-4 py-3">
                  {vehiclePlate(vehicles, e.vehicleId, lang)}
                </td>
                <td className="px-4 py-3">
                  {e.platform ? t.platforms[e.platform] : '—'}
                </td>
                <td className="px-4 py-3">
                  {e.bearer === 'driver' ? p.driverBorne : p.company}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-extrabold text-[#0B4A36]">
                  {money(e.amount)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${statusCls(e.status)}`}
                  >
                    {p.expenseStatuses[e.status]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {e.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={!canApproveExpense(role)}
                          title={
                            canApproveExpense(role) ? undefined : p.restricted
                          }
                          onClick={() => act(e.id, 'approve')}
                          className={btnSmall}
                          data-action="approve-expense"
                        >
                          {p.approve}
                        </button>
                        <button
                          type="button"
                          disabled={!canApproveExpense(role)}
                          onClick={() => act(e.id, 'reject')}
                          className={btnSmall}
                        >
                          {p.reject}
                        </button>
                      </>
                    )}
                    {e.status === 'approved' && (
                      <button
                        type="button"
                        disabled={!canMarkExpensePaid(role)}
                        onClick={() => act(e.id, 'mark_paid')}
                        className={btnSmall}
                      >
                        {p.markPaid}
                      </button>
                    )}
                    {(e.status === 'pending' || e.status === 'rejected') && (
                      <button
                        type="button"
                        disabled={!canCreateExpense(role)}
                        onClick={() => setEditing(e)}
                        className={btnSmall}
                        aria-label={p.edit}
                      >
                        <Pencil className="size-3.5" aria-hidden />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-6 text-center text-[#6B7C74]"
                >
                  {p.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {editing && (
        <ExpenseForm
          props={props}
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ExpenseForm({
  props,
  initial,
  onClose,
}: {
  props: FinanceProps;
  initial: ExpenseRecord | null;
  onClose: () => void;
}) {
  const { lang, drivers, vehicles } = props;
  const t = L[lang];
  const p = P5[lang];
  const [date, setDate] = useState(initial?.date ?? todayIso());
  const [category, setCategory] = useState<ExpenseCategory>(
    initial?.category ?? 'fuel',
  );
  const [amount, setAmount] = useState(String(initial?.amount ?? ''));
  const [driverId, setDriverId] = useState(initial?.driverId ?? '');
  const [vehicleId, setVehicleId] = useState(initial?.vehicleId ?? '');
  const [platform, setPlatform] = useState(initial?.platform ?? '');
  const [bearer, setBearer] = useState<'company' | 'driver'>(
    initial?.bearer ?? 'company',
  );
  const [note, setNote] = useState(
    lang === 'ar' ? (initial?.noteAr ?? '') : (initial?.noteEn ?? ''),
  );
  const [receiptName, setReceiptName] = useState(initial?.receiptName ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const input = {
      amount: Number(amount),
      date,
      noteEn: note,
      category,
      bearer,
      driverId: driverId || null,
    };
    const err = validateExpense(input);
    if (err) {
      setError(p.errors[err]);
      return;
    }
    props.onUpsertExpense(
      {
        id: initial?.id ?? `exp-${Date.now().toString(36)}`,
        date,
        category,
        amount: Number(amount),
        driverId: driverId || null,
        vehicleId: vehicleId || null,
        platform: (platform || null) as PlatformCode | null,
        // Edited rejected/pending expenses return to pending for approval.
        status: 'pending',
        bearer,
        noteAr: lang === 'ar' ? note : (initial?.noteAr ?? note),
        noteEn: lang === 'en' ? note : (initial?.noteEn ?? note),
        receiptName: receiptName || null,
        maintenanceId: initial?.maintenanceId ?? null,
        createdBy: initial?.createdBy ?? `${props.role} (demo)`,
      },
      !initial,
    );
    onClose();
  };

  return (
    <Modal title={initial ? p.editExpense : p.addExpense} onClose={onClose}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={p.date}>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.category}>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className={inputCls}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {p.categories[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${p.amount} (${t.sar})`}>
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.bearer}>
          <select
            value={bearer}
            onChange={(e) => setBearer(e.target.value as 'company' | 'driver')}
            className={inputCls}
          >
            <option value="company">{p.company}</option>
            <option value="driver">{p.driverBorne}</option>
          </select>
        </Field>
        <Field label={p.driver}>
          <select
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            className={inputCls}
          >
            <option value="">—</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'ar' ? d.nameAr : d.nameEn} ({d.code})
              </option>
            ))}
          </select>
        </Field>
        <Field label={p.vehicle}>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className={inputCls}
          >
            <option value="">—</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {lang === 'ar' ? v.plateAr : v.plateEn}
              </option>
            ))}
          </select>
        </Field>
        <Field label={p.platform}>
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className={inputCls}
          >
            <option value="">—</option>
            {PLATFORM_CODES.map((c) => (
              <option key={c} value={c}>
                {t.platforms[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={p.receipt}>
          <input
            type="file"
            aria-label={p.receipt}
            onChange={(e) => setReceiptName(e.target.files?.[0]?.name ?? '')}
            className={inputCls}
          />
          {receiptName && (
            <span className="mt-1 block text-xs text-[#6B7C74]">
              {receiptName}
            </span>
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field label={p.note}>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800"
        >
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={save} className={btnEmerald}>
          {p.save}
        </button>
        <button type="button" onClick={onClose} className={btnOutline}>
          {p.cancel}
        </button>
      </div>
    </Modal>
  );
}

/* ── Maintenance module ──────────────────────────────────────────────── */

export function MaintenanceModule(props: FinanceProps) {
  const { lang, role, drivers, vehicles, finance } = props;
  const t = L[lang];
  const p = P5[lang];
  const seeAmounts = canViewAmounts(role);
  const money = (n: number) => (seeAmounts ? `${fmt(n, lang)} ${t.sar}` : MASK);
  const canManage = canManageMaintenance(role);
  const today = todayIso();
  const [status, setStatus] = useState<MaintenanceStatus | 'all'>('all');
  const [vehicleId, setVehicleId] = useState('all');
  const [editing, setEditing] = useState<MaintenanceRecord | 'new' | null>(
    null,
  );
  const [completing, setCompleting] = useState<MaintenanceRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const odometerOf = (id: string) =>
    vehicles.find((v) => v.id === id)?.odometerKm ?? 0;
  const dueOf = (m: MaintenanceRecord) =>
    maintenanceDue(m, today, odometerOf(m.vehicleId));
  const open = finance.maintenance.filter(
    (m) => m.status === 'scheduled' || m.status === 'in_progress',
  );
  const overdueCount = finance.maintenance.filter(
    (m) => m.status !== 'cancelled' && dueOf(m).state === 'overdue',
  ).length;
  const upcomingCount = finance.maintenance.filter(
    (m) => m.status !== 'cancelled' && dueOf(m).state === 'upcoming',
  ).length;
  const rows = finance.maintenance
    .filter(
      (m) =>
        (status === 'all' || m.status === status) &&
        (vehicleId === 'all' || m.vehicleId === vehicleId),
    )
    .sort((a, b) =>
      (b.scheduledDate ?? b.reportedDate).localeCompare(
        a.scheduledDate ?? a.reportedDate,
      ),
    );

  const exportCsv = () => {
    if (!canExportFinance(role)) return;
    props.onAudit(
      'maintenance_export',
      'maintenance',
      'drivers-portal',
      `تصدير CSV صيانة تجريبية (${rows.length} سجل)`,
      `Exported demo maintenance CSV (${rows.length} records)`,
    );
    downloadCsv('vivantia-nova-maintenance-demo.csv', [
      [
        'id',
        'vehicle',
        'driver',
        'type',
        'status',
        'reported',
        'scheduled',
        'completed',
        'odometer_km',
        'next_service_km',
        'next_service_date',
        'cost_sar',
        'driver_caused',
        'description_en',
      ],
      ...rows.map((m) => [
        m.id,
        vehiclePlate(vehicles, m.vehicleId, 'en'),
        driverName(drivers, m.driverId, 'en'),
        m.type,
        m.status,
        m.reportedDate,
        m.scheduledDate ?? '',
        m.completedDate ?? '',
        m.odometerKm,
        m.nextServiceKm ?? '',
        m.nextServiceDate ?? '',
        m.cost,
        m.driverCaused ? 'yes' : 'no',
        m.descriptionEn,
      ]),
    ]);
  };

  return (
    <div>
      <section className={`${card} mb-5`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="me-auto">
            <h2 className="text-lg font-extrabold text-[#0B4A36]">
              {p.maintenanceTitle}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-[#6B7C74]">
              {p.maintenanceNote}
            </p>
            {role === 'accountant' && (
              <p className="mt-1 text-sm font-semibold text-[#0B4A36]">
                {p.accountantReadOnly}
              </p>
            )}
            {role === 'supervisor' && (
              <p className="mt-1 text-sm font-semibold text-[#0B4A36]">
                {p.supervisorMasked}
              </p>
            )}
          </div>
          <button
            type="button"
            data-testid="export-maintenance"
            disabled={!canExportFinance(role)}
            title={canExportFinance(role) ? undefined : p.restricted}
            onClick={exportCsv}
            className={btnOutline}
          >
            <Download className="size-4" aria-hidden /> {p.exportCsv}
          </button>
          <button
            type="button"
            data-testid="add-maintenance"
            disabled={!canManage}
            title={canManage ? undefined : p.restricted}
            onClick={() => setEditing('new')}
            className={btnGold}
          >
            <Plus className="size-4" aria-hidden /> {p.addMaintenance}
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

      <Kpis
        items={[
          { label: p.openJobs, value: fmt(open.length, lang) },
          {
            label: p.inProgress,
            value: fmt(
              finance.maintenance.filter((m) => m.status === 'in_progress')
                .length,
              lang,
            ),
          },
          {
            label: p.overdue,
            value: fmt(overdueCount, lang),
            danger: overdueCount > 0,
          },
          { label: p.upcoming, value: fmt(upcomingCount, lang) },
          {
            label: p.completedCost,
            value: money(
              finance.maintenance
                .filter((m) => m.status === 'completed')
                .reduce((s, m) => s + m.cost, 0),
            ),
          },
        ]}
      />

      <section className={`${card} mb-4`}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label={p.status}>
            <select
              aria-label={p.status}
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as MaintenanceStatus | 'all')
              }
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {(Object.keys(p.maintenanceStatuses) as MaintenanceStatus[]).map(
                (s) => (
                  <option key={s} value={s}>
                    {p.maintenanceStatuses[s]}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label={p.vehicle}>
            <select
              aria-label={p.vehicle}
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className={inputCls}
            >
              <option value="all">{p.all}</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {lang === 'ar' ? v.plateAr : v.plateEn}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <table
          className="w-full min-w-[980px] text-sm"
          data-testid="maintenance-table"
        >
          <thead>
            <tr className="bg-[#0B4A36] text-[#F8F6EE]">
              {[
                p.vehicle,
                p.description,
                p.serviceType,
                p.scheduledDate,
                p.odometer,
                p.nextService,
                p.cost,
                p.status,
                '',
              ].map((h, i) => (
                <th key={i} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const due = dueOf(m);
              return (
                <tr key={m.id} className="border-t border-[#E1E8E4]">
                  <td className="px-4 py-3 font-bold">
                    {vehiclePlate(vehicles, m.vehicleId, lang)}
                    <span className="block text-xs font-normal text-[#6B7C74]">
                      {driverName(drivers, m.driverId, lang)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {lang === 'ar' ? m.descriptionAr : m.descriptionEn}
                    <span className="block text-xs text-[#6B7C74]">
                      {lang === 'ar' ? m.providerAr : m.providerEn} ·{' '}
                      {lang === 'ar' ? m.partsAr : m.partsEn}
                      {m.driverCaused ? ` · ${p.driverCaused}` : ''}
                    </span>
                  </td>
                  <td className="px-4 py-3">{p.maintenanceTypes[m.type]}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {m.completedDate ?? m.scheduledDate ?? m.reportedDate}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {fmt(m.odometerKm, lang)}
                  </td>
                  <td className="px-4 py-3">
                    {m.nextServiceDate ?? '—'}
                    {m.nextServiceKm !== null && (
                      <span className="block text-xs text-[#6B7C74]">
                        {fmt(m.nextServiceKm, lang)} km
                      </span>
                    )}
                    {due.state !== 'none' && m.status !== 'cancelled' && (
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                          due.state === 'overdue'
                            ? 'bg-red-100 text-red-900'
                            : due.state === 'upcoming'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {due.state === 'overdue' && (
                          <AlertTriangle className="size-3" aria-hidden />
                        )}
                        {due.state === 'overdue'
                          ? p.dueOverdue
                          : due.state === 'upcoming'
                            ? p.dueUpcoming
                            : p.dueOk}
                        {due.daysLeft !== null &&
                          ` · ${fmt(due.daysLeft, lang)} ${p.daysLeft}`}
                        {due.kmLeft !== null &&
                          ` · ${fmt(due.kmLeft, lang)} ${p.kmLeft}`}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-extrabold text-[#0B4A36]">
                    {money(m.cost)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${statusCls(m.status)}`}
                    >
                      {p.maintenanceStatuses[m.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {m.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={!canManage}
                          title={canManage ? undefined : p.restricted}
                          onClick={() => props.onStartMaintenance(m.id)}
                          className={btnSmall}
                          data-action="start-maintenance"
                        >
                          <Wrench
                            className="me-1 inline size-3.5"
                            aria-hidden
                          />
                          {p.startJob}
                        </button>
                      )}
                      {(m.status === 'scheduled' ||
                        m.status === 'in_progress') && (
                        <>
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => setCompleting(m)}
                            className={btnSmall}
                            data-action="complete-maintenance"
                          >
                            <BadgeCheck
                              className="me-1 inline size-3.5"
                              aria-hidden
                            />
                            {p.completeJob}
                          </button>
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => setEditing(m)}
                            className={btnSmall}
                            aria-label={p.edit}
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => props.onCancelMaintenance(m.id)}
                            className={btnSmall}
                          >
                            {p.cancelJob}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-6 text-center text-[#6B7C74]"
                >
                  {p.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {editing && (
        <MaintenanceForm
          props={props}
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {completing && (
        <CompleteMaintenanceForm
          props={props}
          record={completing}
          onClose={() => setCompleting(null)}
          onError={setError}
        />
      )}
    </div>
  );
}

function MaintenanceForm({
  props,
  initial,
  onClose,
}: {
  props: FinanceProps;
  initial: MaintenanceRecord | null;
  onClose: () => void;
}) {
  const { lang, drivers, vehicles } = props;
  const p = P5[lang];
  const [vehicleId, setVehicleId] = useState(
    initial?.vehicleId ?? vehicles[0]?.id ?? '',
  );
  const [driverId, setDriverId] = useState(initial?.driverId ?? '');
  const [type, setType] = useState<MaintenanceType>(
    initial?.type ?? 'periodic',
  );
  const [description, setDescription] = useState(
    lang === 'ar'
      ? (initial?.descriptionAr ?? '')
      : (initial?.descriptionEn ?? ''),
  );
  const [provider, setProvider] = useState(
    lang === 'ar' ? (initial?.providerAr ?? '') : (initial?.providerEn ?? ''),
  );
  const [scheduledDate, setScheduledDate] = useState(
    initial?.scheduledDate ?? todayIso(),
  );
  const [odometerKm, setOdometerKm] = useState(
    String(initial?.odometerKm ?? ''),
  );
  const [nextServiceKm, setNextServiceKm] = useState(
    initial?.nextServiceKm !== null && initial?.nextServiceKm !== undefined
      ? String(initial.nextServiceKm)
      : '',
  );
  const [nextServiceDate, setNextServiceDate] = useState(
    initial?.nextServiceDate ?? '',
  );
  const [cost, setCost] = useState(String(initial?.cost ?? ''));
  const [driverCaused, setDriverCaused] = useState(
    initial?.driverCaused ?? false,
  );
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!vehicleId || !description.trim()) {
      setError(p.errors.note_required);
      return;
    }
    if (Number(cost) < 0 || Number.isNaN(Number(cost))) {
      setError(p.errors.amount_invalid);
      return;
    }
    props.onUpsertMaintenance(
      {
        id: initial?.id ?? `mnt-${Date.now().toString(36)}`,
        vehicleId,
        driverId: driverId || null,
        type,
        status: initial?.status ?? 'scheduled',
        descriptionAr:
          lang === 'ar' ? description : (initial?.descriptionAr ?? description),
        descriptionEn:
          lang === 'en' ? description : (initial?.descriptionEn ?? description),
        providerAr:
          lang === 'ar' ? provider : (initial?.providerAr ?? provider),
        providerEn:
          lang === 'en' ? provider : (initial?.providerEn ?? provider),
        partsAr: initial?.partsAr ?? '—',
        partsEn: initial?.partsEn ?? '—',
        reportedDate: initial?.reportedDate ?? todayIso(),
        scheduledDate: scheduledDate || null,
        completedDate: initial?.completedDate ?? null,
        odometerKm: Number(odometerKm) || 0,
        nextServiceKm: nextServiceKm ? Number(nextServiceKm) : null,
        nextServiceDate: nextServiceDate || null,
        cost: Number(cost) || 0,
        driverCaused,
        expenseId: initial?.expenseId ?? null,
      },
      !initial,
    );
    onClose();
  };

  return (
    <Modal title={initial ? p.edit : p.addMaintenance} onClose={onClose}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={p.vehicle}>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className={inputCls}
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {lang === 'ar' ? v.plateAr : v.plateEn} · {v.make} {v.model}
              </option>
            ))}
          </select>
        </Field>
        <Field label={p.driver}>
          <select
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            className={inputCls}
          >
            <option value="">—</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'ar' ? d.nameAr : d.nameEn} ({d.code})
              </option>
            ))}
          </select>
        </Field>
        <Field label={p.serviceType}>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as MaintenanceType)}
            className={inputCls}
          >
            {(Object.keys(p.maintenanceTypes) as MaintenanceType[]).map((x) => (
              <option key={x} value={x}>
                {p.maintenanceTypes[x]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={p.scheduledDate}>
          <input
            type="date"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.odometer}>
          <input
            type="number"
            min="0"
            value={odometerKm}
            onChange={(e) => setOdometerKm(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.cost}>
          <input
            type="number"
            min="0"
            step="0.01"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.nextServiceKm}>
          <input
            type="number"
            min="0"
            value={nextServiceKm}
            onChange={(e) => setNextServiceKm(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.nextServiceDate}>
          <input
            type="date"
            value={nextServiceDate}
            onChange={(e) => setNextServiceDate(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.provider}>
          <input
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className={inputCls}
          />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={driverCaused}
            onChange={(e) => setDriverCaused(e.target.checked)}
            className="size-4 accent-[#0B4A36]"
          />
          {p.driverCaused}
        </label>
        <div className="sm:col-span-2">
          <Field label={p.description}>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800"
        >
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={save} className={btnEmerald}>
          {p.save}
        </button>
        <button type="button" onClick={onClose} className={btnOutline}>
          {p.cancel}
        </button>
      </div>
    </Modal>
  );
}

function CompleteMaintenanceForm({
  props,
  record,
  onClose,
  onError,
}: {
  props: FinanceProps;
  record: MaintenanceRecord;
  onClose: () => void;
  onError: (e: string | null) => void;
}) {
  const p = P5[props.lang];
  const [date, setDate] = useState(todayIso());
  const [cost, setCost] = useState(String(record.cost));
  const [odometerKm, setOdometerKm] = useState(String(record.odometerKm));
  const save = () => {
    const err = props.onCompleteMaintenance(record.id, {
      date,
      cost: Number(cost),
      odometerKm: Number(odometerKm) || record.odometerKm,
    });
    onError(err ? p.errors[err] : null);
    if (!err) onClose();
  };
  return (
    <Modal title={p.completeJob} onClose={onClose}>
      <p className="mb-4 text-sm text-[#6B7C74]">{p.maintenanceNote}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={p.completedDate}>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.cost}>
          <input
            type="number"
            min="0"
            step="0.01"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.odometer}>
          <input
            type="number"
            min="0"
            value={odometerKm}
            onChange={(e) => setOdometerKm(e.target.value)}
            className={inputCls}
          />
        </Field>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={save} className={btnEmerald}>
          {p.completeJob}
        </button>
        <button type="button" onClick={onClose} className={btnOutline}>
          {p.cancel}
        </button>
      </div>
    </Modal>
  );
}

/* ── Platforms module ────────────────────────────────────────────────── */

export function PlatformsModule(props: FinanceProps) {
  const { lang, role, drivers, finance } = props;
  const t = L[lang];
  const p = P5[lang];
  const seeAmounts = canViewAmounts(role);
  const money = (n: number) => (seeAmounts ? `${fmt(n, lang)} ${t.sar}` : MASK);
  const summaries = useMemo(
    () =>
      platformSummaries(drivers, finance.expenses, finance.platformSettings),
    [drivers, finance.expenses, finance.platformSettings],
  );
  const [assignDriver, setAssignDriver] = useState(drivers[0]?.id ?? '');
  const [assignPlatform, setAssignPlatform] =
    useState<PlatformCode>('hungerstation');

  const exportCsv = () => {
    if (!canExportFinance(role)) return;
    props.onAudit(
      'platform_export',
      'platforms',
      'drivers-portal',
      'تصدير CSV ملخص منصات تجريبي',
      'Exported demo platform summary CSV',
    );
    downloadCsv('vivantia-nova-platforms-demo.csv', [
      [
        'platform',
        'drivers',
        'active_drivers',
        'orders_month',
        'avg_orders_per_active',
        'expenses_sar',
        'rate_per_driver_sar',
        'commission_percent',
        'billing_cycle',
      ],
      ...summaries.map((s) => [
        s.code,
        s.drivers,
        s.activeDrivers,
        s.orders,
        s.avgOrdersPerActive,
        s.expenseTotal,
        s.settings.ratePerDriverSar ?? 'REQUIRED',
        s.settings.commissionPercent ?? 'REQUIRED',
        s.settings.billingCycle ?? 'REQUIRED',
      ]),
    ]);
  };

  return (
    <div>
      <section className={`${card} mb-5`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="me-auto">
            <h2 className="text-lg font-extrabold text-[#0B4A36]">
              {p.platformsTitle}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-[#6B7C74]">
              {p.platformsNote}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0B4A36]">
              {p.payrollContext}
            </p>
          </div>
          <button
            type="button"
            data-testid="export-platforms"
            disabled={!canExportFinance(role)}
            title={canExportFinance(role) ? undefined : p.restricted}
            onClick={exportCsv}
            className={btnOutline}
          >
            <Download className="size-4" aria-hidden /> {p.exportCsv}
          </button>
        </div>
      </section>

      <section
        className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        data-testid="platform-cards"
      >
        {summaries.map((s) => (
          <PlatformCard key={s.code} props={props} summary={s} money={money} />
        ))}
      </section>

      <section className={card}>
        <h3 className="mb-3 font-bold text-[#0B4A36]">{p.assignPlatform}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={p.driver}>
            <select
              value={assignDriver}
              onChange={(e) => setAssignDriver(e.target.value)}
              className={inputCls}
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ar' ? d.nameAr : d.nameEn} · {p.currentPlatform}:{' '}
                  {t.platforms[d.platform]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={p.platform}>
            <select
              value={assignPlatform}
              onChange={(e) =>
                setAssignPlatform(e.target.value as PlatformCode)
              }
              className={inputCls}
            >
              {PLATFORM_CODES.map((c) => (
                <option key={c} value={c}>
                  {t.platforms[c]}
                </option>
              ))}
            </select>
          </Field>
          <div className="self-end">
            <button
              type="button"
              data-testid="assign-platform"
              disabled={!canAssignPlatform(role) || !assignDriver}
              title={canAssignPlatform(role) ? undefined : p.restricted}
              onClick={() =>
                props.onAssignPlatform(assignDriver, assignPlatform)
              }
              className={btnEmerald}
            >
              {p.save}
            </button>
          </div>
        </div>
        <ul className="mt-4 space-y-2 text-sm">
          {drivers.map((d) => (
            <li
              key={d.id}
              className="flex flex-wrap justify-between gap-2 rounded-xl bg-[#EEF5F1] px-4 py-2.5"
            >
              <span className="font-semibold">
                {lang === 'ar' ? d.nameAr : d.nameEn}{' '}
                <span className="font-mono text-xs text-[#6B7C74]">
                  {d.code}
                </span>
              </span>
              <span>
                {t.platforms[d.platform]} · {fmt(d.ordersThisMonth, lang)}{' '}
                {p.ordersMonth}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function PlatformCard({
  props,
  summary,
  money,
}: {
  props: FinanceProps;
  summary: ReturnType<typeof platformSummaries>[number];
  money: (n: number) => string;
}) {
  const { lang, role } = props;
  const t = L[lang];
  const p = P5[lang];
  const s = summary.settings;
  const [rate, setRate] = useState(
    s.ratePerDriverSar === null ? '' : String(s.ratePerDriverSar),
  );
  const [commission, setCommission] = useState(
    s.commissionPercent === null ? '' : String(s.commissionPercent),
  );
  const [cycle, setCycle] = useState(s.billingCycle ?? '');
  const canEdit = canEditPlatformSettings(role);
  const requiredChip = (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
      {p.required}
    </span>
  );
  return (
    <article className={card} data-platform={summary.code}>
      <div className="flex items-center gap-2">
        <span className="flex size-10 items-center justify-center rounded-xl bg-[#0B4A36] text-base font-extrabold text-[#E8B04B]">
          {t.platforms[summary.code].slice(0, 1)}
        </span>
        <h3 className="text-lg font-extrabold text-[#0B4A36]">
          {t.platforms[summary.code]}
        </h3>
        <span className="ms-auto rounded-full bg-[#FEF8E6] px-2 py-0.5 text-xs font-bold text-[#5c430f]">
          {t.demo}
        </span>
      </div>
      <dl className="mt-4 space-y-2 text-sm">
        {[
          [p.activeDrivers, fmt(summary.activeDrivers, lang)],
          [p.totalDrivers, fmt(summary.drivers, lang)],
          [p.ordersMonth, fmt(summary.orders, lang)],
          [p.avgOrders, fmt(summary.avgOrdersPerActive, lang)],
          [p.platformExpenses, money(summary.expenseTotal)],
          [
            p.estimatedCycle,
            summary.estimatedCycleValue === null
              ? null
              : money(summary.estimatedCycleValue),
          ],
        ].map(([label, value]) => (
          <div key={label as string} className="flex justify-between gap-2">
            <dt className="text-[#6B7C74]">{label}</dt>
            <dd className="font-bold text-[#0B4A36]">
              {value ?? requiredChip}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 space-y-3 border-t border-[#E1E8E4] pt-4">
        <Field label={p.ratePerDriver}>
          <input
            type="number"
            min="0"
            step="0.01"
            value={rate}
            disabled={!canEdit}
            placeholder={p.required}
            onChange={(e) => setRate(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.commission}>
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={commission}
            disabled={!canEdit}
            placeholder={p.required}
            onChange={(e) => setCommission(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label={p.billingCycle}>
          <select
            value={cycle}
            disabled={!canEdit}
            onChange={(e) => setCycle(e.target.value)}
            className={inputCls}
          >
            <option value="">{p.required}</option>
            <option value="weekly">{p.weekly}</option>
            <option value="monthly">{p.monthly}</option>
          </select>
        </Field>
        <button
          type="button"
          disabled={!canEdit}
          title={canEdit ? undefined : p.restricted}
          onClick={() =>
            props.onSavePlatformSettings({
              code: summary.code,
              ratePerDriverSar: rate === '' ? null : Number(rate),
              commissionPercent: commission === '' ? null : Number(commission),
              billingCycle:
                cycle === 'weekly' || cycle === 'monthly' ? cycle : null,
            })
          }
          className={btnEmerald}
        >
          {p.saveSettings}
        </button>
      </div>
    </article>
  );
}

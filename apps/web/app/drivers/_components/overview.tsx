'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 6: Dashboard + Documents.
 * All figures derive from shared demo state (lib/drivers/overview.ts).
 * RBAC: Supervisor = operational KPIs/alerts, amounts masked, no finance
 * charts; Accountant = finance KPIs, no audit log, documents read-only
 * (no upload/verify/export per Part 10); Admin/GM full incl. audit.
 * Document numbers are masked at rest; the detail drawer shows the full
 * DEMO iqama only to Admin/GM (view_full_iqama), never in CSV.
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  BadgeCheck,
  Download,
  FileText,
  Plus,
  Search,
  X,
} from 'lucide-react';

import { driverExtras, type DemoDriver } from '~/lib/drivers/demo-data';
import { demoId, nowIso, type AuditEntry } from '~/lib/drivers/demo-session';
import type { FinanceState } from '~/lib/drivers/finance';
import { todayIso, type DemoVehicle } from '~/lib/drivers/operations';
import {
  canExportDocuments,
  canUploadDocuments,
  canVerifyDocuments,
  canViewAudit,
  canViewFinanceAmounts,
  dashboardSummary,
  DOCUMENT_TYPES,
  documentCounts,
  filterDocuments,
  maskDocumentNumber,
  validateCustomDocument,
  type CustomDocument,
  type DocumentOwnerKind,
  type DocumentRecord,
  type DocumentStatus,
  type DocumentType,
} from '~/lib/drivers/overview';
import type { PayrollRun } from '~/lib/drivers/payroll-runs';
import { can, type Role } from '~/lib/drivers/permissions';

import { fmt, L, P2, P6, type Lang } from './labels';
import type { AuditFn } from './payroll';

const MASK = '••••••';
const inputCls =
  'w-full rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50 disabled:opacity-40';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const btnSmall =
  'rounded-lg border border-[#0B4A36] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const card =
  'min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const blob = new Blob(
    [
      '\uFEFF# VIVANTIA NOVA documents export — DEMO DATA\n',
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

function BarChart({
  title,
  rows,
  lang,
  testId,
}: {
  title: string;
  rows: { label: string; value: number; display: string }[];
  lang: Lang;
  testId: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className={card} data-testid={testId}>
      <h3 className="mb-3 text-sm font-bold text-[#0B4A36]">{title}</h3>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3 text-sm">
            <span className="w-28 shrink-0 truncate text-[#6B7C74]">
              {r.label}
            </span>
            <span className="h-3.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#EEF5F1]">
              <span
                className="block h-full rounded-full bg-[#0B4A36]"
                style={{
                  width: `${Math.max(2, Math.round((r.value / max) * 100))}%`,
                }}
              />
            </span>
            <span className="w-24 shrink-0 text-end font-bold text-[#0C1F18]">
              {r.display}
            </span>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="text-sm text-[#6B7C74]">
            {lang === 'ar' ? 'لا بيانات بعد.' : 'No data yet.'}
          </p>
        )}
      </div>
    </section>
  );
}

/* ── Dashboard ──────────────────────────────────────────────────────── */

export interface DashboardProps {
  lang: Lang;
  role: Role;
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  runs: PayrollRun[];
  finance: FinanceState;
  documents: DocumentRecord[];
  auditLog: AuditEntry[];
  moduleNames: readonly string[];
  onNavigate: (moduleIndex: number) => void;
}

export function DashboardModule(props: DashboardProps) {
  const { lang, role } = props;
  const t = L[lang];
  const p6 = P6[lang];
  const seeAmounts = canViewFinanceAmounts(role);
  const summary = useMemo(
    () =>
      dashboardSummary({
        drivers: props.drivers,
        vehicles: props.vehicles,
        runs: props.runs,
        expenses: props.finance.expenses,
        maintenance: props.finance.maintenance,
        documents: props.documents,
        today: todayIso(),
      }),
    [props.drivers, props.vehicles, props.runs, props.finance, props.documents],
  );
  const money = (n: number) =>
    seeAmounts ? `${fmt(n, lang)} ${p6.sar}` : MASK;
  const vehicleName = (id: string) => {
    const v = props.vehicles.find((x) => x.id === id);
    return v ? (lang === 'ar' ? v.plateAr : v.plateEn) : id;
  };
  const alertModule = (kind: string) =>
    kind.startsWith('document')
      ? 9
      : kind === 'maintenance_overdue'
        ? 7
        : kind === 'pending_expenses'
          ? 6
          : 4;

  const kpis: {
    label: string;
    value: string;
    sub?: string;
    danger?: boolean;
    gold?: boolean;
    module?: number;
  }[] = [
    {
      label: p6.activeDrivers,
      value: fmt(summary.activeDrivers, lang),
      sub: `${p6.totalDrivers}: ${fmt(summary.totalDrivers, lang)}`,
      module: 1,
    },
    {
      label: p6.ordersMonth,
      value: fmt(summary.totalOrders, lang),
      module: 8,
    },
    {
      label: summary.latestRun
        ? `${p6.latestPayroll} (${summary.latestRun.period})`
        : p6.latestPayroll,
      value: summary.latestRun ? money(summary.latestRun.netPayroll) : '—',
      sub: summary.latestRun?.status,
      gold: true,
      module: 4,
    },
    {
      label: p6.pendingDeductions,
      value: fmt(summary.pendingDeductions.count, lang),
      sub: money(summary.pendingDeductions.total),
      danger: summary.pendingDeductions.count > 0,
      module: 4,
    },
    {
      label: p6.pendingExpenses,
      value: fmt(summary.pendingExpenses.count, lang),
      sub: money(summary.pendingExpenses.total),
      danger: summary.pendingExpenses.count > 0,
      module: 6,
    },
    {
      label: p6.countedExpenses,
      value: money(summary.countedExpensesTotal),
      module: 6,
    },
    {
      label: p6.vehiclesMaintenance,
      value: fmt(summary.vehiclesInMaintenance, lang),
      sub:
        summary.overdueMaintenance > 0
          ? `${lang === 'ar' ? 'صيانة متأخرة' : 'Overdue'}: ${fmt(summary.overdueMaintenance, lang)}`
          : undefined,
      danger: summary.overdueMaintenance > 0,
      module: 7,
    },
    {
      label: p6.expiringDocs,
      value: fmt(summary.documents.attention, lang),
      sub: `${p6.docStatuses.required}: ${fmt(summary.documents.required, lang)}`,
      danger: summary.documents.attention > 0,
      module: 9,
    },
  ];

  return (
    <div data-testid="dashboard-module">
      <p className="mb-4 text-sm text-[#6B7C74]">{p6.dashboardNote}</p>
      {role === 'supervisor' && (
        <p className="mb-4 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]">
          {p6.supervisorDashboard}
        </p>
      )}
      {role === 'accountant' && (
        <p className="mb-4 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]">
          {p6.accountantDashboard}
        </p>
      )}

      <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => k.module !== undefined && props.onNavigate(k.module)}
            className="rounded-2xl border border-[#E1E8E4] bg-white p-4 text-start shadow-sm hover:border-[#E8B04B]"
          >
            <p className="text-xs font-medium text-[#6B7C74]">{k.label}</p>
            <p
              className={`mt-1 truncate text-xl font-extrabold sm:text-2xl ${
                k.danger ? 'text-red-700' : 'text-[#0C1F18]'
              }`}
            >
              {k.value}
            </p>
            {k.gold && (
              <span className="mt-1 block h-1 w-10 rounded bg-[#E8B04B]" />
            )}
            {k.sub && (
              <p className="mt-1 truncate text-xs text-[#6B7C74]">{k.sub}</p>
            )}
          </button>
        ))}
      </section>

      <section className="mb-5 grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h3 className="mb-3 text-sm font-bold text-[#0B4A36]">
            {p6.byCategory}
          </h3>
          <div className="flex flex-wrap gap-2">
            {summary.activeByCategory.map((c) => (
              <span
                key={c.key}
                className="rounded-full bg-[#EEF5F1] px-3 py-1.5 text-sm font-bold text-[#0B4A36]"
              >
                {c.key === 'sponsored_t1'
                  ? t.t1
                  : c.key === 'sponsored_t2'
                    ? t.t2
                    : t.freelancer}
                : {fmt(c.count, lang)}
              </span>
            ))}
          </div>
          <h3 className="mb-3 mt-5 text-sm font-bold text-[#0B4A36]">
            {p6.byPlatform}
          </h3>
          <div className="flex flex-wrap gap-2">
            {summary.activeByPlatform.map((p) => (
              <span
                key={p.key}
                className="rounded-full border border-[#E8B04B] bg-[#FEF8E6] px-3 py-1.5 text-sm font-bold text-[#5c430f]"
              >
                {t.platforms[p.key as keyof typeof t.platforms] ?? p.key}:{' '}
                {fmt(p.active, lang)} · {fmt(p.orders, lang)}
              </span>
            ))}
          </div>
        </div>

        <div className={card} data-testid="dashboard-alerts">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0B4A36]">
            <AlertTriangle className="size-4 text-[#C98F2E]" aria-hidden />
            {p6.alerts} ({fmt(summary.alerts.length, lang)})
          </h3>
          {summary.alerts.length === 0 ? (
            <p className="text-sm text-[#6B7C74]">{p6.noAlerts}</p>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto pe-1">
              {summary.alerts.slice(0, 12).map((a) => (
                <li key={`${a.kind}-${a.refId}`}>
                  <button
                    type="button"
                    onClick={() => props.onNavigate(alertModule(a.kind))}
                    className="flex w-full items-center gap-2 rounded-xl bg-[#F1F5F2] px-3 py-2 text-start text-sm hover:bg-[#EEF5F1]"
                  >
                    <span
                      className={`size-2 shrink-0 rounded-full ${
                        a.severity === 'critical'
                          ? 'bg-red-600'
                          : a.severity === 'warning'
                            ? 'bg-[#E8B04B]'
                            : 'bg-[#0B4A36]'
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      <strong>{lang === 'ar' ? a.nameAr : a.nameEn}</strong>
                      {a.ownerAr &&
                        ` — ${
                          a.kind === 'maintenance_overdue'
                            ? vehicleName(a.ownerEn)
                            : lang === 'ar'
                              ? a.ownerAr
                              : a.ownerEn
                        }`}
                      {a.count !== null && `: ${fmt(a.count, lang)}`}
                    </span>
                    {a.daysLeft !== null && (
                      <span className="shrink-0 text-xs font-bold text-red-700">
                        {a.daysLeft < 0
                          ? `${p6.expiredAgo} ${fmt(-a.daysLeft, lang)} ${p6.days}`
                          : `${fmt(a.daysLeft, lang)} ${p6.daysLeft}`}
                      </span>
                    )}
                    {a.kind === 'document_required' && (
                      <span className="shrink-0 rounded-full bg-red-700 px-2 py-0.5 text-[10px] font-bold text-white">
                        REQUIRED
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="mb-5 grid gap-4 lg:grid-cols-3">
        {seeAmounts ? (
          <>
            <BarChart
              title={p6.chartsPayroll}
              lang={lang}
              testId="chart-payroll"
              rows={summary.payrollByPeriod.map((r) => ({
                label: r.key,
                value: r.value,
                display: fmt(r.value, lang),
              }))}
            />
            <BarChart
              title={p6.chartsExpensesPlatform}
              lang={lang}
              testId="chart-expenses"
              rows={summary.expensesByPlatform.map((r) => ({
                label: t.platforms[r.key as keyof typeof t.platforms] ?? r.key,
                value: r.value,
                display: fmt(r.value, lang),
              }))}
            />
          </>
        ) : (
          <BarChart
            title={p6.byCategory}
            lang={lang}
            testId="chart-categories"
            rows={summary.activeByCategory.map((r) => ({
              label:
                r.key === 'sponsored_t1'
                  ? t.t1
                  : r.key === 'sponsored_t2'
                    ? t.t2
                    : t.freelancer,
              value: r.count,
              display: fmt(r.count, lang),
            }))}
          />
        )}
        <BarChart
          title={p6.chartsOrdersPlatform}
          lang={lang}
          testId="chart-orders"
          rows={summary.ordersByPlatform.map((r) => ({
            label: t.platforms[r.key as keyof typeof t.platforms] ?? r.key,
            value: r.value,
            display: fmt(r.value, lang),
          }))}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className={card} data-testid="dashboard-audit">
          <h3 className="mb-3 text-sm font-bold text-[#0B4A36]">
            {p6.recentAudit}
          </h3>
          {!canViewAudit(role) ? (
            <p className="text-sm text-[#6B7C74]">{p6.auditRestricted}</p>
          ) : props.auditLog.length === 0 ? (
            <p className="text-sm text-[#6B7C74]">{p6.noAudit}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {props.auditLog.slice(0, 8).map((e) => (
                <li
                  key={e.id}
                  className="flex items-start gap-2 rounded-xl bg-[#F1F5F2] px-3 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <strong>{P2[lang].roles[e.actorRole]}</strong> ·{' '}
                    {lang === 'ar' ? e.detailAr : e.detailEn}
                  </span>
                  <span className="shrink-0 text-xs text-[#6B7C74]">
                    {e.timestamp.slice(0, 16).replace('T', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={card}>
          <h3 className="mb-3 text-sm font-bold text-[#0B4A36]">
            {p6.quickLinks}
          </h3>
          <div className="flex flex-wrap gap-2">
            {props.moduleNames.map((name, i) =>
              i === 0 ? null : (
                <button
                  key={name}
                  type="button"
                  onClick={() => props.onNavigate(i)}
                  className="rounded-full bg-[#0B4A36] px-3.5 py-2 text-sm font-bold text-[#F8F6EE] hover:bg-[#0E5B43]"
                >
                  {name}
                </button>
              ),
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── Documents ──────────────────────────────────────────────────────── */

export interface DocumentsProps {
  lang: Lang;
  role: Role;
  documents: DocumentRecord[];
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  companyNameAr: string;
  companyNameEn: string;
  onAdd: (doc: CustomDocument) => void;
  onVerify: (id: string) => void;
  onAudit: AuditFn;
}

const STATUS_STYLES: Record<DocumentStatus, string> = {
  valid: 'bg-[#EEF5F1] text-[#0B4A36]',
  expiring: 'bg-[#FEF8E6] text-[#5c430f] border border-[#E8B04B]',
  expired: 'bg-red-700 text-white',
  missing: 'bg-[#F1F5F2] text-[#6B7C74] border border-[#E1E8E4]',
  required: 'bg-red-700 text-white',
};

export function DocumentsModule(props: DocumentsProps) {
  const { lang, role } = props;
  const p6 = P6[lang];
  const [query, setQuery] = useState('');
  const [type, setType] = useState<DocumentType | 'all'>('all');
  const [status, setStatus] = useState<DocumentStatus | 'all'>('all');
  const [ownerKind, setOwnerKind] = useState<DocumentOwnerKind | 'all'>('all');
  const [within, setWithin] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<DocumentRecord | null>(null);
  const [form, setForm] = useState({
    name: '',
    type: 'passport' as DocumentType,
    ownerKind: 'driver' as DocumentOwnerKind,
    ownerId: '',
    number: '',
    expiryDate: '',
    fileName: '',
  });
  const [formError, setFormError] = useState(false);

  const filtered = useMemo(
    () =>
      filterDocuments(props.documents, {
        type,
        status,
        ownerKind,
        withinDays: within,
        query,
      }),
    [props.documents, type, status, ownerKind, within, query],
  );
  const counts = useMemo(
    () => documentCounts(props.documents),
    [props.documents],
  );

  const ownerOptions =
    form.ownerKind === 'driver'
      ? props.drivers.map((d) => ({
          id: d.id,
          ar: d.nameAr,
          en: d.nameEn,
        }))
      : form.ownerKind === 'vehicle'
        ? props.vehicles.map((v) => ({
            id: v.id,
            ar: `${v.plateAr} — ${v.make} ${v.model}`,
            en: `${v.plateEn} — ${v.make} ${v.model}`,
          }))
        : [
            {
              id: 'company',
              ar: props.companyNameAr,
              en: props.companyNameEn,
            },
          ];

  const submit = () => {
    const owner = ownerOptions.find((o) => o.id === form.ownerId);
    const error = validateCustomDocument(
      {
        nameEn: form.name,
        ownerId: form.ownerId,
        expiryDate: form.expiryDate || null,
      },
      role,
    );
    if (error || !owner) {
      setFormError(true);
      return;
    }
    props.onAdd({
      id: demoId('doc-custom'),
      type: form.type,
      ownerKind: form.ownerKind,
      ownerId: owner.id,
      ownerAr: owner.ar,
      ownerEn: owner.en,
      nameAr: form.name.trim(),
      nameEn: form.name.trim(),
      numberMasked: maskDocumentNumber(form.number),
      expiryDate: form.expiryDate || null,
      fileName: form.fileName.trim() || null,
      verified: false,
      createdBy: `${role} (demo)`,
      createdAt: nowIso(),
    });
    setFormOpen(false);
    setFormError(false);
    setForm({ ...form, name: '', number: '', expiryDate: '', fileName: '' });
  };

  const exportCsv = () => {
    if (!canExportDocuments(role)) return;
    props.onAudit(
      'documents_exported',
      'documents',
      'drivers-portal',
      `تصدير CSV لسجل المستندات التجريبي (${filtered.length} مستند، أرقام مقنّعة)`,
      `Demo documents CSV export (${filtered.length} documents, masked numbers)`,
    );
    downloadCsv('vivantia-nova-documents-demo.csv', [
      [
        'type',
        'name_en',
        'owner_kind',
        'owner_en',
        'number_masked',
        'expiry_date',
        'expiry_in_days',
        'status',
        'verified',
        'file_name',
        'source',
      ],
      ...filtered.map((d) => [
        d.type,
        d.nameEn,
        d.ownerKind,
        d.ownerEn,
        d.numberMasked ?? '',
        d.expiryDate ?? '',
        d.expiryInDays ?? '',
        d.status,
        d.verified ? 'yes' : 'no',
        d.fileName ?? '',
        d.source,
      ]),
    ]);
  };

  const fullIqamaFor = (doc: DocumentRecord): string | null => {
    if (doc.type !== 'iqama' || !can(role, 'view_full_iqama')) return null;
    const driver = props.drivers.find((d) => d.id === doc.ownerId);
    return driver ? driverExtras(driver).iqamaFullDemo : null;
  };

  return (
    <div data-testid="documents-module">
      <p className="mb-4 text-sm text-[#6B7C74]">{p6.documentsNote}</p>
      {role === 'accountant' && (
        <p className="mb-4 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]">
          {p6.accountantDocs}
        </p>
      )}
      {role === 'supervisor' && (
        <p className="mb-4 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]">
          {p6.supervisorDocs}
        </p>
      )}

      <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {(
          [
            [p6.documentsTitle, counts.total, false],
            [p6.docStatuses.valid, counts.valid, false],
            [p6.docStatuses.expiring, counts.expiring, counts.expiring > 0],
            [p6.docStatuses.expired, counts.expired, counts.expired > 0],
            [p6.docStatuses.missing, counts.missing, false],
            [p6.docStatuses.required, counts.required, counts.required > 0],
          ] as [string, number, boolean][]
        ).map(([label, value, danger]) => (
          <div
            key={label}
            className="rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm"
          >
            <p className="text-xs font-medium text-[#6B7C74]">{label}</p>
            <p
              className={`mt-1 text-xl font-extrabold sm:text-2xl ${
                danger ? 'text-red-700' : 'text-[#0C1F18]'
              }`}
            >
              {fmt(value, lang)}
            </p>
          </div>
        ))}
      </section>

      <section className={`${card} mb-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={p6.searchDocs}
              className={`${inputCls} ps-9`}
            />
          </label>
          <select
            aria-label={p6.docType}
            value={type}
            onChange={(e) => setType(e.target.value as DocumentType | 'all')}
            className="rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm"
          >
            <option value="all">
              {p6.docType}: {p6.all}
            </option>
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {p6.docTypes[dt]}
              </option>
            ))}
          </select>
          <select
            aria-label={p6.docStatus}
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as DocumentStatus | 'all')
            }
            className="rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm"
          >
            <option value="all">
              {p6.docStatus}: {p6.all}
            </option>
            {(Object.keys(p6.docStatuses) as DocumentStatus[]).map((s) => (
              <option key={s} value={s}>
                {p6.docStatuses[s]}
              </option>
            ))}
          </select>
          <select
            aria-label={p6.docOwnerKind}
            value={ownerKind}
            onChange={(e) =>
              setOwnerKind(e.target.value as DocumentOwnerKind | 'all')
            }
            className="rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm"
          >
            <option value="all">
              {p6.docOwnerKind}: {p6.all}
            </option>
            {(Object.keys(p6.ownerKinds) as DocumentOwnerKind[]).map((k) => (
              <option key={k} value={k}>
                {p6.ownerKinds[k]}
              </option>
            ))}
          </select>
          <select
            aria-label={p6.within}
            value={within === null ? '' : String(within)}
            onChange={(e) =>
              setWithin(e.target.value === '' ? null : Number(e.target.value))
            }
            className="rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm"
          >
            <option value="">
              {p6.within}: {p6.withinAny}
            </option>
            <option value="30">{p6.within30}</option>
            <option value="60">{p6.within60}</option>
            <option value="90">{p6.within90}</option>
          </select>
          <div className="ms-auto flex gap-2">
            <button
              type="button"
              data-testid="export-documents"
              onClick={exportCsv}
              disabled={!canExportDocuments(role)}
              className={btnOutline}
            >
              <Download className="size-4" aria-hidden />
              {p6.exportCsv}
            </button>
            <button
              type="button"
              data-testid="add-document"
              onClick={() => setFormOpen(true)}
              disabled={!canUploadDocuments(role)}
              className={btnGold}
            >
              <Plus className="size-4" aria-hidden />
              {p6.addDocument}
            </button>
          </div>
        </div>
      </section>

      <section className={`${card} overflow-x-auto p-0`}>
        <table
          className="w-full min-w-[760px] text-sm"
          data-testid="documents-table"
        >
          <thead>
            <tr className="border-b border-[#E1E8E4] bg-[#F1F5F2] text-start text-xs text-[#6B7C74]">
              <th className="px-4 py-3 text-start font-semibold">
                {p6.docName}
              </th>
              <th className="px-4 py-3 text-start font-semibold">
                {p6.docOwner}
              </th>
              <th className="px-4 py-3 text-start font-semibold">
                {p6.docNumber}
              </th>
              <th className="px-4 py-3 text-start font-semibold">
                {p6.docExpiry}
              </th>
              <th className="px-4 py-3 text-start font-semibold">
                {p6.docStatus}
              </th>
              <th className="px-4 py-3 text-start font-semibold">
                {p6.verified}
              </th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => (
              <tr
                key={d.id}
                className="border-b border-[#E1E8E4] last:border-0 hover:bg-[#F1F5F2]"
              >
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2 font-bold text-[#0C1F18]">
                    <FileText
                      className="size-4 shrink-0 text-[#0B4A36]"
                      aria-hidden
                    />
                    {lang === 'ar' ? d.nameAr : d.nameEn}
                  </span>
                  <span className="text-xs text-[#6B7C74]">
                    {p6.docTypes[d.type]} · {p6.ownerKinds[d.ownerKind]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {lang === 'ar' ? d.ownerAr : d.ownerEn}
                </td>
                <td className="px-4 py-3" dir="ltr">
                  {d.status === 'required' ? (
                    <span className="rounded-full bg-red-700 px-2 py-0.5 text-[10px] font-bold text-white">
                      REQUIRED
                    </span>
                  ) : (
                    (d.numberMasked ?? '—')
                  )}
                </td>
                <td className="px-4 py-3">
                  {d.expiryDate ?? '—'}
                  {d.expiryInDays !== null && (
                    <span
                      className={`block text-xs font-bold ${
                        d.expiryInDays < 0
                          ? 'text-red-700'
                          : d.status === 'expiring'
                            ? 'text-[#5c430f]'
                            : 'text-[#6B7C74]'
                      }`}
                    >
                      {d.expiryInDays < 0
                        ? `${p6.expiredAgo} ${fmt(-d.expiryInDays, lang)} ${p6.days}`
                        : `${fmt(d.expiryInDays, lang)} ${p6.daysLeft}`}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLES[d.status]}`}
                  >
                    {p6.docStatuses[d.status]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {d.verified ? (
                    <span className="flex items-center gap-1 font-semibold text-[#0B4A36]">
                      <BadgeCheck className="size-4" aria-hidden />
                      {p6.verified}
                    </span>
                  ) : (
                    <span className="text-[#6B7C74]">{p6.unverified}</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    {d.source === 'custom' && !d.verified && (
                      <button
                        type="button"
                        data-action="verify-document"
                        disabled={!canVerifyDocuments(role)}
                        onClick={() => props.onVerify(d.id)}
                        className={btnSmall}
                      >
                        {p6.verify}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelected(d)}
                      className={btnSmall}
                    >
                      {p6.docDetail}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="px-4 py-8 text-center text-sm text-[#6B7C74]">
            {p6.noResults}
          </p>
        )}
      </section>

      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={p6.addDocument}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B4A36]">
                {p6.addDocument}
              </h3>
              <button
                type="button"
                aria-label={p6.close}
                onClick={() => setFormOpen(false)}
                className={btnSmall}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="space-y-3">
              <label className="block text-sm font-semibold">
                {p6.docName}
                <input
                  data-testid="doc-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={`${inputCls} mt-1`}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold">
                  {p6.docType}
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({ ...form, type: e.target.value as DocumentType })
                    }
                    className={`${inputCls} mt-1`}
                  >
                    {DOCUMENT_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {p6.docTypes[dt]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  {p6.docOwnerKind}
                  <select
                    value={form.ownerKind}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        ownerKind: e.target.value as DocumentOwnerKind,
                        ownerId: '',
                      })
                    }
                    className={`${inputCls} mt-1`}
                  >
                    {(Object.keys(p6.ownerKinds) as DocumentOwnerKind[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {p6.ownerKinds[k]}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-semibold">
                {p6.docOwner}
                <select
                  data-testid="doc-owner"
                  value={form.ownerId}
                  onChange={(e) =>
                    setForm({ ...form, ownerId: e.target.value })
                  }
                  className={`${inputCls} mt-1`}
                >
                  <option value="">—</option>
                  {ownerOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {lang === 'ar' ? o.ar : o.en}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold">
                  {p6.docNumber}
                  <input
                    value={form.number}
                    onChange={(e) =>
                      setForm({ ...form, number: e.target.value })
                    }
                    className={`${inputCls} mt-1`}
                    dir="ltr"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  {p6.docExpiry}
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) =>
                      setForm({ ...form, expiryDate: e.target.value })
                    }
                    className={`${inputCls} mt-1`}
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold">
                {p6.docFile}
                <input
                  type="file"
                  onChange={(e) =>
                    setForm({
                      ...form,
                      fileName: e.target.files?.[0]?.name ?? '',
                    })
                  }
                  className={`${inputCls} mt-1`}
                />
                {form.fileName && (
                  <span className="mt-1 block text-xs text-[#6B7C74]" dir="ltr">
                    {form.fileName}
                  </span>
                )}
              </label>
              {formError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                  {p6.noResults}
                </p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  data-testid="save-document"
                  onClick={submit}
                  className={btnGold}
                >
                  {p6.save}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className={btnOutline}
                >
                  {p6.cancel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={p6.docDetail}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B4A36]">
                {lang === 'ar' ? selected.nameAr : selected.nameEn}
              </h3>
              <button
                type="button"
                aria-label={p6.close}
                onClick={() => setSelected(null)}
                className={btnSmall}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <dl className="space-y-2.5 text-sm">
              {(
                [
                  [p6.docType, p6.docTypes[selected.type]],
                  [
                    p6.docOwner,
                    `${lang === 'ar' ? selected.ownerAr : selected.ownerEn} (${p6.ownerKinds[selected.ownerKind]})`,
                  ],
                  [
                    p6.docNumber,
                    selected.status === 'required'
                      ? p6.requiredChip
                      : (fullIqamaFor(selected) ??
                        selected.numberMasked ??
                        '—'),
                  ],
                  [p6.docExpiry, selected.expiryDate ?? '—'],
                  [p6.docStatus, p6.docStatuses[selected.status]],
                  [
                    p6.verified,
                    selected.verified ? p6.verified : p6.unverified,
                  ],
                  [p6.docFile, selected.fileName ?? '—'],
                  [
                    lang === 'ar' ? 'المصدر' : 'Source',
                    selected.source === 'custom'
                      ? p6.sourceCustom
                      : p6.sourceDerived,
                  ],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 font-semibold text-[#6B7C74]">{k}</dt>
                  <dd className="text-end font-bold text-[#0C1F18]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}

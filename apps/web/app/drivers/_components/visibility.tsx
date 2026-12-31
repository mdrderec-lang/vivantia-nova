'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 9: notifications center, audit
 * log viewer, print center completion. All three derive from the shared
 * demo state owned by portal.tsx; logic/RBAC live in
 * lib/drivers/alerts-audit-print.ts. Demo-labelled, Arabic RTL default.
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Download,
  FileText,
  Info,
  Lock,
  Printer,
  Search,
  X,
} from 'lucide-react';

import {
  auditCsv,
  auditFacets,
  canPrintTemplate,
  canViewAuditLog,
  docNumberFor,
  filterAudit,
  maskActorEmail,
  maskSensitiveText,
  printMasking,
  QUICK_PRINTS,
  requiredPlaceholdersFor,
  searchTemplates,
  TEMPLATE_GROUPS,
  type AlertSeverity,
  type AlertWithRead,
  type PrintTemplate,
  type QuickPrintId,
  type TemplateGroup,
} from '~/lib/drivers/alerts-audit-print';
import {
  driverExtras,
  expiryDate,
  type DemoDriver,
} from '~/lib/drivers/demo-data';
import type { AuditEntry } from '~/lib/drivers/demo-session';
import type { FinanceState } from '~/lib/drivers/finance';
import {
  monthOf,
  summarizeAttendance,
  todayIso,
  type AttendanceRecord,
  type DemoVehicle,
  type ViolationRecord,
} from '~/lib/drivers/operations';
import {
  payrollRuleFor,
  type DocumentRecord,
  type PortalSettings,
} from '~/lib/drivers/overview';
import { calculateDriverPayroll } from '~/lib/drivers/payroll-engine';
import type { PayrollRun } from '~/lib/drivers/payroll-runs';
import {
  MASK,
  maskIban,
  maskIqama,
  ROLES,
  type Role,
} from '~/lib/drivers/permissions';

import type { DriverRequest, SessionRole } from '~/lib/drivers/driver-self';

import { fmt, L, P2, P9, P10, type Lang } from './labels';

const card =
  'rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';
const inputCls =
  'rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';

const SEVERITY_CLS: Record<AlertSeverity, string> = {
  critical: 'bg-red-100 text-red-900 ring-red-300',
  warning: 'bg-amber-100 text-amber-900 ring-amber-300',
  info: 'bg-[#EEF5F1] text-[#0B4A36] ring-[#0B4A36]/25',
};

export interface AlertHandlers {
  onToggleRead: (id: string, read: boolean) => void;
  onMarkAllRead: () => void;
  onNavigate: (moduleIndex: number, entityId?: string) => void;
}

function AlertRow({
  alert,
  lang,
  role,
  handlers,
}: {
  alert: AlertWithRead;
  lang: Lang;
  role: Role;
  handlers: AlertHandlers;
}) {
  const t = P9[lang];
  const title = lang === 'ar' ? alert.titleAr : alert.titleEn;
  const detail = lang === 'ar' ? alert.detailAr : alert.detailEn;
  return (
    <li
      data-testid="alert-row"
      data-alert-id={alert.id}
      data-severity={alert.severity}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${
        alert.read
          ? 'border-[#E1E8E4] bg-white opacity-75'
          : 'border-[#E8B04B] bg-[#FEF8E6]'
      }`}
    >
      {alert.severity === 'info' ? (
        <Info className="mt-0.5 size-5 shrink-0 text-[#0B4A36]" aria-hidden />
      ) : (
        <AlertTriangle
          className={`mt-0.5 size-5 shrink-0 ${
            alert.severity === 'critical' ? 'text-red-700' : 'text-amber-700'
          }`}
          aria-hidden
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0C1F18]">
          <span>{title}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${SEVERITY_CLS[alert.severity]}`}
          >
            {t.severity[alert.severity]}
          </span>
          <span className="rounded-full bg-[#EEF5F1] px-2 py-0.5 text-[11px] font-semibold text-[#0B4A36]">
            {t.alertKinds[alert.kind]}
          </span>
          {!alert.read && (
            <span className="size-2 rounded-full bg-[#E8B04B]" aria-hidden />
          )}
        </p>
        <p className="mt-0.5 break-words text-sm text-[#47554e]">
          {detail}
          {alert.amountSar !== null && role !== 'supervisor' && (
            <strong className="text-[#0B4A36]">
              {' '}
              · {fmt(alert.amountSar, lang)} {t.sar}
            </strong>
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-lg bg-[#0B4A36] px-2.5 py-1.5 text-xs font-bold text-[#F8F6EE] hover:bg-[#0E5B43]"
            onClick={() => {
              if (!alert.read) handlers.onToggleRead(alert.id, true);
              handlers.onNavigate(alert.moduleIndex, alert.entityId);
            }}
          >
            {t.openModule}
          </button>
          <button
            type="button"
            data-action={alert.read ? 'mark-unread' : 'mark-read'}
            className="rounded-lg border border-[#0B4A36] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
            onClick={() => handlers.onToggleRead(alert.id, !alert.read)}
          >
            {alert.read ? t.markUnread : t.markRead}
          </button>
        </div>
      </div>
    </li>
  );
}

/** Bell + unread badge + dropdown panel in the portal shell header. */
export function NotificationsBell({
  lang,
  role,
  alerts,
  handlers,
}: {
  lang: Lang;
  role: Role;
  alerts: AlertWithRead[];
  handlers: AlertHandlers;
}) {
  const t = P9[lang];
  const [open, setOpen] = useState(false);
  const unread = alerts.filter((a) => !a.read).length;
  return (
    <div className="relative">
      <button
        type="button"
        data-testid="notifications-bell"
        aria-label={`${t.notifications} (${fmt(unread, lang)} ${t.unread})`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex items-center rounded-xl border border-[#0B4A36] bg-white px-3 py-2 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span
            data-testid="notifications-unread"
            className="absolute -end-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-[#E8B04B] px-1 text-[11px] font-extrabold text-[#00261A] ring-2 ring-white"
          >
            {fmt(unread, lang)}
          </span>
        )}
      </button>
      {open && (
        <div
          data-testid="notifications-panel"
          className="absolute end-0 top-full z-30 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-[#E1E8E4] bg-white p-3 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <p className="text-sm font-extrabold text-[#0B4A36]">
              {t.notifications} · {fmt(unread, lang)} {t.unread}
            </p>
            <button
              type="button"
              aria-label={t.close}
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-[#6B7C74] hover:bg-[#EEF5F1]"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {alerts.length === 0 ? (
            <p className="px-1 py-4 text-sm text-[#6B7C74]">{t.noAlerts}</p>
          ) : (
            <ul className="max-h-96 space-y-2 overflow-y-auto pe-1">
              {alerts.slice(0, 8).map((alert) => (
                <AlertRow
                  key={alert.id}
                  alert={alert}
                  lang={lang}
                  role={role}
                  handlers={{
                    ...handlers,
                    onNavigate: (m, e) => {
                      setOpen(false);
                      handlers.onNavigate(m, e);
                    },
                  }}
                />
              ))}
            </ul>
          )}
          <div className="flex gap-2 px-1 pt-3">
            <button
              type="button"
              className={`${btnOutline} flex-1 justify-center !py-2 text-xs`}
              onClick={() => {
                setOpen(false);
                handlers.onNavigate(12);
              }}
            >
              {t.viewAllAlerts}
            </button>
            <button
              type="button"
              data-action="mark-all-read"
              disabled={unread === 0}
              className={`${btnGold} flex-1 justify-center !py-2 text-xs`}
              onClick={handlers.onMarkAllRead}
            >
              <CheckCheck className="size-4" aria-hidden /> {t.markAllRead}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Full notifications view (module 12). */
export function NotificationsModule({
  lang,
  role,
  alerts,
  handlers,
  driverRequests = [],
  onResolveDriverRequest,
}: {
  lang: Lang;
  role: Role;
  alerts: AlertWithRead[];
  handlers: AlertHandlers;
  /** Phase 10: driver self-service requests — GM/Admin inbox only. */
  driverRequests?: DriverRequest[];
  onResolveDriverRequest?: (id: string) => void;
}) {
  const t = P9[lang];
  const [severity, setSeverity] = useState<AlertSeverity | 'all'>('all');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const visible = alerts.filter(
    (a) =>
      (severity === 'all' || a.severity === severity) &&
      (!onlyUnread || !a.read),
  );
  const unread = alerts.filter((a) => !a.read).length;
  return (
    <div data-testid="notifications-module" className="space-y-4">
      <section className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
            <Bell className="size-5" aria-hidden /> {t.notifications}
          </h2>
          <span className="rounded-full bg-[#E8B04B] px-2.5 py-0.5 text-xs font-extrabold text-[#00261A]">
            {fmt(unread, lang)} {t.unread} · {fmt(alerts.length, lang)}
          </span>
          <button
            type="button"
            data-action="mark-all-read"
            disabled={unread === 0}
            className={`${btnGold} ms-auto`}
            onClick={handlers.onMarkAllRead}
          >
            <CheckCheck className="size-4" aria-hidden /> {t.markAllRead}
          </button>
        </div>
        <p className="mt-2 text-sm text-[#47554e]">{t.notificationsNote}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(['all', 'critical', 'warning', 'info'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={severity === s}
              onClick={() => setSeverity(s)}
              className={
                severity === s
                  ? 'rounded-full bg-[#0B4A36] px-3 py-1.5 text-xs font-bold text-[#F8F6EE]'
                  : 'rounded-full bg-[#EEF5F1] px-3 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#DCE9E1]'
              }
            >
              {s === 'all'
                ? L[lang].all
                : `${t.severity[s]} (${fmt(alerts.filter((a) => a.severity === s).length, lang)})`}
            </button>
          ))}
          <label className="ms-2 flex items-center gap-2 text-sm font-semibold text-[#0B4A36]">
            <input
              type="checkbox"
              checked={onlyUnread}
              onChange={(e) => setOnlyUnread(e.target.checked)}
              className="size-4 accent-[#0B4A36]"
            />
            {t.unread}
          </label>
        </div>
      </section>
      {visible.length === 0 ? (
        <p className={`${card} text-sm text-[#6B7C74]`}>{t.noAlerts}</p>
      ) : (
        <ul className="space-y-2">
          {visible.map((alert) => (
            <AlertRow
              key={alert.id}
              alert={alert}
              lang={lang}
              role={role}
              handlers={handlers}
            />
          ))}
        </ul>
      )}
      {(role === 'admin' || role === 'general_manager') && (
        <section className={card} data-testid="driver-requests-inbox">
          <h3 className="text-base font-extrabold text-[#0B4A36]">
            {P10[lang].adminRequests} ({fmt(driverRequests.length, lang)})
          </h3>
          <p className="mt-1 text-sm text-[#47554e]">
            {P10[lang].adminRequestsNote}
          </p>
          {driverRequests.length === 0 ? (
            <p className="mt-3 text-sm text-[#6B7C74]">
              {P10[lang].noRequests}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E1E8E4] text-sm">
              {driverRequests.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center gap-3 py-2.5"
                >
                  <span className="min-w-0 flex-1 font-semibold">
                    {lang === 'ar' ? r.titleAr : r.titleEn} ·{' '}
                    <span dir="ltr">{r.driverCode}</span>
                    {r.detail && (
                      <span className="block text-xs text-[#6B7C74]" dir="ltr">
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
                    {r.status === 'open'
                      ? P10[lang].requestOpen
                      : P10[lang].requestDone}
                  </span>
                  {r.status === 'open' && onResolveDriverRequest && (
                    <button
                      type="button"
                      data-action={`resolve-request-${r.id}`}
                      onClick={() => onResolveDriverRequest(r.id)}
                      className={btnOutline}
                    >
                      {P10[lang].markDone}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** Audit log viewer (module 13) — Admin/GM only, append-only. */
export function AuditModule({
  lang,
  role,
  auditLog,
  onAudit,
}: {
  lang: Lang;
  role: Role;
  auditLog: AuditEntry[];
  onAudit: (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
}) {
  const t = P9[lang];
  const p2 = P2[lang];
  const [query, setQuery] = useState('');
  const [actorRole, setActorRole] = useState<SessionRole | 'all'>('all');
  const [action, setAction] = useState('all');
  const [moduleName, setModuleName] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const facets = useMemo(() => auditFacets(auditLog), [auditLog]);
  const visible = useMemo(
    () =>
      filterAudit(auditLog, {
        query,
        actorRole,
        action,
        module: moduleName,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    [auditLog, query, actorRole, action, moduleName, dateFrom, dateTo],
  );
  const selected = auditLog.find((e) => e.id === selectedId) ?? null;

  if (!canViewAuditLog(role)) {
    return (
      <div
        data-testid="audit-module"
        className="flex items-start gap-3 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-4 text-sm text-[#5c430f]"
      >
        <Lock className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p>
          <strong>{p2.restricted}.</strong> {t.auditRestricted}
        </p>
      </div>
    );
  }

  const exportCsv = () => {
    const csv = auditCsv(visible, role);
    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vivantia-nova-audit-log-demo.csv';
    a.click();
    URL.revokeObjectURL(url);
    onAudit(
      'audit_log_exported',
      'audit',
      'drivers-portal',
      `تصدير سجل التدقيق CSV تجريبي (${visible.length} إدخال، مقنّع)`,
      `Exported demo audit log CSV (${visible.length} entries, masked)`,
    );
  };

  return (
    <div data-testid="audit-module" className="space-y-4">
      <section className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-extrabold text-[#0B4A36]">
            {t.auditTitle}
          </h2>
          <span className="rounded-full bg-[#EEF5F1] px-2.5 py-0.5 text-xs font-bold text-[#0B4A36]">
            {fmt(visible.length, lang)} / {fmt(auditLog.length, lang)}{' '}
            {t.entries}
          </span>
          <button
            type="button"
            data-testid="export-audit"
            className={`${btnGold} ms-auto`}
            onClick={exportCsv}
          >
            <Download className="size-4" aria-hidden /> {t.exportAuditCsv}
          </button>
        </div>
        <p className="mt-2 text-sm text-[#47554e]">{t.auditNote}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <label className="relative">
            <Search
              className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
              aria-hidden
            />
            <input
              data-testid="audit-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchAudit}
              className={`${inputCls} w-full ps-9`}
            />
          </label>
          <select
            data-testid="audit-filter-role"
            aria-label={t.actor}
            value={actorRole}
            onChange={(e) =>
              setActorRole(e.target.value as SessionRole | 'all')
            }
            className={inputCls}
          >
            <option value="all">{t.allRoles}</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {p2.roles[r]}
              </option>
            ))}
            <option value="driver">{p2.roles.driver}</option>
          </select>
          <select
            data-testid="audit-filter-action"
            aria-label={t.action}
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className={inputCls}
          >
            <option value="all">{t.allActions}</option>
            {facets.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            data-testid="audit-filter-module"
            aria-label={t.module}
            value={moduleName}
            onChange={(e) => setModuleName(e.target.value)}
            className={inputCls}
          >
            <option value="all">{t.allModules}</option>
            {facets.modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm font-semibold text-[#0B4A36]">
            {t.dateFrom}
            <input
              type="date"
              data-testid="audit-date-from"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className={`${inputCls} flex-1`}
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-[#0B4A36]">
            {t.dateTo}
            <input
              type="date"
              data-testid="audit-date-to"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className={`${inputCls} flex-1`}
            />
          </label>
        </div>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <table
          data-testid="audit-table"
          className="w-full min-w-[820px] text-sm"
        >
          <thead>
            <tr className="bg-[#0B4A36] text-start text-[#F8F6EE]">
              {[
                t.timestamp,
                t.actor,
                t.module,
                t.action,
                t.entity,
                t.details,
              ].map((h) => (
                <th key={h} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr
                key={e.id}
                data-testid="audit-row"
                onClick={() => setSelectedId(e.id)}
                className="cursor-pointer border-t border-[#E1E8E4] hover:bg-[#EEF5F1]"
              >
                <td
                  className="whitespace-nowrap px-4 py-3 font-mono text-xs"
                  dir="ltr"
                >
                  {e.timestamp.replace('T', ' ').slice(0, 19)}
                </td>
                <td className="px-4 py-3">
                  {p2.roles[e.actorRole]}
                  <span className="block text-xs text-[#6B7C74]" dir="ltr">
                    {maskActorEmail(e.actorEmail)}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs">{e.module}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.action}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.entityId}</td>
                <td className="max-w-72 px-4 py-3">
                  {maskSensitiveText(lang === 'ar' ? e.detailAr : e.detailEn)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="p-8 text-center text-sm text-[#6B7C74]">
            {t.auditEmpty}
          </p>
        )}
      </section>

      {selected && (
        <div
          className="vn-no-print fixed inset-0 z-40 flex items-end justify-center bg-[#001A12]/60 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.details}
          onClick={() => setSelectedId(null)}
        >
          <div
            data-testid="audit-detail"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-[#0B4A36]">
                {t.details}:{' '}
                <span className="font-mono text-sm">{selected.action}</span>
              </h3>
              <button
                type="button"
                aria-label={t.close}
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-[#6B7C74] hover:bg-[#EEF5F1]"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  [
                    t.actor,
                    `${p2.roles[selected.actorRole]} · ${maskActorEmail(selected.actorEmail)}`,
                  ],
                  [t.action, selected.action],
                  [t.module, selected.module],
                  [t.entity, selected.entityId],
                  [t.timestamp, selected.timestamp],
                  [t.beforeAfter, t.beforeAfterNote],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl bg-[#EEF5F1] px-3 py-2 ring-1 ring-[#E1E8E4]"
                >
                  <dt className="text-xs text-[#6B7C74]">{label}</dt>
                  <dd className="break-words text-sm font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 rounded-xl border border-[#E1E8E4] px-3 py-2 text-sm">
              {maskSensitiveText(
                lang === 'ar' ? selected.detailAr : selected.detailEn,
              )}
            </p>
            <p
              className="mt-2 text-xs text-[#6B7C74]"
              dir={lang === 'ar' ? 'ltr' : 'rtl'}
            >
              {maskSensitiveText(
                lang === 'ar' ? selected.detailEn : selected.detailAr,
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Print center (module 14) ───────────────────────────────────────── */

export interface PrintCenterProps {
  lang: Lang;
  role: Role;
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  runs: PayrollRun[];
  finance: FinanceState;
  documents: DocumentRecord[];
  attendance: AttendanceRecord[];
  violations: ViolationRecord[];
  settings: PortalSettings;
  onAudit: (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
}

type Selection =
  | { kind: 'template'; template: PrintTemplate }
  | { kind: 'quick'; id: QuickPrintId };

export function PrintCenterModule(props: PrintCenterProps) {
  const { lang, role, drivers, vehicles, runs, finance, documents } = props;
  const t = P9[lang];
  const lt = L[lang];
  const p2 = P2[lang];
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<TemplateGroup | 'all'>('all');
  const [selection, setSelection] = useState<Selection>(() => ({
    kind: 'template',
    template: searchTemplates('', 'all').find((x) => x.id === 'pay_slip')!,
  }));
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? '');
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? '');
  const [runId, setRunId] = useState(runs[runs.length - 1]?.id ?? '');
  const [expenseId, setExpenseId] = useState(finance.expenses[0]?.id ?? '');
  const [maintenanceId, setMaintenanceId] = useState(
    finance.maintenance[0]?.id ?? '',
  );
  const [violationId, setViolationId] = useState(props.violations[0]?.id ?? '');

  const templates = searchTemplates(query, group);
  const driver = drivers.find((d) => d.id === driverId) ?? drivers[0];
  const vehicle = vehicles.find((v) => v.id === vehicleId) ?? vehicles[0];
  const run = runs.find((r) => r.id === runId) ?? runs[runs.length - 1];
  const expense =
    finance.expenses.find((e) => e.id === expenseId) ?? finance.expenses[0];
  const maintenance =
    finance.maintenance.find((m) => m.id === maintenanceId) ??
    finance.maintenance[0];
  const violation =
    props.violations.find((v) => v.id === violationId) ?? props.violations[0];

  const masking = printMasking(role);
  const money = (amount: number) =>
    masking.salary ? `${fmt(amount, lang)} ${t.sar}` : MASK;
  const driverName = (d: DemoDriver | undefined) =>
    d ? `${lang === 'ar' ? d.nameAr : d.nameEn} · ${d.code}` : '—';
  const categoryLabel = (d: DemoDriver) =>
    d.category === 'sponsored_t1'
      ? lt.t1
      : d.category === 'sponsored_t2'
        ? lt.t2
        : lt.freelancer;

  const selectedFinance =
    selection.kind === 'template'
      ? selection.template.finance
      : (QUICK_PRINTS.find((q) => q.id === selection.id)?.finance ?? false);
  const canPrint = canPrintTemplate({ finance: selectedFinance }, role);
  const title =
    selection.kind === 'template'
      ? lang === 'ar'
        ? selection.template.ar
        : selection.template.en
      : lang === 'ar'
        ? QUICK_PRINTS.find((q) => q.id === selection.id)!.ar
        : QUICK_PRINTS.find((q) => q.id === selection.id)!.en;
  const entityCode =
    selection.kind === 'quick'
      ? selection.id
      : selection.template.entity === 'vehicle'
        ? (vehicle?.plateEn ?? 'vehicle')
        : selection.template.entity === 'payroll_run'
          ? (run?.period ?? 'run')
          : (driver?.code ?? 'driver');
  const docNo = docNumberFor(
    selection.kind === 'template' ? selection.template.id : selection.id,
    entityCode,
    todayIso(),
  );
  const placeholders =
    selection.kind === 'template'
      ? requiredPlaceholdersFor(selection.template, props.settings.company)
      : requiredPlaceholdersFor(
          {
            id: selection.id,
            group: 'operations',
            ar: '',
            en: '',
            entity: 'driver',
            finance: selectedFinance,
            requiredPlaceholders:
              selection.id === 'payroll_summary' ? ['qr_payload'] : [],
          },
          props.settings.company,
        );

  /** Preview fields for the current selection, RBAC-masked. */
  const fields = useMemo((): [string, string][] => {
    if (!driver) return [];
    const extras = driverExtras(driver);
    const net = calculateDriverPayroll({
      category: driver.category,
      ordersAchieved: driver.ordersThisMonth,
      deductions: driver.deductions,
      rule: payrollRuleFor(
        props.settings,
        driver.category,
        driver.freelancerRule,
      ),
    }).netPayroll;
    const driverFields: [string, string][] = [
      [lt.driver, driverName(driver)],
      [t.iqama, maskIqama(extras.iqamaFullDemo, role)],
      [t.category, categoryLabel(driver)],
      [t.platform, lt.platforms[driver.platform]],
      [t.joinDate, driver.joinDate],
      [t.supervisor, lang === 'ar' ? driver.supervisorAr : driver.supervisorEn],
      [t.phone, driver.phone],
    ];
    const vehicleFields: [string, string][] = vehicle
      ? [
          [
            t.vehicle,
            `${lang === 'ar' ? vehicle.plateAr : vehicle.plateEn} · ${vehicle.make} ${vehicle.model} ${vehicle.year}`,
          ],
          [
            lt.driver,
            driverName(
              drivers.find((d) => d.id === vehicle.driverId) ?? driver,
            ),
          ],
          [t.odometer, fmt(vehicle.odometerKm, lang)],
          [t.status, vehicle.status],
          [
            lang === 'ar'
              ? 'انتهاء التأمين / الفحص / الاستمارة'
              : 'Insurance / inspection / registration expiry',
            [
              vehicle.insuranceExpiryInDays,
              vehicle.inspectionExpiryInDays,
              vehicle.registrationExpiryInDays,
            ]
              .map((d) => expiryDate(d))
              .join(' · '),
          ],
        ]
      : [];
    if (selection.kind === 'quick') {
      switch (selection.id) {
        case 'driver_card':
          return [
            ...driverFields,
            [t.vehicle, driver.vehiclePlate ?? '—'],
            [t.iban, maskIban(extras.ibanDemo, role)],
          ];
        case 'payroll_summary':
          return run
            ? [
                [t.period, run.period],
                [t.status, run.status],
                [t.driversCount, fmt(run.totals.drivers, lang)],
                [t.netPayroll, money(run.totals.netPayroll)],
              ]
            : [];
        case 'expense_report':
          return [
            [
              t.total,
              money(
                finance.expenses
                  .filter((e) => e.status !== 'rejected')
                  .reduce((s, e) => s + e.amount, 0),
              ),
            ],
            [
              t.status,
              `${fmt(finance.expenses.filter((e) => e.status === 'pending').length, lang)} pending`,
            ],
          ];
        case 'document_expiry_list':
          return [
            [t.document, fmt(documents.length, lang)],
            [
              t.expiry,
              fmt(
                documents.filter(
                  (d) => d.status === 'expired' || d.status === 'expiring',
                ).length,
                lang,
              ),
            ],
          ];
        case 'attendance_sheet': {
          const summary = summarizeAttendance(
            props.attendance,
            driver.id,
            monthOf(todayIso()),
          );
          return [
            [lt.driver, driverName(driver)],
            [t.period, monthOf(todayIso())],
            [t.present, fmt(summary.present + summary.late, lang)],
            [t.absent, fmt(summary.absent, lang)],
            [t.late, fmt(summary.late, lang)],
            [t.attendanceRate, `${fmt(summary.rate, lang)}%`],
          ];
        }
      }
    }
    const tpl = selection.template;
    switch (tpl.entity) {
      case 'vehicle':
        return vehicleFields;
      case 'maintenance':
        return maintenance
          ? [
              [t.vehicle, vehiclePlateOf(maintenance.vehicleId)],
              [
                t.description,
                lang === 'ar'
                  ? maintenance.descriptionAr
                  : maintenance.descriptionEn,
              ],
              [t.status, maintenance.status],
              [t.date, maintenance.scheduledDate ?? maintenance.reportedDate],
              [t.cost, money(maintenance.cost)],
              [t.odometer, fmt(maintenance.odometerKm, lang)],
            ]
          : [];
      case 'violation':
        return violation
          ? [
              [
                lt.driver,
                driverName(
                  drivers.find((d) => d.id === violation.driverId) ?? driver,
                ),
              ],
              [t.date, violation.date],
              [t.note, lang === 'ar' ? violation.noteAr : violation.noteEn],
              [t.status, violation.status],
              [t.amount, money(violation.amount)],
            ]
          : [];
      case 'expense':
        return expense
          ? [
              [t.category, expense.category],
              [t.date, expense.date],
              [t.note, lang === 'ar' ? expense.noteAr : expense.noteEn],
              [t.status, expense.status],
              [t.amount, money(expense.amount)],
              [
                lt.driver,
                expense.driverId
                  ? driverName(drivers.find((d) => d.id === expense.driverId))
                  : '—',
              ],
            ]
          : [];
      case 'payroll_run': {
        const line = run?.lines.find((l) => l.driverId === driver.id);
        return [
          ...driverFields,
          [t.period, run?.period ?? '—'],
          [t.salary, money(line?.netPayroll ?? net)],
          [t.iban, maskIban(extras.ibanDemo, role)],
        ];
      }
      default:
        return tpl.finance
          ? [
              ...driverFields,
              [t.salary, money(net)],
              [t.iban, maskIban(extras.ibanDemo, role)],
            ]
          : driverFields;
    }
    function vehiclePlateOf(id: string) {
      const v = vehicles.find((x) => x.id === id);
      return v ? (lang === 'ar' ? v.plateAr : v.plateEn) : id;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selection,
    driver,
    vehicle,
    run,
    expense,
    maintenance,
    violation,
    lang,
    role,
  ]);

  /** Table rows for quick report prints. */
  const tableRows = useMemo((): { head: string[]; rows: string[][] } | null => {
    if (selection.kind !== 'quick') return null;
    if (selection.id === 'payroll_summary' && run) {
      return {
        head: [t.code, t.name, t.category, lt.orders, t.netPayroll],
        rows: run.lines.map((l) => [
          l.code,
          lang === 'ar' ? l.nameAr : l.nameEn,
          l.category,
          fmt(l.orders, lang),
          money(l.netPayroll),
        ]),
      };
    }
    if (selection.id === 'expense_report') {
      return {
        head: [t.date, t.category, t.note, t.status, t.amount],
        rows: finance.expenses
          .slice(0, 15)
          .map((e) => [
            e.date,
            e.category,
            lang === 'ar' ? e.noteAr : e.noteEn,
            e.status,
            money(e.amount),
          ]),
      };
    }
    if (selection.id === 'document_expiry_list') {
      return {
        head: [t.document, t.owner, t.expiry, t.daysLeft, t.status],
        rows: [...documents]
          .sort((a, b) => (a.expiryInDays ?? 9999) - (b.expiryInDays ?? 9999))
          .slice(0, 15)
          .map((d) => [
            lang === 'ar' ? d.nameAr : d.nameEn,
            lang === 'ar' ? d.ownerAr : d.ownerEn,
            d.expiryDate ?? t.required,
            d.expiryInDays === null ? '—' : fmt(d.expiryInDays, lang),
            d.status,
          ]),
      };
    }
    if (selection.id === 'attendance_sheet') {
      const month = monthOf(todayIso());
      return {
        head: [t.code, t.name, t.present, t.absent, t.late, t.attendanceRate],
        rows: drivers.map((d) => {
          const s = summarizeAttendance(props.attendance, d.id, month);
          return [
            d.code,
            lang === 'ar' ? d.nameAr : d.nameEn,
            fmt(s.present + s.late, lang),
            fmt(s.absent, lang),
            fmt(s.late, lang),
            `${fmt(s.rate, lang)}%`,
          ];
        }),
      };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, run, finance, documents, drivers, lang, role]);

  const print = () => {
    if (!canPrint) return;
    props.onAudit(
      'template_printed',
      'print_center',
      docNo,
      `طباعة ${title} ${docNo} من مركز الطباعة (تجريبي)`,
      `Printed ${title} ${docNo} from print center (demo)`,
    );
    setTimeout(() => window.print(), 60);
  };

  const company = props.settings.company;
  const requiredValue = (value: string) => value || t.required;

  return (
    <div data-testid="print-module" className="space-y-4">
      <section className={`${card} vn-no-print`}>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
          <Printer className="size-5" aria-hidden /> {t.printTitle}
        </h2>
        <p className="mt-2 text-sm text-[#47554e]">{t.printNote}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
              aria-hidden
            />
            <input
              data-testid="template-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchTemplates}
              className={`${inputCls} w-full ps-9`}
            />
          </label>
          <select
            data-testid="template-group"
            aria-label={t.allGroups}
            value={group}
            onChange={(e) => setGroup(e.target.value as TemplateGroup | 'all')}
            className={inputCls}
          >
            <option value="all">{t.allGroups}</option>
            {TEMPLATE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {p2.templateGroups[g]}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {TEMPLATE_GROUPS.filter((g) => group === 'all' || group === g).map(
            (g) => (
              <div key={g} className="rounded-2xl bg-[#EEF5F1] p-4">
                <h3 className="font-bold text-[#0B4A36]">
                  {p2.templateGroups[g]} (
                  {fmt(templates.filter((x) => x.group === g).length, lang)})
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {templates
                    .filter((x) => x.group === g)
                    .map((tpl) => {
                      const allowed = canPrintTemplate(tpl, role);
                      const active =
                        selection.kind === 'template' &&
                        selection.template.id === tpl.id;
                      return (
                        <li key={tpl.id}>
                          <button
                            type="button"
                            data-template={tpl.id}
                            aria-pressed={active}
                            disabled={!allowed}
                            title={allowed ? undefined : t.restrictedForRole}
                            onClick={() =>
                              setSelection({ kind: 'template', template: tpl })
                            }
                            className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm font-semibold ${
                              active
                                ? 'bg-[#00261A] text-[#F8F6EE]'
                                : 'bg-white text-[#0C1F18] ring-1 ring-[#E1E8E4] hover:bg-[#EEF5F1]'
                            } disabled:cursor-not-allowed disabled:opacity-45`}
                          >
                            <FileText className="size-4 shrink-0" aria-hidden />
                            <span className="flex-1">
                              {lang === 'ar' ? tpl.ar : tpl.en}
                            </span>
                            {tpl.finance && (
                              <span className="rounded-full bg-[#FEF8E6] px-2 py-0.5 text-[11px] font-bold text-[#5c430f] ring-1 ring-[#E8B04B]">
                                {t.financeTemplate}
                              </span>
                            )}
                            {!allowed && (
                              <Lock className="size-4 shrink-0" aria-hidden />
                            )}
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ),
          )}
        </div>
        <h3 className="mt-5 font-bold text-[#0B4A36]">{t.quickPrints}</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_PRINTS.map((q) => {
            const allowed = canPrintTemplate(q, role);
            const active = selection.kind === 'quick' && selection.id === q.id;
            return (
              <button
                key={q.id}
                type="button"
                data-quick-print={q.id}
                aria-pressed={active}
                disabled={!allowed}
                title={allowed ? undefined : t.restrictedForRole}
                onClick={() => setSelection({ kind: 'quick', id: q.id })}
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                  active
                    ? 'bg-[#00261A] text-[#F8F6EE]'
                    : 'bg-[#EEF5F1] text-[#0B4A36] hover:bg-[#DCE9E1]'
                } disabled:cursor-not-allowed disabled:opacity-45`}
              >
                {lang === 'ar' ? q.ar : q.en}
                {q.finance ? ` · ${t.financeTemplate}` : ''}
              </button>
            );
          })}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.selectDriver}
            <select
              data-testid="print-driver"
              value={driver?.id ?? ''}
              onChange={(e) => setDriverId(e.target.value)}
              className={`${inputCls} mt-1 w-full`}
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {driverName(d)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.selectVehicle}
            <select
              data-testid="print-vehicle"
              value={vehicle?.id ?? ''}
              onChange={(e) => setVehicleId(e.target.value)}
              className={`${inputCls} mt-1 w-full`}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {lang === 'ar' ? v.plateAr : v.plateEn} · {v.make} {v.model}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.selectRun}
            <select
              data-testid="print-run"
              value={run?.id ?? ''}
              onChange={(e) => setRunId(e.target.value)}
              className={`${inputCls} mt-1 w-full`}
            >
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.period} · {r.status}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.selectExpense}
            <select
              data-testid="print-expense"
              value={expense?.id ?? ''}
              onChange={(e) => setExpenseId(e.target.value)}
              className={`${inputCls} mt-1 w-full`}
            >
              {finance.expenses.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.date} · {lang === 'ar' ? e.noteAr : e.noteEn}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.selectMaintenance}
            <select
              data-testid="print-maintenance"
              value={maintenance?.id ?? ''}
              onChange={(e) => setMaintenanceId(e.target.value)}
              className={`${inputCls} mt-1 w-full`}
            >
              {finance.maintenance.map((m) => (
                <option key={m.id} value={m.id}>
                  {lang === 'ar' ? m.descriptionAr : m.descriptionEn} ·{' '}
                  {m.status}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-[#0B4A36]">
            {t.selectViolation}
            <select
              data-testid="print-violation"
              value={violation?.id ?? ''}
              onChange={(e) => setViolationId(e.target.value)}
              className={`${inputCls} mt-1 w-full`}
            >
              {props.violations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.date} · {lang === 'ar' ? v.noteAr : v.noteEn}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <h3 className="vn-no-print font-bold text-[#0B4A36]">
        {t.preview}: {title}
      </h3>
      <section
        data-testid="print-preview"
        className="vn-print-area rounded-2xl border border-[#E1E8E4] bg-white p-5 shadow-sm"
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
                {lang === 'ar' ? company.nameAr : company.nameEn} ·{' '}
                {t.demoWatermark}
              </p>
              <p className="text-xs text-[#6B7C74]">
                {t.cr}: {requiredValue(company.crNumber)} · {t.vat}:{' '}
                {requiredValue(company.vatNumber)} · {t.address}:{' '}
                {requiredValue(
                  lang === 'ar' ? company.addressAr : company.addressEn,
                )}{' '}
                · {t.phone}: {requiredValue(company.phone)}
              </p>
            </div>
          </div>
          <div className="text-sm">
            <p>
              <strong>{t.docNumber}:</strong> {docNo}
            </p>
            <p>
              {t.generatedBy}: {p2.roles[role]}
            </p>
            <p>{todayIso()}</p>
          </div>
        </div>
        <h4 className="mt-4 text-lg font-extrabold text-[#0B4A36]">{title}</h4>
        {!canPrint ? (
          <p className="mt-3 flex items-center gap-2 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2 text-sm text-[#5c430f]">
            <Lock className="size-4" aria-hidden /> {t.restrictedForRole}
          </p>
        ) : (
          <>
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {fields.map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl bg-[#EEF5F1] px-3 py-2 ring-1 ring-[#E1E8E4]"
                >
                  <dt className="text-xs text-[#6B7C74]">{label}</dt>
                  <dd className="break-words font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {tableRows && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="bg-[#0B4A36] text-start text-[#F8F6EE]">
                      {tableRows.head.map((h) => (
                        <th
                          key={h}
                          className="px-3 py-2 text-start font-semibold"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.rows.map((row, i) => (
                      <tr key={i} className="border-t border-[#E1E8E4]">
                        {row.map((cell, j) => (
                          <td key={j} className="px-3 py-2">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        {placeholders.length > 0 && (
          <div className="mt-5 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2 text-sm text-[#5c430f]">
            <strong>{t.requiredPlaceholders}:</strong>{' '}
            {placeholders
              .map((p) => `${t.placeholderNames[p] ?? p} (${t.required})`)
              .join(' · ')}
            <span className="block text-xs">{t.requiredNote}</span>
          </div>
        )}
        <div className="mt-6 grid grid-cols-3 gap-4 text-center text-xs text-[#6B7C74]">
          {t.signatures.map((s) => (
            <div key={s} className="border-t border-[#E1E8E4] pt-2">
              {s}
            </div>
          ))}
        </div>
      </section>
      <div className="vn-no-print flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="print-now"
          disabled={!canPrint}
          className={btnGold}
          onClick={print}
        >
          <Printer className="size-4" aria-hidden /> {t.printNow}: {title}
        </button>
        {!canPrint && (
          <span className="flex items-center text-xs text-[#6B7C74]">
            {t.restrictedForRole}
          </span>
        )}
      </div>
    </div>
  );
}

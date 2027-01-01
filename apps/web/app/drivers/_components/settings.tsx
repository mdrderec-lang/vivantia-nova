'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 6: Settings.
 * Company profile (CR/VAT/address/phone/email REQUIRED placeholders),
 * payroll rule settings (founder defaults; changes affect NEW
 * calculations only — locked runs immutable), platform settings link
 * (Phase 5 REQUIRED rates reused, not redefined), read-only Part 10
 * permission matrix, alert thresholds, language/theme preferences,
 * demo reset. Editing Admin/GM only; Accountant read-only; Supervisor
 * read-only with payroll figures masked (view_salary = no).
 */
import { useState } from 'react';

import {
  AlertTriangle,
  Download,
  Lock,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';

import type { DemoDriver } from '~/lib/drivers/demo-data';
import type { PlatformSettings } from '~/lib/drivers/finance';
import {
  canImportExport,
  DRIVERS_CSV_TEMPLATE,
  importDriversCsv,
  importVehiclesCsv,
  parsePortalImport,
  portalExportCounts,
  VEHICLES_CSV_TEMPLATE,
  type CsvImportResult,
  type ImportIssue,
  type PortalStateSnapshot,
} from '~/lib/drivers/import-export';
import type { DemoVehicle } from '~/lib/drivers/operations';
import {
  canEditSettings,
  canViewPayrollRules,
  DEFAULT_SETTINGS,
  payrollRulesCustomized,
  type PortalSettings,
} from '~/lib/drivers/overview';
import {
  PERMISSION_MATRIX,
  ROLES,
  type Permission,
  type Role,
} from '~/lib/drivers/permissions';

import type { DataReadinessInput, GoLiveState } from '~/lib/drivers/go-live';
import type { CompanySettings } from '~/lib/drivers/overview';

import { GoLiveWizard } from './go-live';
import { fmt, L, P2, P6, type Lang } from './labels';

const MASK = '••••••';
const inputCls =
  'w-full rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50 disabled:opacity-50';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const card =
  'min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';

const PERMISSION_LABELS: Record<Permission, { ar: string; en: string }> = {
  view_driver_list: { ar: 'عرض قائمة السائقين', en: 'View driver list' },
  view_basic_profile: { ar: 'عرض الملف الأساسي', en: 'View basic profile' },
  view_full_iqama: { ar: 'عرض رقم الإقامة الكامل', en: 'View full iqama' },
  view_iban: { ar: 'عرض الآيبان', en: 'View IBAN' },
  view_salary: { ar: 'عرض الرواتب', en: 'View salary' },
  view_payroll_period: { ar: 'عرض فترة الرواتب', en: 'View payroll period' },
  create_driver: { ar: 'إنشاء سائق', en: 'Create driver' },
  edit_driver: { ar: 'تعديل سائق', en: 'Edit driver' },
  edit_salary_rule: { ar: 'تعديل قاعدة الراتب', en: 'Edit salary rule' },
  approve_deductions: { ar: 'اعتماد الخصومات', en: 'Approve deductions' },
  calculate_payroll: { ar: 'حساب الرواتب', en: 'Calculate payroll' },
  approve_payroll: { ar: 'اعتماد الرواتب', en: 'Approve payroll' },
  export_payroll: { ar: 'تصدير الرواتب', en: 'Export payroll' },
  upload_documents: { ar: 'رفع المستندات', en: 'Upload documents' },
  verify_documents: { ar: 'توثيق المستندات', en: 'Verify documents' },
  download_documents: { ar: 'تنزيل المستندات', en: 'Download documents' },
  assign_vehicle: { ar: 'إسناد مركبة', en: 'Assign vehicle' },
  add_violations: { ar: 'إضافة مخالفات', en: 'Add violations' },
  suspend_driver: { ar: 'إيقاف سائق', en: 'Suspend driver' },
  terminate_driver: { ar: 'إنهاء سائق', en: 'Terminate driver' },
  archive_driver: { ar: 'أرشفة سائق', en: 'Archive driver' },
  restore_archived_driver: {
    ar: 'استعادة مؤرشف',
    en: 'Restore archived driver',
  },
  view_audit_log: { ar: 'عرض سجل التدقيق', en: 'View audit log' },
  bulk_export_drivers: {
    ar: 'تصدير جماعي للسائقين',
    en: 'Bulk export drivers',
  },
  manage_payroll_rules: {
    ar: 'إدارة قواعد الرواتب في الإعدادات',
    en: 'Manage payroll rules in settings',
  },
};

export interface SettingsProps {
  lang: Lang;
  role: Role;
  settings: PortalSettings;
  platformSettings: PlatformSettings[];
  /** Returns an error message key or null on success (portal audits). */
  onSave: (next: PortalSettings) => string | null;
  onNavigate: (moduleIndex: number) => void;
  onResetDemo: () => void;
  /* Phase 7 import/export (Admin/GM only; portal owns state + audit). */
  existingDrivers: DemoDriver[];
  existingVehicles: DemoVehicle[];
  onExportState: () => void;
  onImportState: (state: PortalStateSnapshot) => void;
  onImportDrivers: (records: DemoDriver[]) => void;
  onImportVehicles: (records: DemoVehicle[]) => void;
  onAudit: (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
  /* Phase 11 go-live wizard + readiness (portal owns state + audit). */
  goLive: GoLiveState;
  onSaveGoLive: (next: GoLiveState, company: CompanySettings) => string | null;
  goLiveData: DataReadinessInput;
}

/* Phase 7 import/export labels (inline ar/en, like the wizard). */
const IE = {
  ar: {
    title: 'الاستيراد والتصدير (تجريبي)',
    note: 'تصدير/استيراد الحالة الكاملة (JSON) واستيراد السائقين والمركبات (CSV) — للمدير العام والإدارة فقط. لا تستورد أرقام إقامة أو آيبان كاملة أبداً؛ القيم المقنّعة فقط.',
    locked:
      'الاستيراد والتصدير متاح للمدير العام والإدارة فقط. دورك الحالي للاطّلاع فقط في هذا القسم.',
    exportState: 'تصدير الحالة الكاملة (JSON)',
    importState: 'استيراد الحالة الكاملة (JSON)',
    driversTemplate: 'قالب السائقين (CSV)',
    vehiclesTemplate: 'قالب المركبات (CSV)',
    importDrivers: 'استيراد سائقين (CSV)',
    importVehicles: 'استيراد مركبات (CSV)',
    preview: 'معاينة الاستيراد',
    file: 'الملف',
    validRows: 'صفوف صالحة',
    errorRows: 'صفوف بها أخطاء',
    apply: 'تأكيد التطبيق',
    cancel: 'إلغاء',
    replaceWarning:
      'تحذير: تطبيق استيراد الحالة يستبدل كل بيانات البوابة التجريبية الحالية (السائقين والمركبات والرواتب والمالية والإعدادات والمستندات).',
    csvNote:
      'سيتم تطبيق الصفوف الصالحة فقط وإضافتها إلى البيانات الحالية؛ الصفوف الخاطئة تُتخطى.',
    counts: 'محتويات الملف',
    drivers: 'سائقون',
    vehicles: 'مركبات',
    runs: 'مسيرات رواتب',
    expenses: 'مصروفات',
    documents: 'مستندات مخصصة',
    row: 'صف',
    status: 'الحالة',
    record: 'السجل',
    errors: 'الأخطاء',
    ok: 'صالح',
    invalid: 'غير صالح',
    applied: 'تم تطبيق الاستيراد (تجريبي) وتسجيله في سجل التدقيق.',
    readError: 'تعذّرت قراءة الملف.',
    moreRows: 'صفوف إضافية غير معروضة',
  },
  en: {
    title: 'Import / Export (demo)',
    note: 'Full-state export/import (JSON) and driver/vehicle CSV import — Admin/GM only. Never import full iqama or IBAN numbers; masked values only.',
    locked:
      'Import/export is available to Admin and the General Manager only. Your current role is read-only in this section.',
    exportState: 'Export full state (JSON)',
    importState: 'Import full state (JSON)',
    driversTemplate: 'Drivers template (CSV)',
    vehiclesTemplate: 'Vehicles template (CSV)',
    importDrivers: 'Import drivers (CSV)',
    importVehicles: 'Import vehicles (CSV)',
    preview: 'Import preview',
    file: 'File',
    validRows: 'valid rows',
    errorRows: 'rows with errors',
    apply: 'Confirm apply',
    cancel: 'Cancel',
    replaceWarning:
      'Warning: applying a state import replaces ALL current demo portal data (drivers, vehicles, payroll, finance, settings, documents).',
    csvNote:
      'Only valid rows are applied and appended to current data; error rows are skipped.',
    counts: 'File contents',
    drivers: 'drivers',
    vehicles: 'vehicles',
    runs: 'payroll runs',
    expenses: 'expenses',
    documents: 'custom documents',
    row: 'Row',
    status: 'Status',
    record: 'Record',
    errors: 'Errors',
    ok: 'Valid',
    invalid: 'Invalid',
    applied: 'Import applied (demo) and recorded in the audit log.',
    readError: 'Could not read the file.',
    moreRows: 'more rows not shown',
  },
} as const;

type ImportPreview =
  | {
      kind: 'state';
      fileName: string;
      ok: boolean;
      errors: ImportIssue[];
      state: PortalStateSnapshot | null;
    }
  | {
      kind: 'drivers';
      fileName: string;
      result: CsvImportResult<DemoDriver>;
    }
  | {
      kind: 'vehicles';
      fileName: string;
      result: CsvImportResult<DemoVehicle>;
    };

function downloadText(fileName: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function SettingsModule(props: SettingsProps) {
  const { lang, role } = props;
  const t = L[lang];
  const p6 = P6[lang];
  const editable = canEditSettings(role);
  const seeRules = canViewPayrollRules(role);
  const [draft, setDraft] = useState<PortalSettings>(props.settings);
  const [message, setMessage] = useState<'saved' | 'invalid' | null>(null);
  const ie = IE[lang];
  const canIe = canImportExport(role);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importApplied, setImportApplied] = useState(false);
  const [importReadError, setImportReadError] = useState(false);

  const readFile = async (
    file: File | undefined,
    handle: (text: string) => ImportPreview,
  ) => {
    if (!file || !canIe) return;
    setImportApplied(false);
    setImportReadError(false);
    try {
      setPreview(handle(await file.text()));
    } catch {
      setPreview(null);
      setImportReadError(true);
    }
  };

  const downloadTemplate = (kind: 'drivers' | 'vehicles') => {
    if (!canIe) return;
    // BOM so Excel renders the Arabic example row correctly.
    downloadText(
      kind === 'drivers'
        ? 'vivantia-nova-drivers-template.csv'
        : 'vivantia-nova-vehicles-template.csv',
      `\uFEFF${kind === 'drivers' ? DRIVERS_CSV_TEMPLATE : VEHICLES_CSV_TEMPLATE}`,
      'text/csv;charset=utf-8',
    );
    props.onAudit(
      'csv_template_downloaded',
      'settings',
      kind,
      `تنزيل قالب CSV تجريبي (${kind === 'drivers' ? 'السائقين' : 'المركبات'})`,
      `Downloaded demo CSV template (${kind})`,
    );
  };

  const applyPreview = () => {
    if (!preview || !canIe) return;
    if (preview.kind === 'state') {
      if (!preview.ok || !preview.state) return;
      props.onImportState(preview.state);
    } else if (preview.kind === 'drivers') {
      if (preview.result.records.length === 0) return;
      props.onImportDrivers(preview.result.records);
    } else {
      if (preview.result.records.length === 0) return;
      props.onImportVehicles(preview.result.records);
    }
    setPreview(null);
    setImportApplied(true);
  };

  const previewCounts =
    preview?.kind === 'state' && preview.state
      ? portalExportCounts(preview.state)
      : null;

  const issueText = (e: ImportIssue) =>
    `${e.row ? `${ie.row} ${e.row}${e.field ? ` · ${e.field}` : ''}: ` : ''}${
      lang === 'ar' ? e.messageAr : e.messageEn
    }`;

  const fileButton = (
    label: string,
    testId: string,
    accept: string,
    handle: (text: string, fileName: string) => ImportPreview,
  ) => (
    <label className={`${btnOutline} cursor-pointer`}>
      <Upload className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{label}</span>
      <input
        type="file"
        accept={accept}
        data-testid={testId}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void readFile(file, (text) => handle(text, file?.name ?? ''));
        }}
      />
    </label>
  );
  // Re-sync the draft when persisted settings change underneath us
  // (reset demo / role switch does not change settings).
  const [syncedVersion, setSyncedVersion] = useState(props.settings.version);
  if (props.settings.version !== syncedVersion) {
    setSyncedVersion(props.settings.version);
    setDraft(props.settings);
  }

  const setCompany = (key: keyof PortalSettings['company'], value: string) =>
    setDraft((d) => ({ ...d, company: { ...d.company, [key]: value } }));
  const setT1 = (key: keyof PortalSettings['payroll']['t1'], value: number) =>
    setDraft((d) => ({
      ...d,
      payroll: { ...d.payroll, t1: { ...d.payroll.t1, [key]: value } },
    }));
  const setT2 = (key: keyof PortalSettings['payroll']['t2'], value: number) =>
    setDraft((d) => ({
      ...d,
      payroll: { ...d.payroll, t2: { ...d.payroll.t2, [key]: value } },
    }));

  const save = () => {
    const error = props.onSave(draft);
    setMessage(error ? 'invalid' : 'saved');
  };

  const numField = (
    label: string,
    value: number,
    onChange: (n: number) => void,
    testId?: string,
  ) => (
    <label className="block text-sm font-semibold">
      {label}
      <input
        type={seeRules ? 'number' : 'text'}
        inputMode="numeric"
        data-testid={testId}
        value={seeRules ? value : MASK}
        disabled={!editable || !seeRules}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`${inputCls} mt-1`}
        dir="ltr"
      />
    </label>
  );

  const textField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    required = false,
  ) => (
    <label className="block text-sm font-semibold">
      {label}
      {required && !value.trim() && (
        <span className="ms-2 rounded-full bg-red-700 px-2 py-0.5 text-[10px] font-bold text-white">
          REQUIRED
        </span>
      )}
      <input
        value={value}
        disabled={!editable}
        placeholder={required ? p6.requiredPlaceholder : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} mt-1`}
      />
    </label>
  );

  return (
    <div data-testid="settings-module" className="space-y-5">
      <div>
        <p className="text-sm text-[#6B7C74]">{p6.settingsNote}</p>
        <p className="mt-1 text-xs text-[#6B7C74]">
          {p6.version}: {fmt(props.settings.version, lang)} · {p6.lastUpdated}:{' '}
          {props.settings.updatedAt
            ? `${props.settings.updatedAt.slice(0, 16).replace('T', ' ')} · ${props.settings.updatedBy ?? ''}`
            : p6.never}
        </p>
      </div>
      {!editable && (
        <p className="rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]">
          {p6.readOnlySettings}
          {role === 'supervisor' && ` ${p6.supervisorSettingsMasked}`}
        </p>
      )}
      {message === 'saved' && (
        <p
          role="status"
          className="rounded-2xl border border-[#0B4A36] bg-[#EEF5F1] px-4 py-3 text-sm font-semibold text-[#0B4A36]"
        >
          {p6.settingsSaved}
        </p>
      )}
      {message === 'invalid' && (
        <p
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
        >
          {p6.settingsInvalid}
        </p>
      )}

      <GoLiveWizard
        lang={lang}
        role={role}
        settings={props.settings}
        platformSettings={props.platformSettings}
        goLive={props.goLive}
        data={props.goLiveData}
        onSaveSettings={props.onSave}
        onSaveGoLive={props.onSaveGoLive}
        onNavigate={props.onNavigate}
        onAudit={props.onAudit}
      />

      <section className={card}>
        <h3 className="mb-4 text-base font-bold text-[#0B4A36]">
          {p6.companyProfile}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {textField(p6.companyNameAr, draft.company.nameAr, (v) =>
            setCompany('nameAr', v),
          )}
          {textField(p6.companyNameEn, draft.company.nameEn, (v) =>
            setCompany('nameEn', v),
          )}
          {textField(
            p6.crNumber,
            draft.company.crNumber,
            (v) => setCompany('crNumber', v),
            true,
          )}
          {textField(
            p6.vatNumber,
            draft.company.vatNumber,
            (v) => setCompany('vatNumber', v),
            true,
          )}
          {textField(
            p6.addressAr,
            draft.company.addressAr,
            (v) => setCompany('addressAr', v),
            true,
          )}
          {textField(
            p6.addressEn,
            draft.company.addressEn,
            (v) => setCompany('addressEn', v),
            true,
          )}
          {textField(
            p6.phone,
            draft.company.phone,
            (v) => setCompany('phone', v),
            true,
          )}
          {textField(
            p6.email,
            draft.company.email,
            (v) => setCompany('email', v),
            true,
          )}
        </div>
      </section>

      <section className={card} data-testid="payroll-rules-settings">
        <h3 className="mb-2 text-base font-bold text-[#0B4A36]">
          {p6.payrollRules}
        </h3>
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2.5 text-sm text-[#5c430f]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {p6.payrollRulesWarning}{' '}
            <strong>
              {payrollRulesCustomized(draft)
                ? p6.customizedRules
                : p6.founderDefaults}
            </strong>
          </span>
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {numField(p6.t1Base, draft.payroll.t1.baseAmount, (n) =>
            setT1('baseAmount', n),
          )}
          {numField(p6.t1Target, draft.payroll.t1.targetOrders, (n) =>
            setT1('targetOrders', n),
          )}
          {numField(
            p6.t1Bonus,
            draft.payroll.t1.extraOrderRate,
            (n) => setT1('extraOrderRate', n),
            't1-bonus-rate',
          )}
          {numField(p6.t1Under, draft.payroll.t1.underTargetRate, (n) =>
            setT1('underTargetRate', n),
          )}
          {numField(p6.minFloor, draft.payroll.t1.minimumNetFloor, (n) =>
            setT1('minimumNetFloor', n),
          )}
          {numField(p6.t2Package, draft.payroll.t2.packageAmount, (n) =>
            setT2('packageAmount', n),
          )}
          {numField(p6.t2Threshold, draft.payroll.t2.thresholdOrders, (n) =>
            setT2('thresholdOrders', n),
          )}
          {numField(p6.t2Rent, draft.payroll.t2.carRentDeduction, (n) =>
            setT2('carRentDeduction', n),
          )}
          {numField(p6.minFloor, draft.payroll.t2.minimumNetFloor, (n) =>
            setT2('minimumNetFloor', n),
          )}
        </div>
        <p className="mt-3 text-sm text-[#6B7C74]">{p6.freelancerNote}</p>
        <button
          type="button"
          disabled={!editable}
          onClick={() =>
            setDraft((d) => ({
              ...d,
              payroll: JSON.parse(
                JSON.stringify(DEFAULT_SETTINGS.payroll),
              ) as PortalSettings['payroll'],
            }))
          }
          className={`${btnOutline} mt-3`}
        >
          <RotateCcw className="size-4" aria-hidden />
          {p6.restoreFounder}
        </button>
      </section>

      <section className={card}>
        <h3 className="mb-2 text-base font-bold text-[#0B4A36]">
          {p6.platformSettings}
        </h3>
        <p className="mb-3 text-sm text-[#6B7C74]">{p6.platformSettingsNote}</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {props.platformSettings.map((s) => (
            <span
              key={s.code}
              className="rounded-full bg-[#F1F5F2] px-3 py-1.5 text-sm font-bold text-[#0C1F18]"
            >
              {t.platforms[s.code]}:{' '}
              {s.ratePerDriverSar === null ? (
                <span className="text-red-700">REQUIRED</span>
              ) : (
                `${fmt(s.ratePerDriverSar, lang)} ${p6.sar}`
              )}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => props.onNavigate(8)}
          className={btnOutline}
        >
          {p6.openPlatforms}
        </button>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className={card}>
          <h3 className="mb-4 text-base font-bold text-[#0B4A36]">
            {p6.alertThresholds}
          </h3>
          <label className="block text-sm font-semibold">
            {p6.expiryThreshold}
            <input
              type="number"
              min={1}
              max={365}
              data-testid="expiry-threshold"
              value={draft.alerts.expiryThresholdDays}
              disabled={!editable}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  alerts: { expiryThresholdDays: Number(e.target.value) },
                }))
              }
              className={`${inputCls} mt-1`}
              dir="ltr"
            />
          </label>
        </div>
        <div className={card}>
          <h3 className="mb-4 text-base font-bold text-[#0B4A36]">
            {p6.preferences}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              {p6.defaultLang}
              <select
                value={draft.preferences.defaultLang}
                disabled={!editable}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    preferences: {
                      ...d.preferences,
                      defaultLang: e.target.value as 'ar' | 'en',
                    },
                  }))
                }
                className={`${inputCls} mt-1`}
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </label>
            <label className="block text-sm font-semibold">
              {p6.theme}
              <select
                data-testid="theme-preference"
                value={draft.preferences.theme}
                disabled={!editable}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    preferences: {
                      ...d.preferences,
                      theme: e.target
                        .value as PortalSettings['preferences']['theme'],
                    },
                  }))
                }
                className={`${inputCls} mt-1`}
              >
                <option value="light">{p6.themeLight}</option>
                <option value="dark">{p6.themeDark}</option>
                <option value="system">{p6.themeSystem}</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="save-settings"
          onClick={save}
          disabled={!editable}
          className={btnGold}
        >
          <Save className="size-4" aria-hidden />
          {p6.saveSettings}
        </button>
      </div>

      <section className={`${card} overflow-x-auto p-0`}>
        <div className="p-4 pb-0 sm:p-5 sm:pb-0">
          <h3 className="text-base font-bold text-[#0B4A36]">
            {p6.rolesMatrix}
          </h3>
          <p className="mb-3 mt-1 text-sm text-[#6B7C74]">
            {p6.rolesMatrixNote}
          </p>
          <div className="mb-3 flex flex-wrap gap-2">
            {ROLES.map((r) => (
              <span
                key={r}
                className={`rounded-full px-3 py-1.5 text-sm font-bold ${
                  r === role
                    ? 'bg-[#E8B04B] text-[#00261A]'
                    : 'bg-[#EEF5F1] text-[#0B4A36]'
                }`}
              >
                {P2[lang].roles[r]}
              </span>
            ))}
          </div>
        </div>
        <table
          className="w-full min-w-[640px] text-sm"
          data-testid="permission-matrix"
        >
          <thead>
            <tr className="border-b border-[#E1E8E4] bg-[#F1F5F2] text-xs text-[#6B7C74]">
              <th className="px-4 py-3 text-start font-semibold">
                {p6.permission}
              </th>
              {ROLES.map((r) => (
                <th key={r} className="px-4 py-3 text-center font-semibold">
                  {P2[lang].roles[r]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(PERMISSION_MATRIX) as Permission[]).map((perm) => (
              <tr
                key={perm}
                className="border-b border-[#E1E8E4] last:border-0"
              >
                <td className="px-4 py-2.5 font-semibold text-[#0C1F18]">
                  {PERMISSION_LABELS[perm][lang]}
                  {perm === 'approve_payroll' && (
                    <span className="block text-xs font-normal text-[#6B7C74]">
                      {lang === 'ar'
                        ? 'منفذ: المدير العام ومسؤول النظام'
                        : 'Enforced: GM + Admin'}
                    </span>
                  )}
                </td>
                {ROLES.map((r) => {
                  const access = PERMISSION_MATRIX[perm][r];
                  return (
                    <td key={r} className="px-4 py-2.5 text-center">
                      <span
                        className={
                          access === 'yes'
                            ? 'font-bold text-[#0B4A36]'
                            : access === 'limited'
                              ? 'font-bold text-[#5c430f]'
                              : 'text-[#6B7C74]'
                        }
                      >
                        {access === 'yes'
                          ? '✓'
                          : access === 'limited'
                            ? lang === 'ar'
                              ? 'محدود'
                              : 'limited'
                            : '—'}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={card} data-testid="import-export-section">
        <h3 className="mb-2 text-base font-bold text-[#0B4A36]">{ie.title}</h3>
        <p className="mb-4 text-sm text-[#6B7C74]">{ie.note}</p>
        {!canIe ? (
          <p className="flex items-start gap-2 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2.5 text-sm font-semibold text-[#5c430f]">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{ie.locked}</span>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="export-state-btn"
                onClick={props.onExportState}
                className={btnGold}
              >
                <Download className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{ie.exportState}</span>
              </button>
              {fileButton(
                ie.importState,
                'import-state-input',
                '.json,application/json',
                (text, fileName) => {
                  const parsed = parsePortalImport(text);
                  return {
                    kind: 'state',
                    fileName,
                    ok: parsed.ok,
                    errors: parsed.errors,
                    state: parsed.envelope?.state ?? null,
                  };
                },
              )}
              <button
                type="button"
                data-testid="drivers-template-btn"
                onClick={() => downloadTemplate('drivers')}
                className={btnOutline}
              >
                <Download className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">
                  {ie.driversTemplate}
                </span>
              </button>
              <button
                type="button"
                data-testid="vehicles-template-btn"
                onClick={() => downloadTemplate('vehicles')}
                className={btnOutline}
              >
                <Download className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">
                  {ie.vehiclesTemplate}
                </span>
              </button>
              {fileButton(
                ie.importDrivers,
                'drivers-csv-input',
                '.csv,text/csv',
                (text, fileName) => ({
                  kind: 'drivers',
                  fileName,
                  result: importDriversCsv(text, props.existingDrivers),
                }),
              )}
              {fileButton(
                ie.importVehicles,
                'vehicles-csv-input',
                '.csv,text/csv',
                (text, fileName) => ({
                  kind: 'vehicles',
                  fileName,
                  result: importVehiclesCsv(
                    text,
                    props.existingVehicles,
                    props.existingDrivers,
                  ),
                }),
              )}
            </div>

            {importApplied && (
              <p
                role="status"
                className="mt-4 rounded-xl border border-[#0B4A36] bg-[#EEF5F1] px-3 py-2.5 text-sm font-semibold text-[#0B4A36]"
              >
                {ie.applied}
              </p>
            )}
            {importReadError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700"
              >
                {ie.readError}
              </p>
            )}

            {preview && (
              <div
                data-testid="import-preview"
                className="mt-4 min-w-0 rounded-2xl border border-[#E1E8E4] bg-[#F8FAF8] p-4"
              >
                <h4 className="text-sm font-bold text-[#0B4A36]">
                  {ie.preview} — {ie.file}:{' '}
                  <span className="break-all" dir="ltr">
                    {preview.fileName}
                  </span>
                </h4>

                {preview.kind === 'state' ? (
                  <>
                    {preview.ok && previewCounts ? (
                      <>
                        <p className="mt-2 text-sm text-[#0C1F18]">
                          {ie.counts}:{' '}
                          {`${fmt(previewCounts.drivers, lang)} ${ie.drivers} · ${fmt(previewCounts.vehicles, lang)} ${ie.vehicles} · ${fmt(previewCounts.runs, lang)} ${ie.runs} · ${fmt(previewCounts.expenses, lang)} ${ie.expenses} · ${fmt(previewCounts.customDocuments, lang)} ${ie.documents}`}
                        </p>
                        <p className="mt-2 flex items-start gap-2 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2.5 text-sm font-semibold text-[#5c430f]">
                          <AlertTriangle
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden
                          />
                          <span>{ie.replaceWarning}</span>
                        </p>
                      </>
                    ) : (
                      <ul className="mt-2 list-disc space-y-1 ps-5 text-sm font-semibold text-red-700">
                        {preview.errors.map((e, i) => (
                          <li key={i} className="break-words">
                            {issueText(e)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-[#0C1F18]">
                      {fmt(preview.result.records.length, lang)} {ie.validRows}{' '}
                      ·{' '}
                      {fmt(
                        preview.result.preview.filter((r) => !r.ok).length,
                        lang,
                      )}{' '}
                      {ie.errorRows}
                    </p>
                    <p className="mt-1 text-sm text-[#6B7C74]">{ie.csvNote}</p>
                    {preview.result.errors
                      .filter((e) => e.row === 1 || e.row === undefined)
                      .map((e, i) => (
                        <p
                          key={`err-${i}`}
                          role="alert"
                          className="mt-2 break-words rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700"
                        >
                          {issueText(e)}
                        </p>
                      ))}
                    {preview.result.warnings.map((w, i) => (
                      <p
                        key={`warn-${i}`}
                        className="mt-2 break-words rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2.5 text-sm font-semibold text-[#5c430f]"
                      >
                        {issueText(w)}
                      </p>
                    ))}
                    {preview.result.preview.length > 0 && (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[480px] text-sm">
                          <thead>
                            <tr className="border-b border-[#E1E8E4] text-xs text-[#6B7C74]">
                              <th className="px-2 py-2 text-start font-semibold">
                                {ie.row}
                              </th>
                              <th className="px-2 py-2 text-start font-semibold">
                                {ie.record}
                              </th>
                              <th className="px-2 py-2 text-start font-semibold">
                                {ie.status}
                              </th>
                              <th className="px-2 py-2 text-start font-semibold">
                                {ie.errors}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {preview.result.preview.slice(0, 50).map((r) => (
                              <tr
                                key={r.row}
                                className="border-b border-[#E1E8E4] last:border-0"
                              >
                                <td className="px-2 py-2">
                                  {fmt(r.row, lang)}
                                </td>
                                <td className="max-w-[220px] break-words px-2 py-2 font-semibold text-[#0C1F18]">
                                  {r.label}
                                </td>
                                <td
                                  className={`px-2 py-2 font-bold ${
                                    r.ok ? 'text-[#0B4A36]' : 'text-red-700'
                                  }`}
                                >
                                  {r.ok ? `✓ ${ie.ok}` : `✗ ${ie.invalid}`}
                                </td>
                                <td className="break-words px-2 py-2 text-red-700">
                                  {r.errors
                                    .map((e) => issueText(e))
                                    .join(' · ')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {preview.result.preview.length > 50 && (
                          <p className="mt-2 text-xs text-[#6B7C74]">
                            +{fmt(preview.result.preview.length - 50, lang)}{' '}
                            {ie.moreRows}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="import-apply-btn"
                    disabled={
                      preview.kind === 'state'
                        ? !preview.ok
                        : preview.result.records.length === 0
                    }
                    onClick={applyPreview}
                    className={btnGold}
                  >
                    <Upload className="size-4 shrink-0" aria-hidden />
                    {ie.apply}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className={btnOutline}
                  >
                    {ie.cancel}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className={card}>
        <h3 className="mb-2 text-base font-bold text-[#0B4A36]">
          {p6.demoData}
        </h3>
        <p className="mb-3 text-sm text-[#6B7C74]">{p6.resetDemoNote}</p>
        <button
          type="button"
          data-testid="reset-demo-settings"
          onClick={props.onResetDemo}
          className={btnOutline}
        >
          <RotateCcw className="size-4" aria-hidden />
          {p6.resetDemo}
        </button>
      </section>
    </div>
  );
}

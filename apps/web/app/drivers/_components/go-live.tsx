'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 11: go-live setup wizard +
 * readiness dashboard (inside Settings).
 *
 * Admin/GM editable; Accountant/Supervisor read-only (existing Settings
 * RBAC). Company profile fields write through the shared PortalSettings
 * (Phase 6) so payslips/documents/contact channel stay in sync; wizard
 * state persists in its own demo localStorage key via the portal.
 * Supabase keys are presence checkboxes ONLY — secret values are never
 * typed, stored, or displayed here (see lib/drivers/go-live.ts).
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  Rocket,
  Save,
} from 'lucide-react';

import type { PlatformSettings } from '~/lib/drivers/finance';
import {
  buildReadiness,
  canEditGoLive,
  readinessCsv,
  validateGoLiveInput,
  type DataReadinessInput,
  type GoLiveFieldError,
  type GoLiveState,
  type ItemStatus,
  type ReadinessItem,
  type Severity,
} from '~/lib/drivers/go-live';
import type { CompanySettings, PortalSettings } from '~/lib/drivers/overview';
import type { Role } from '~/lib/drivers/permissions';

import { fmt, type Lang } from './labels';

const inputCls =
  'w-full min-w-0 rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50 disabled:opacity-50';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40';
const card =
  'min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';

const G = {
  ar: {
    title: 'معالج الإطلاق ولوحة الجاهزية (تجريبي)',
    note: 'كل ما يحتاجه الإنتاج الحقيقي في مكان واحد. القيم تُحفظ محلياً كتجريبي فقط، والمفاتيح السرية لا تُكتب ولا تُخزّن هنا أبداً — حضورها فقط. تحديث النسبة فوري أثناء الكتابة؛ احفظ للتثبيت.',
    readOnly: 'المعالج للاطّلاع فقط لدورك الحالي؛ التعديل للمدير العام والإدارة.',
    ready: 'جاهزية الإطلاق',
    blockers: 'العوائق (مرتبة بالأولوية)',
    noBlockers: 'لا عوائق — كل البنود المطلوبة مكتملة.',
    unlocks: 'ما الذي يفتح عند 100٪؟',
    exportCsv: 'تصدير تقرير الجاهزية (CSV مقنّع)',
    printReport: 'طباعة تقرير الجاهزية',
    save: 'حفظ المعالج',
    saved: 'حُفظ المعالج (تجريبي) وسُجّل في سجل التدقيق.',
    weightsNote:
      'الأوزان: الشركة 20 · النطاق/البيئة 25 · المنصات 12 · القانوني 10 · العربية 5 · البيانات 16 · النشر 12 = 100. البنود الاختيارية لا تؤثر في النسبة.',
    formatHint:
      'فحوص الصيغة إرشادية فقط (CR ‏10 أرقام، VAT ‏15 رقماً يبدأ وينتهي بـ3) وليست تحققاً رسمياً.',
    secretWarning:
      'لا تلصق أي مفتاح سري هنا أبداً. ضع المفاتيح في إعدادات بيئة المضيف، ثم علّم «مُعدّ» هنا فقط.',
    openModule: 'فتح الوحدة',
    done: 'مكتمل',
    missing: 'ناقص',
    optional: 'اختياري',
    severity: {
      critical: 'حرج',
      high: 'عالٍ',
      medium: 'متوسط',
      low: 'منخفض',
    } as Record<Severity, string>,
    errors: {
      email_invalid: 'صيغة البريد غير صحيحة.',
      phone_invalid: 'صيغة الهاتف غير صحيحة (+9665… أو 05…).',
      site_url_invalid: 'رابط الموقع يجب أن يكون HTTPS على نطاق حقيقي.',
      supabase_url_invalid: 'رابط Supabase يجب أن ينتهي بـ supabase.co.',
      cr_format: 'رقم CR يجب أن يكون 10 أرقام (إرشادي).',
      vat_format: 'رقم VAT يجب أن يكون 15 رقماً يبدأ وينتهي بـ3 (إرشادي).',
      forbidden: 'دورك لا يملك صلاحية التعديل.',
    } as Record<GoLiveFieldError, string>,
    fields: {
      nameAr: 'اسم الشركة (عربي)',
      nameEn: 'اسم الشركة (إنجليزي)',
      cr: 'رقم السجل التجاري CR',
      vat: 'الرقم الضريبي VAT',
      addressAr: 'العنوان (عربي)',
      addressEn: 'العنوان (إنجليزي)',
      phone: 'هاتف التواصل',
      email: 'بريد التواصل',
      siteUrl: 'رابط الموقع الإنتاجي',
      supabaseUrl: 'رابط مشروع Supabase',
      anonPresent: 'مفتاح anon مُعدّ على المضيف',
      servicePresent: 'مفتاح service-role مُعدّ على المضيف (سري — حضور فقط)',
      captcha: 'Captcha مُعدّ (اختياري)',
      preview: 'بيئة معاينة موجودة (اختياري)',
      privacy: 'سياسة الخصوصية',
      terms: 'الشروط والأحكام',
      arabic: 'مراجعة العربية',
      realDrivers: 'أؤكد إدخال سائقين حقيقيين بدل التجريبيين',
      realVehicles: 'أؤكد إدخال مركبات حقيقية بدل التجريبية',
      branchPushed: 'حالة دفع الفرع إلى GitHub',
      merge: 'قرار الدمج إلى main',
      hosting: 'هدف الاستضافة (مثال: Vercel / VPS)',
    },
    statusOptions: {
      missing: 'ناقص / REQUIRED',
      draft: 'مسودة',
      final: 'نص نهائي معتمد',
      in_progress: 'قيد المراجعة',
      signed_off: 'معتمدة',
      pushed: 'مدفوع',
      pending: 'بانتظار القرار',
      merge_to_main: 'الدمج إلى main',
      keep_branch: 'الإبقاء على الفرع',
    } as Record<string, string>,
    dataNote: (d: DataReadinessInput) =>
      `الحالي: ${d.driverCount} سائقاً و${d.vehicleCount} مركبة (بذرة تجريبية: ${d.demoDriverCount}/${d.demoVehicleCount}) · المستندات المكتملة ${d.documentsComplete}/${d.documentsTotal}.`,
    platformNote:
      'الأسعار التعاقدية تُدخل في وحدة المنصات؛ هنا تظهر الحالة فقط دون مبالغ.',
    legalNote:
      'النصوص الحالية مسودات/عناصر نائبة حتى يعتمد المؤسس النص النهائي.',
    contactNote:
      'بريد التواصل المحفوظ يظهر كقناة مُعدّة في صفحة الاتصال العامة، لكن الإرسال الفعلي يبقى متوقفاً حتى ربط الخادم.',
  },
  en: {
    title: 'Go-live setup wizard & readiness (demo)',
    note: 'Everything production needs, in one place. Values save locally as demo only; secret keys are never typed or stored here — presence only. The % updates as you type; save to persist.',
    readOnly: 'Read-only for your role; editing is Admin/GM only.',
    ready: 'Go-live readiness',
    blockers: 'Blockers (severity-ordered)',
    noBlockers: 'No blockers — every required item is complete.',
    unlocks: 'What unlocks at 100%?',
    exportCsv: 'Export readiness report (masked CSV)',
    printReport: 'Print readiness report',
    save: 'Save wizard',
    saved: 'Wizard saved (demo) and recorded in the audit log.',
    weightsNote:
      'Weights: Company 20 · Domain/env 25 · Platforms 12 · Legal 10 · Arabic 5 · Data 16 · Deploy 12 = 100. Optional items do not affect the %.',
    formatHint:
      'Format checks are hints only (CR 10 digits, VAT 15 digits starting/ending with 3) — not official verification.',
    secretWarning:
      'Never paste a secret key here. Put keys in the host environment settings, then tick “set” here only.',
    openModule: 'Open module',
    done: 'Done',
    missing: 'Missing',
    optional: 'Optional',
    severity: {
      critical: 'Critical',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
    } as Record<Severity, string>,
    errors: {
      email_invalid: 'Email format is invalid.',
      phone_invalid: 'Phone format is invalid (+9665… or 05…).',
      site_url_invalid: 'Site URL must be HTTPS on a real domain.',
      supabase_url_invalid: 'Supabase URL must end with supabase.co.',
      cr_format: 'CR should be 10 digits (hint only).',
      vat_format: 'VAT should be 15 digits starting/ending with 3 (hint).',
      forbidden: 'Your role cannot edit the wizard.',
    } as Record<GoLiveFieldError, string>,
    fields: {
      nameAr: 'Company name (Arabic)',
      nameEn: 'Company name (English)',
      cr: 'CR number',
      vat: 'VAT number',
      addressAr: 'Address (Arabic)',
      addressEn: 'Address (English)',
      phone: 'Contact phone',
      email: 'Contact email',
      siteUrl: 'Production site URL',
      supabaseUrl: 'Supabase project URL',
      anonPresent: 'Anon key set on host',
      servicePresent: 'Service-role key set on host (secret — presence only)',
      captcha: 'Captcha configured (optional)',
      preview: 'Preview environment exists (optional)',
      privacy: 'Privacy policy',
      terms: 'Terms of service',
      arabic: 'Arabic review',
      realDrivers: 'I confirm real drivers replaced the demo seed',
      realVehicles: 'I confirm real vehicles replaced the demo seed',
      branchPushed: 'Branch pushed to GitHub',
      merge: 'Merge-to-main decision',
      hosting: 'Hosting target (e.g. Vercel / VPS)',
    },
    statusOptions: {
      missing: 'Missing / REQUIRED',
      draft: 'Draft',
      final: 'Final approved text',
      in_progress: 'In review',
      signed_off: 'Signed off',
      pushed: 'Pushed',
      pending: 'Decision pending',
      merge_to_main: 'Merge to main',
      keep_branch: 'Keep branch',
    } as Record<string, string>,
    dataNote: (d: DataReadinessInput) =>
      `Current: ${d.driverCount} drivers, ${d.vehicleCount} vehicles (demo seed ${d.demoDriverCount}/${d.demoVehicleCount}) · documents complete ${d.documentsComplete}/${d.documentsTotal}.`,
    platformNote:
      'Contractual rates are entered in the Platforms module; only status shows here, never amounts.',
    legalNote:
      'Current texts are drafts/placeholders until the founder approves final text.',
    contactNote:
      'A saved contact email shows as the configured channel on the public contact page, but real delivery stays off until the backend is connected.',
  },
} as const;

export interface GoLiveWizardProps {
  lang: Lang;
  role: Role;
  settings: PortalSettings;
  platformSettings: PlatformSettings[];
  goLive: GoLiveState;
  data: DataReadinessInput;
  /** Existing Settings save (company profile); error key or null. */
  onSaveSettings: (next: PortalSettings) => string | null;
  /** Portal-owned wizard save (RBAC + audit); error keys or null. */
  onSaveGoLive: (next: GoLiveState, company: CompanySettings) => string | null;
  onNavigate: (moduleIndex: number) => void;
  onAudit: (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function GoLiveWizard(props: GoLiveWizardProps) {
  const { lang, role } = props;
  const g = G[lang];
  const editable = canEditGoLive(role);
  const [company, setCompany] = useState<CompanySettings>(
    props.settings.company,
  );
  const [draft, setDraft] = useState<GoLiveState>(props.goLive);
  const [errors, setErrors] = useState<GoLiveFieldError[]>([]);
  const [saved, setSaved] = useState(false);

  // Re-sync drafts when persisted state changes underneath (reset/import).
  const [synced, setSynced] = useState(
    `${props.settings.version}:${props.goLive.version}`,
  );
  const syncKey = `${props.settings.version}:${props.goLive.version}`;
  if (syncKey !== synced) {
    setSynced(syncKey);
    setCompany(props.settings.company);
    setDraft(props.goLive);
  }

  const report = useMemo(
    () =>
      buildReadiness({
        company,
        goLive: draft,
        platformSettings: props.platformSettings,
        data: props.data,
      }),
    [company, draft, props.platformSettings, props.data],
  );

  const setC = (key: keyof CompanySettings, value: string) => {
    setSaved(false);
    setCompany((c) => ({ ...c, [key]: value }));
  };
  const setD = <K extends keyof GoLiveState>(key: K, value: GoLiveState[K]) => {
    setSaved(false);
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const save = () => {
    if (!editable) return;
    const fieldErrors = validateGoLiveInput({ company, goLive: draft });
    if (fieldErrors.length > 0) {
      setErrors(fieldErrors);
      setSaved(false);
      return;
    }
    const settingsError = props.onSaveSettings({
      ...props.settings,
      company,
    });
    if (settingsError) {
      setErrors(['email_invalid']);
      return;
    }
    const goLiveError = props.onSaveGoLive(draft, company);
    if (goLiveError) {
      setErrors(goLiveError.split(',') as GoLiveFieldError[]);
      return;
    }
    setErrors([]);
    setSaved(true);
  };

  const exportCsv = () => {
    const blob = new Blob([`\uFEFF${readinessCsv(report, lang)}`], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vivantia-nova-readiness.csv';
    a.click();
    URL.revokeObjectURL(url);
    props.onAudit(
      'readiness_report_exported',
      'settings',
      'go-live',
      `تصدير تقرير جاهزية الإطلاق التجريبي (${report.percent}٪، CSV مقنّع)`,
      `Exported demo go-live readiness report (${report.percent}%, masked CSV)`,
    );
  };

  const printReport = () => {
    const rows = report.groups
      .flatMap((gr) =>
        gr.items.map(
          (i) =>
            `<tr><td>${escapeHtml(lang === 'ar' ? gr.labelAr : gr.labelEn)}</td><td>${escapeHtml(lang === 'ar' ? i.labelAr : i.labelEn)}</td><td>${i.status}</td><td>${i.earned}/${i.weight}</td><td>${escapeHtml(i.valueMasked)}</td></tr>`,
        ),
      )
      .join('');
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(
      `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><title>Vivantia Nova — ${escapeHtml(g.ready)} ${report.percent}%</title><style>body{font-family:sans-serif;padding:24px;color:#0C1F18}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 8px;text-align:start;font-size:13px}h1{color:#0B4A36}</style></head><body><h1>Vivantia Nova — ${escapeHtml(g.ready)}: ${report.percent}%</h1><p>${escapeHtml(g.weightsNote)}</p><table><thead><tr><th>Group</th><th>Item</th><th>Status</th><th>Weight</th><th>Value (masked)</th></tr></thead><tbody>${rows}</tbody></table></body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
    props.onAudit(
      'readiness_report_printed',
      'settings',
      'go-live',
      `طباعة تقرير جاهزية الإطلاق التجريبي (${report.percent}٪)`,
      `Printed demo go-live readiness report (${report.percent}%)`,
    );
  };

  const statusChip = (status: ItemStatus) => (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
        status === 'done'
          ? 'bg-[#EEF5F1] text-[#0B4A36]'
          : status === 'optional'
            ? 'bg-[#F1F5F2] text-[#6B7C74]'
            : 'bg-red-700 text-white'
      }`}
    >
      {status === 'done'
        ? g.done
        : status === 'optional'
          ? g.optional
          : g.missing}
    </span>
  );

  const itemRow = (i: ReadinessItem) => (
    <li
      key={i.id}
      className="flex min-w-0 flex-wrap items-center gap-2 border-b border-[#E1E8E4] py-2 last:border-0"
    >
      {statusChip(i.status)}
      <span className="min-w-0 flex-1 break-words text-sm font-semibold text-[#0C1F18]">
        {lang === 'ar' ? i.labelAr : i.labelEn}
      </span>
      <span className="text-xs font-bold text-[#6B7C74]" dir="ltr">
        {i.earned}/{i.weight}
      </span>
      {i.moduleIndex !== null && i.status === 'missing' && (
        <button
          type="button"
          onClick={() => props.onNavigate(i.moduleIndex!)}
          className="rounded-lg border border-[#0B4A36] px-2 py-1 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
        >
          {g.openModule}
        </button>
      )}
    </li>
  );

  const textField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    testId: string,
    dir?: 'ltr',
  ) => (
    <label className="block min-w-0 text-sm font-semibold">
      {label}
      <input
        value={value}
        disabled={!editable}
        data-testid={testId}
        dir={dir}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} mt-1`}
      />
    </label>
  );

  const checkField = (
    label: string,
    checked: boolean,
    onChange: (v: boolean) => void,
    testId: string,
  ) => (
    <label className="flex min-w-0 items-start gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        checked={checked}
        disabled={!editable}
        data-testid={testId}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 shrink-0 accent-[#0B4A36]"
      />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  );

  const selectField = (
    label: string,
    value: string,
    options: string[],
    onChange: (v: string) => void,
    testId: string,
  ) => (
    <label className="block min-w-0 text-sm font-semibold">
      {label}
      <select
        value={value}
        disabled={!editable}
        data-testid={testId}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} mt-1`}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {g.statusOptions[o] ?? o}
          </option>
        ))}
      </select>
    </label>
  );

  const groupCard = (
    groupId: string,
    children: React.ReactNode,
    note?: string,
  ) => {
    const gr = report.groups.find((x) => x.id === groupId)!;
    return (
      <section className={card} data-testid={`go-live-group-${groupId}`}>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <h4 className="min-w-0 flex-1 break-words text-base font-bold text-[#0B4A36]">
            {lang === 'ar' ? gr.labelAr : gr.labelEn}
          </h4>
          <span className="text-sm font-bold text-[#6B7C74]" dir="ltr">
            {gr.earned}/{gr.weight} · {fmt(gr.percent, lang)}%
          </span>
        </div>
        <div
          className="mb-3 h-2 overflow-hidden rounded-full bg-[#EEF5F1]"
          role="progressbar"
          aria-valuenow={gr.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-[#E8B04B]"
            style={{ width: `${gr.percent}%` }}
          />
        </div>
        {note && <p className="mb-3 text-sm text-[#6B7C74]">{note}</p>}
        {children}
        <ul className="mt-3">{gr.items.map(itemRow)}</ul>
      </section>
    );
  };

  return (
    <div data-testid="go-live-wizard" className="space-y-5">
      <section className="min-w-0 rounded-2xl border border-[#0B4A36] bg-[#00261A] p-4 text-white shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <Rocket className="size-5 shrink-0 text-[#E8B04B]" aria-hidden />
              <span className="min-w-0 break-words">{g.title}</span>
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/80">
              {g.note}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-white/60">
              {g.weightsNote} {g.formatHint}
            </p>
          </div>
          <div className="text-center">
            <p
              data-testid="readiness-percent"
              className="text-5xl font-black text-[#E8B04B]"
              dir="ltr"
            >
              {report.percent}%
            </p>
            <p className="mt-1 text-xs font-bold text-white/70">{g.ready}</p>
            <p className="text-xs text-white/50" dir="ltr">
              {report.earned}/{report.totalWeight}
            </p>
          </div>
        </div>
        <div
          className="mt-4 h-3 overflow-hidden rounded-full bg-white/15"
          role="progressbar"
          aria-valuenow={report.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={g.ready}
        >
          <div
            className="h-full rounded-full bg-[#E8B04B] transition-all"
            style={{ width: `${report.percent}%` }}
          />
        </div>
        {!editable && (
          <p className="mt-3 flex items-start gap-2 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2.5 text-sm font-semibold text-[#5c430f]">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{g.readOnly}</span>
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="go-live-export-csv"
            onClick={exportCsv}
            className={btnGold}
          >
            <Download className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">{g.exportCsv}</span>
          </button>
          <button
            type="button"
            data-testid="go-live-print"
            onClick={printReport}
            className={btnOutline}
          >
            <Printer className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">{g.printReport}</span>
          </button>
        </div>
      </section>

      <section className={card} data-testid="readiness-blockers">
        <h4 className="mb-2 text-base font-bold text-[#0B4A36]">
          {g.blockers}
        </h4>
        {report.blockers.length === 0 ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-[#0B4A36]">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            {g.noBlockers}
          </p>
        ) : (
          <ol className="space-y-1.5">
            {report.blockers.map((b) => (
              <li
                key={b.id}
                className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    b.severity === 'critical'
                      ? 'bg-red-700 text-white'
                      : b.severity === 'high'
                        ? 'bg-[#FEF8E6] text-[#5c430f]'
                        : 'bg-[#F1F5F2] text-[#6B7C74]'
                  }`}
                >
                  {g.severity[b.severity]}
                </span>
                <span className="min-w-0 flex-1 break-words font-semibold text-[#0C1F18]">
                  {lang === 'ar' ? b.labelAr : b.labelEn}
                </span>
                <span className="text-xs font-bold text-[#6B7C74]" dir="ltr">
                  {b.weight}
                </span>
                {b.moduleIndex !== null && (
                  <button
                    type="button"
                    onClick={() => props.onNavigate(b.moduleIndex!)}
                    className="rounded-lg border border-[#0B4A36] px-2 py-1 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
                  >
                    {g.openModule}
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
        <h4 className="mb-2 mt-5 text-base font-bold text-[#0B4A36]">
          {g.unlocks}
        </h4>
        <ul className="list-disc space-y-1 ps-5 text-sm text-[#0C1F18]">
          {(lang === 'ar' ? report.unlocksAr : report.unlocksEn).map((u) => (
            <li key={u} className="break-words">
              {u}
            </li>
          ))}
        </ul>
      </section>

      {groupCard(
        'company',
        <div className="grid gap-3 sm:grid-cols-2">
          {textField(
            g.fields.nameAr,
            company.nameAr,
            (v) => setC('nameAr', v),
            'gl-company-name-ar',
          )}
          {textField(
            g.fields.nameEn,
            company.nameEn,
            (v) => setC('nameEn', v),
            'gl-company-name-en',
          )}
          {textField(
            g.fields.cr,
            company.crNumber,
            (v) => setC('crNumber', v),
            'gl-company-cr',
            'ltr',
          )}
          {textField(
            g.fields.vat,
            company.vatNumber,
            (v) => setC('vatNumber', v),
            'gl-company-vat',
            'ltr',
          )}
          {textField(
            g.fields.addressAr,
            company.addressAr,
            (v) => setC('addressAr', v),
            'gl-company-address-ar',
          )}
          {textField(
            g.fields.addressEn,
            company.addressEn,
            (v) => setC('addressEn', v),
            'gl-company-address-en',
          )}
          {textField(
            g.fields.phone,
            company.phone,
            (v) => setC('phone', v),
            'gl-company-phone',
            'ltr',
          )}
          {textField(
            g.fields.email,
            company.email,
            (v) => setC('email', v),
            'gl-company-email',
            'ltr',
          )}
        </div>,
        g.contactNote,
      )}

      {groupCard(
        'domain_env',
        <>
          <p className="mb-3 flex items-start gap-2 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2.5 text-sm font-semibold text-[#5c430f]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{g.secretWarning}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {textField(
              g.fields.siteUrl,
              draft.siteUrl,
              (v) => setD('siteUrl', v),
              'gl-site-url',
              'ltr',
            )}
            {textField(
              g.fields.supabaseUrl,
              draft.supabaseUrl,
              (v) => setD('supabaseUrl', v),
              'gl-supabase-url',
              'ltr',
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {checkField(
              g.fields.anonPresent,
              draft.supabaseAnonKeyPresent,
              (v) => setD('supabaseAnonKeyPresent', v),
              'gl-anon-present',
            )}
            {checkField(
              g.fields.servicePresent,
              draft.supabaseServiceRoleKeyPresent,
              (v) => setD('supabaseServiceRoleKeyPresent', v),
              'gl-service-present',
            )}
            {checkField(
              g.fields.captcha,
              draft.captchaPresent,
              (v) => setD('captchaPresent', v),
              'gl-captcha-present',
            )}
            {checkField(
              g.fields.preview,
              draft.previewEnvPresent,
              (v) => setD('previewEnvPresent', v),
              'gl-preview-present',
            )}
          </div>
        </>,
      )}

      {groupCard(
        'platforms',
        <button
          type="button"
          onClick={() => props.onNavigate(8)}
          className={btnOutline}
        >
          {g.openModule}
        </button>,
        g.platformNote,
      )}

      {groupCard(
        'legal',
        <div className="grid gap-3 sm:grid-cols-2">
          {selectField(
            g.fields.privacy,
            draft.legalPrivacyStatus,
            ['missing', 'draft', 'final'],
            (v) =>
              setD(
                'legalPrivacyStatus',
                v as GoLiveState['legalPrivacyStatus'],
              ),
            'gl-legal-privacy',
          )}
          {selectField(
            g.fields.terms,
            draft.legalTermsStatus,
            ['missing', 'draft', 'final'],
            (v) =>
              setD('legalTermsStatus', v as GoLiveState['legalTermsStatus']),
            'gl-legal-terms',
          )}
        </div>,
        g.legalNote,
      )}

      {groupCard(
        'arabic',
        <div className="grid gap-3 sm:grid-cols-2">
          {selectField(
            g.fields.arabic,
            draft.arabicReviewStatus,
            ['missing', 'in_progress', 'signed_off'],
            (v) =>
              setD(
                'arabicReviewStatus',
                v as GoLiveState['arabicReviewStatus'],
              ),
            'gl-arabic-review',
          )}
        </div>,
      )}

      {groupCard(
        'data',
        <div className="grid gap-3 sm:grid-cols-2">
          {checkField(
            g.fields.realDrivers,
            draft.realDriversConfirmed,
            (v) => setD('realDriversConfirmed', v),
            'gl-real-drivers',
          )}
          {checkField(
            g.fields.realVehicles,
            draft.realVehiclesConfirmed,
            (v) => setD('realVehiclesConfirmed', v),
            'gl-real-vehicles',
          )}
        </div>,
        g.dataNote(props.data),
      )}

      {groupCard(
        'deploy',
        <div className="grid gap-3 sm:grid-cols-2">
          {selectField(
            g.fields.branchPushed,
            draft.branchPushedStatus,
            ['missing', 'pushed'],
            (v) =>
              setD(
                'branchPushedStatus',
                v as GoLiveState['branchPushedStatus'],
              ),
            'gl-branch-pushed',
          )}
          {selectField(
            g.fields.merge,
            draft.mergeDecision,
            ['pending', 'merge_to_main', 'keep_branch'],
            (v) => setD('mergeDecision', v as GoLiveState['mergeDecision']),
            'gl-merge-decision',
          )}
          {textField(
            g.fields.hosting,
            draft.hostingTarget,
            (v) => setD('hostingTarget', v),
            'gl-hosting-target',
          )}
        </div>,
      )}

      {errors.length > 0 && (
        <div
          role="alert"
          data-testid="go-live-errors"
          className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
        >
          {errors.map((e) => (
            <p key={e}>{g.errors[e] ?? e}</p>
          ))}
        </div>
      )}
      {saved && (
        <p
          role="status"
          data-testid="go-live-saved"
          className="rounded-2xl border border-[#0B4A36] bg-[#EEF5F1] px-4 py-3 text-sm font-semibold text-[#0B4A36]"
        >
          {g.saved}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="go-live-save"
          onClick={save}
          disabled={!editable}
          className={btnGold}
        >
          <Save className="size-4 shrink-0" aria-hidden />
          <span>{g.save}</span>
        </button>
      </div>
    </div>
  );
}

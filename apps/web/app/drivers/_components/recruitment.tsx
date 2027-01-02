'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 13: driver recruitment pipeline.
 *
 * Demo candidates only, labelled DEMO. No vacancies, salaries, or
 * benefits are stored or implied — the pipeline tracks expressions of
 * interest through screening → checks → offer → hired.
 * RBAC (lib/drivers/recruitment.ts): GM/Admin full incl. hire/convert/
 * delete; Supervisor operational with masked phone/IBAN and no
 * offer/hire/reject/convert/delete; Accountant restricted.
 */
import { useMemo, useState } from 'react';

import {
  ArrowLeft,
  Download,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';

import type { Platform } from '~/lib/drivers/demo-data';
import { todayIso } from '~/lib/drivers/operations';
import type { Role } from '~/lib/drivers/permissions';
import {
  CANDIDATE_STAGES,
  PIPELINE_PATH,
  canConvertCandidate,
  canDeleteCandidate,
  canManageRecruitment,
  canMoveToStage,
  canViewRecruitment,
  candidateForRole,
  candidatesCsv,
  findDuplicates,
  nextStage,
  parseCandidatesCsv,
  recruitmentKpis,
  requiredDriverFields,
  transitionCandidate,
  type Candidate,
  type CandidateDocuments,
  type CandidateSource,
  type CandidateStage,
  type ChecklistStatus,
} from '~/lib/drivers/recruitment';

import { fmt, L, type Lang } from './labels';

const card =
  'min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';
const btnSolid =
  'flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#083A2B] disabled:cursor-not-allowed disabled:opacity-50';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-50';
const inputCls =
  'w-full rounded-xl border border-[#E1E8E4] px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50';

const R = {
  ar: {
    title: 'التوظيف والاستقطاب',
    demoNote:
      'بيانات تجريبية: المرشحون وهميون. لا وظائف شاغرة أو رواتب أو مزايا معلنة هنا — المسار يتتبع إبداء الاهتمام فقط من الفرز حتى التعيين.',
    restricted:
      'التوظيف خارج نطاق دور المحاسب — لا بيانات مالية في سجل المرشح، والوصول مقيد (الصلاحيات).',
    supervisorNote:
      'عرض تشغيلي للمشرف: الجوال والآيبان مقنّعان، ولا يمكن العرض أو التعيين أو الرفض أو التحويل أو الحذف.',
    kanban: 'لوحة المراحل',
    list: 'قائمة',
    search: 'ابحث بالاسم أو الكود…',
    addCandidate: 'إضافة مرشح',
    exportCsv: 'تصدير CSV',
    importCsv: 'استيراد CSV',
    importHint:
      'الصق CSV بعناوين: name_en,name_ar,phone,nationality_en,licence_type,licence_expiry,experience_years,platform_experience,source — أعمدة الإقامة/الآيبان الكاملة مرفوضة (مقنّعة فقط).',
    importRun: 'تنفيذ الاستيراد',
    total: 'إجمالي المرشحين',
    active: 'في المسار',
    hired: 'تم تعيينهم',
    conversion: 'نسبة التحويل',
    avgStage: 'متوسط الأيام في المرحلة',
    avgHire: 'متوسط أيام التعيين',
    docsComplete: 'اكتمال المستندات',
    days: 'يوم',
    stages: {
      new: 'جديد',
      screening: 'الفرز',
      interview: 'المقابلة',
      documents: 'المستندات',
      checks: 'الفحوصات',
      offer: 'العرض',
      hired: 'تم التعيين',
      rejected: 'مرفوض',
      on_hold: 'معلّق',
    } as Record<CandidateStage, string>,
    sources: {
      careers_page: 'صفحة الوظائف',
      referral: 'إحالة',
      walk_in: 'حضور مباشر',
      agency: 'وكالة',
      other: 'أخرى',
    } as Record<CandidateSource, string>,
    experience: 'سنوات الخبرة',
    platformExp: 'خبرة المنصات',
    source: 'المصدر',
    applied: 'تاريخ التقديم',
    inStageSince: 'في المرحلة منذ',
    duplicate: 'تكرار محتمل',
    noCandidates: 'لا مرشحين في هذه المرحلة.',
    back: 'عودة إلى المسار',
    profile: 'ملف المرشح',
    phone: 'الجوال',
    nationality: 'الجنسية',
    licence: 'الرخصة',
    licenceExpiry: 'انتهاء الرخصة',
    iqama: 'الإقامة (مقنّعة)',
    iban: 'الآيبان (مقنّع)',
    desired: 'الفئة / المنصة المستهدفة',
    required: 'REQUIRED',
    documentsTitle: 'قائمة المستندات',
    docNames: {
      iqama: 'الإقامة',
      licence: 'رخصة القيادة',
      passport: 'جواز السفر',
      photo: 'الصورة الشخصية',
      iban: 'الآيبان',
    } as Record<keyof CandidateDocuments, string>,
    docStatus: {
      missing: 'مفقود',
      received: 'مستلم',
      verified: 'موثّق',
    } as Record<ChecklistStatus, string>,
    checksTitle: 'فحوصات (قائمة فقط — لا بيانات طبية)',
    medicalCheck: 'الفحص الطبي',
    licenceCheck: 'التحقق من الرخصة',
    checkStatus: { pending: 'قيد الانتظار', passed: 'ناجح', failed: 'غير ناجح' },
    notesTitle: 'ملاحظات المقابلة',
    addNote: 'إضافة ملاحظة',
    notePlaceholder: 'اكتب ملاحظة تشغيلية (بدون بيانات مالية)…',
    noNotes: 'لا ملاحظات بعد.',
    historyTitle: 'سجل المراحل',
    moveTo: 'نقل إلى',
    hold: 'تعليق',
    resume: 'استئناف',
    reject: 'رفض',
    reopen: 'إعادة فتح',
    backStage: 'رجوع مرحلة',
    convert: 'تحويل إلى سائق',
    converted: 'تم التحويل إلى سائق',
    convertNote:
      'ينشئ سجل سائق غير مفعّل مع حقول REQUIRED (المدينة، المشرف، العقد، المركبة) قبل التفعيل.',
    requiredFields: 'حقول مطلوبة قبل التفعيل',
    deleteCandidate: 'حذف المرشح',
    errors: {
      restricted_role: 'دورك لا يسمح بهذا الإجراء.',
      terminal_stage: 'المرشح المعيّن لا يمكن نقله.',
      invalid_transition: 'نقل غير مسموح بين هاتين المرحلتين.',
      documents_incomplete: 'يلزم استلام الإقامة والرخصة قبل مرحلة الفحوصات.',
      checks_incomplete:
        'يلزم نجاح الفحص الطبي والتحقق من الرخصة قبل العرض/التعيين.',
      not_hired: 'التحويل متاح بعد التعيين فقط.',
      already_converted: 'تم تحويل هذا المرشح مسبقاً.',
    } as Record<string, string>,
    nameEn: 'الاسم (إنجليزي)',
    nameAr: 'الاسم (عربي)',
    addRun: 'حفظ المرشح',
    duplicateWarn: 'يوجد مرشح بنفس الجوال/الإقامة — تحقق قبل الإضافة.',
    importDone: 'اكتمل الاستيراد',
    tableCandidate: 'المرشح',
    tableStage: 'المرحلة',
  },
  en: {
    title: 'Recruitment Pipeline',
    demoNote:
      'DEMO DATA: candidates are fictional. No vacancies, salaries, or benefits are stated here — the pipeline only tracks expressions of interest from screening to hired.',
    restricted:
      'Recruitment is outside the Accountant scope — candidate records hold no finance data, and access is restricted (RBAC).',
    supervisorNote:
      'Supervisor operational view: phone and IBAN are masked, and offer / hire / reject / convert / delete are not available.',
    kanban: 'Pipeline board',
    list: 'List',
    search: 'Search name or code…',
    addCandidate: 'Add candidate',
    exportCsv: 'Export CSV',
    importCsv: 'Import CSV',
    importHint:
      'Paste CSV with headers: name_en,name_ar,phone,nationality_en,licence_type,licence_expiry,experience_years,platform_experience,source — full iqama/IBAN columns are rejected (masked only).',
    importRun: 'Run import',
    total: 'Total candidates',
    active: 'In pipeline',
    hired: 'Hired',
    conversion: 'Conversion',
    avgStage: 'Avg days in stage',
    avgHire: 'Avg days to hire',
    docsComplete: 'Documents complete',
    days: 'days',
    stages: {
      new: 'New',
      screening: 'Screening',
      interview: 'Interview',
      documents: 'Documents',
      checks: 'Checks',
      offer: 'Offer',
      hired: 'Hired',
      rejected: 'Rejected',
      on_hold: 'On hold',
    } as Record<CandidateStage, string>,
    sources: {
      careers_page: 'Careers page',
      referral: 'Referral',
      walk_in: 'Walk-in',
      agency: 'Agency',
      other: 'Other',
    } as Record<CandidateSource, string>,
    experience: 'Experience (years)',
    platformExp: 'Platform experience',
    source: 'Source',
    applied: 'Applied',
    inStageSince: 'In stage since',
    duplicate: 'Possible duplicate',
    noCandidates: 'No candidates in this stage.',
    back: 'Back to pipeline',
    profile: 'Candidate profile',
    phone: 'Phone',
    nationality: 'Nationality',
    licence: 'Licence',
    licenceExpiry: 'Licence expiry',
    iqama: 'Iqama (masked)',
    iban: 'IBAN (masked)',
    desired: 'Desired category / platform',
    required: 'REQUIRED',
    documentsTitle: 'Document checklist',
    docNames: {
      iqama: 'Iqama',
      licence: 'Driving licence',
      passport: 'Passport',
      photo: 'Photo',
      iban: 'IBAN',
    } as Record<keyof CandidateDocuments, string>,
    docStatus: {
      missing: 'Missing',
      received: 'Received',
      verified: 'Verified',
    } as Record<ChecklistStatus, string>,
    checksTitle: 'Checks (checklist only — no medical data)',
    medicalCheck: 'Medical check',
    licenceCheck: 'Licence check',
    checkStatus: { pending: 'Pending', passed: 'Passed', failed: 'Failed' },
    notesTitle: 'Interview notes',
    addNote: 'Add note',
    notePlaceholder: 'Operational note (no finance data)…',
    noNotes: 'No notes yet.',
    historyTitle: 'Stage history',
    moveTo: 'Move to',
    hold: 'On hold',
    resume: 'Resume',
    reject: 'Reject',
    reopen: 'Reopen',
    backStage: 'Back a stage',
    convert: 'Convert to driver',
    converted: 'Converted to driver',
    convertNote:
      'Creates an inactive driver record with REQUIRED fields (city, supervisor, contract, vehicle) flagged before activation.',
    requiredFields: 'REQUIRED before activation',
    deleteCandidate: 'Delete candidate',
    errors: {
      restricted_role: 'Your role cannot perform this action.',
      terminal_stage: 'A hired candidate cannot be moved.',
      invalid_transition: 'That stage move is not allowed.',
      documents_incomplete:
        'Iqama and licence must be received before the checks stage.',
      checks_incomplete:
        'Medical and licence checks must pass before offer/hired.',
      not_hired: 'Conversion is available only after hiring.',
      already_converted: 'This candidate was already converted.',
    } as Record<string, string>,
    nameEn: 'Name (English)',
    nameAr: 'Name (Arabic)',
    addRun: 'Save candidate',
    duplicateWarn:
      'A candidate with the same phone/iqama exists — check before adding.',
    importDone: 'Import complete',
    tableCandidate: 'Candidate',
    tableStage: 'Stage',
  },
} as const;

export interface RecruitmentProps {
  lang: Lang;
  role: Role;
  candidates: Candidate[];
  onUpdateCandidate: (
    candidate: Candidate,
    action: string,
    detailAr: string,
    detailEn: string,
  ) => void;
  onAddCandidates: (candidates: Candidate[], detailEn: string) => void;
  onDeleteCandidate: (candidate: Candidate) => void;
  onConvertCandidate: (candidate: Candidate) => {
    ok: boolean;
    error?: string;
    driverCode?: string;
  };
  onAudit: (
    action: string,
    module: string,
    targetId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
}

const STAGE_COLORS: Record<CandidateStage, string> = {
  new: '#3A9188',
  screening: '#0B4A36',
  interview: '#8A6D3B',
  documents: '#5B7C99',
  checks: '#7A5C9E',
  offer: '#C08A2D',
  hired: '#1E7A4F',
  rejected: '#B3261E',
  on_hold: '#6B7C74',
};

export function RecruitmentModule(props: RecruitmentProps) {
  const { lang, role, candidates } = props;
  const r = R[lang];
  const t = L[lang];
  const today = todayIso();
  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [form, setForm] = useState({
    nameEn: '',
    nameAr: '',
    phone: '',
    source: 'careers_page' as CandidateSource,
    experienceYears: 0,
  });

  const kpis = useMemo(
    () => recruitmentKpis(candidates, today),
    [candidates, today],
  );
  const filtered = candidates.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.nameEn.toLowerCase().includes(q) ||
      c.nameAr.includes(query.trim()) ||
      c.code.toLowerCase().includes(q)
    );
  });
  const selectedRaw = candidates.find((c) => c.id === selectedId) ?? null;
  const selected = selectedRaw ? candidateForRole(selectedRaw, role) : null;

  if (!canViewRecruitment(role)) {
    return (
      <section className={card} data-testid="recruitment-restricted">
        <h2 className="text-lg font-extrabold text-[#0B4A36]">{r.title}</h2>
        <p className="mt-2 text-sm text-[#42554C]">{r.restricted}</p>
      </section>
    );
  }

  const nameOf = (c: Candidate) => (lang === 'ar' ? c.nameAr : c.nameEn);
  const duplicatesOf = (c: Candidate) =>
    findDuplicates(candidates, {
      id: c.id,
      phone: c.phone,
      iqamaHash: c.iqamaHash,
    });

  const move = (candidate: Candidate, to: CandidateStage) => {
    const result = transitionCandidate(candidate, to, role, today);
    if (!result.ok || !result.candidate) {
      setMessage(r.errors[result.error ?? 'invalid_transition'] ?? '');
      return;
    }
    setMessage('');
    props.onUpdateCandidate(
      result.candidate,
      'candidate_stage_changed',
      `نقل مرشح تجريبي ${candidate.code} من ${R.ar.stages[candidate.stage]} إلى ${R.ar.stages[to]}`,
      `Moved demo candidate ${candidate.code} from ${candidate.stage} to ${to}`,
    );
  };

  const exportCsv = () => {
    const csv = candidatesCsv(candidates, role);
    const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vivantia-nova-recruitment-demo.csv';
    link.click();
    URL.revokeObjectURL(url);
    props.onAudit(
      'recruitment_exported',
      'recruitment',
      'candidates',
      'تصدير CSV للمرشحين (مقنّع حسب الدور)',
      'Exported candidates CSV (role-masked)',
    );
  };

  const runImport = () => {
    const result = parseCandidatesCsv(importText, candidates, today);
    if (result.candidates.length > 0) {
      props.onAddCandidates(
        result.candidates,
        `Imported ${result.candidates.length} demo candidates via CSV`,
      );
    }
    setMessage(
      `${r.importDone}: +${result.candidates.length}` +
        (result.duplicatesSkipped
          ? ` · duplicates skipped ${result.duplicatesSkipped}`
          : '') +
        (result.errors.length ? ` · ${result.errors.join('; ')}` : ''),
    );
    setImportText('');
  };

  const addCandidate = () => {
    if (!form.nameEn.trim() || form.phone.replace(/\D/g, '').length < 9) {
      setMessage(r.errors.invalid_transition ?? '');
      return;
    }
    const dupes = findDuplicates(candidates, {
      phone: form.phone,
      iqamaHash: '',
    });
    if (dupes.length > 0) {
      setMessage(`${r.duplicateWarn} (${dupes.map((d) => d.code).join(', ')})`);
      return;
    }
    const n = candidates.length + 1;
    const candidate: Candidate = {
      id: `cand-new-${today}-${candidates.length + 1}`,
      code: `VN-CAND-${String(n).padStart(3, '0')}`,
      nameAr: form.nameAr.trim() || `${form.nameEn.trim()} (تجريبي)`,
      nameEn: `${form.nameEn.trim()} (Demo)`,
      phone: form.phone.trim(),
      licenceType: 'REQUIRED',
      licenceExpiry: null,
      experienceYears: Math.max(0, form.experienceYears),
      platformExperience: [],
      source: form.source,
      stage: 'new',
      appliedDate: today,
      stageEnteredDate: today,
      history: [{ stage: 'new', date: today }],
      documents: {
        iqama: 'missing',
        licence: 'missing',
        passport: 'missing',
        photo: 'missing',
        iban: 'missing',
      },
      checks: { medical: 'pending', licence: 'pending' },
      notes: [],
      iqamaMasked: 'REQUIRED',
      iqamaHash: '',
      ibanMasked: 'REQUIRED',
    };
    props.onAddCandidates(
      [candidate],
      `Added demo candidate ${candidate.code}`,
    );
    setShowAdd(false);
    setForm({
      nameEn: '',
      nameAr: '',
      phone: '',
      source: 'careers_page',
      experienceYears: 0,
    });
    setMessage('');
  };

  const cycleDocument = (
    candidate: Candidate,
    key: keyof CandidateDocuments,
  ) => {
    const current = candidate.documents[key];
    const order: ChecklistStatus[] = ['missing', 'received', 'verified'];
    let next = order[(order.indexOf(current) + 1) % order.length]!;
    // Verify is GM/Admin only; Supervisor toggles missing ↔ received.
    if (next === 'verified' && !canManageRecruitment(role)) next = 'missing';
    props.onUpdateCandidate(
      {
        ...candidate,
        documents: { ...candidate.documents, [key]: next },
      },
      'candidate_document_updated',
      `تحديث مستند مرشح تجريبي ${candidate.code}: ${key} = ${next}`,
      `Updated demo candidate document ${candidate.code}: ${key} = ${next}`,
    );
  };

  const cycleCheck = (candidate: Candidate, key: 'medical' | 'licence') => {
    if (!canManageRecruitment(role)) return;
    const order = ['pending', 'passed', 'failed'] as const;
    const next = order[(order.indexOf(candidate.checks[key]) + 1) % 3]!;
    props.onUpdateCandidate(
      { ...candidate, checks: { ...candidate.checks, [key]: next } },
      'candidate_check_updated',
      `تحديث فحص مرشح تجريبي ${candidate.code}: ${key} = ${next}`,
      `Updated demo candidate check ${candidate.code}: ${key} = ${next}`,
    );
  };

  const kpiCards: [string, string][] = [
    [r.total, fmt(kpis.total, lang)],
    [r.active, fmt(kpis.active, lang)],
    [r.hired, fmt(kpis.hired, lang)],
    [r.conversion, `${fmt(kpis.conversionPercent, lang)}%`],
    [r.avgStage, `${fmt(kpis.avgDaysInStage, lang)} ${r.days}`],
    [
      r.avgHire,
      kpis.avgDaysToHire === null
        ? '—'
        : `${fmt(kpis.avgDaysToHire, lang)} ${r.days}`,
    ],
    [r.docsComplete, `${fmt(kpis.documentsCompletePercent, lang)}%`],
  ];

  const candidateCard = (raw: Candidate) => {
    const c = candidateForRole(raw, role)!;
    const dupes = duplicatesOf(raw);
    return (
      <button
        key={raw.id}
        type="button"
        data-candidate={raw.id}
        onClick={() => {
          setSelectedId(raw.id);
          setMessage('');
        }}
        className="w-full rounded-xl border border-[#E1E8E4] bg-[#F8FAF8] p-3 text-start hover:border-[#E8B04B]"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-[#0C1F18]">{nameOf(c)}</span>
          <span className="text-[11px] font-semibold text-[#6B7C74]" dir="ltr">
            {c.code}
          </span>
        </span>
        <span className="mt-1 block text-xs text-[#42554C]" dir="ltr">
          {c.phone}
        </span>
        <span className="mt-1 block text-xs text-[#6B7C74]">
          {r.experience}: {fmt(c.experienceYears, lang)} · {r.sources[c.source]}
        </span>
        {c.platformExperience.length > 0 && (
          <span className="mt-1 block text-xs text-[#6B7C74]">
            {c.platformExperience
              .map((p: Platform) => t.platforms[p])
              .join(' · ')}
          </span>
        )}
        {dupes.length > 0 && (
          <span className="mt-2 inline-block rounded-full bg-[#FDECEA] px-2 py-0.5 text-[11px] font-bold text-[#B3261E]">
            {r.duplicate}: {dupes.map((d) => d.code).join(', ')}
          </span>
        )}
        {c.hiredDriverId && (
          <span className="mt-2 inline-block rounded-full bg-[#E3F2E8] px-2 py-0.5 text-[11px] font-bold text-[#1E7A4F]">
            {r.converted}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B4A36]">
              <UserPlus className="size-5" aria-hidden />
              {r.title}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-[#42554C]">
              {r.demoNote}
            </p>
            {role === 'supervisor' && (
              <p className="mt-1 text-sm font-semibold text-[#8A6D3B]">
                {r.supervisorNote}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnOutline}
              onClick={() => setShowAdd((v) => !v)}
            >
              <Plus className="size-4" aria-hidden />
              {r.addCandidate}
            </button>
            {canManageRecruitment(role) && (
              <button
                type="button"
                className={btnOutline}
                onClick={() => setShowImport((v) => !v)}
              >
                <Upload className="size-4" aria-hidden />
                {r.importCsv}
              </button>
            )}
            <button type="button" className={btnOutline} onClick={exportCsv}>
              <Download className="size-4" aria-hidden />
              {r.exportCsv}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {kpiCards.map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl bg-[#EEF5F1] p-3 text-center"
            >
              <p className="text-[11px] font-semibold text-[#42554C]">
                {label}
              </p>
              <p className="mt-1 text-lg font-extrabold text-[#0B4A36]">
                {value}
              </p>
            </div>
          ))}
        </div>

        {message && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]"
          >
            {message}
          </p>
        )}

        {showAdd && (
          <div className="mt-4 grid gap-3 rounded-xl border border-[#E1E8E4] p-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-sm font-semibold text-[#0B4A36]">
              {r.nameEn}
              <input
                className={`${inputCls} mt-1`}
                value={form.nameEn}
                onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
              />
            </label>
            <label className="text-sm font-semibold text-[#0B4A36]">
              {r.nameAr}
              <input
                className={`${inputCls} mt-1`}
                value={form.nameAr}
                onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
              />
            </label>
            <label className="text-sm font-semibold text-[#0B4A36]">
              {r.phone}
              <input
                className={`${inputCls} mt-1`}
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="05xxxxxxxx"
              />
            </label>
            <label className="text-sm font-semibold text-[#0B4A36]">
              {r.source}
              <select
                className={`${inputCls} mt-1`}
                value={form.source}
                onChange={(e) =>
                  setForm({
                    ...form,
                    source: e.target.value as CandidateSource,
                  })
                }
              >
                {(Object.keys(r.sources) as CandidateSource[]).map((s) => (
                  <option key={s} value={s}>
                    {r.sources[s]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button type="button" className={btnSolid} onClick={addCandidate}>
                {r.addRun}
              </button>
            </div>
          </div>
        )}

        {showImport && canManageRecruitment(role) && (
          <div className="mt-4 rounded-xl border border-[#E1E8E4] p-4">
            <p className="text-sm text-[#42554C]">{r.importHint}</p>
            <textarea
              className={`${inputCls} mt-2`}
              dir="ltr"
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="name_en,name_ar,phone,..."
            />
            <button
              type="button"
              className={`${btnSolid} mt-3`}
              onClick={runImport}
            >
              {r.importRun}
            </button>
          </div>
        )}
      </section>

      {selected && selectedRaw ? (
        <section className={card} data-testid="candidate-profile">
          <button
            type="button"
            className={btnOutline}
            onClick={() => setSelectedId(null)}
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {r.back}
          </button>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <h3 className="text-xl font-extrabold text-[#0B4A36]">
              {nameOf(selected)}
            </h3>
            <span
              className="rounded-full px-3 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: STAGE_COLORS[selected.stage] }}
            >
              {r.stages[selected.stage]}
            </span>
            <span className="text-sm text-[#6B7C74]" dir="ltr">
              {selected.code}
            </span>
            {duplicatesOf(selectedRaw).length > 0 && (
              <span className="rounded-full bg-[#FDECEA] px-2 py-0.5 text-[11px] font-bold text-[#B3261E]">
                {r.duplicate}:{' '}
                {duplicatesOf(selectedRaw)
                  .map((d) => d.code)
                  .join(', ')}
              </span>
            )}
          </div>

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                [r.phone, selected.phone],
                [
                  r.nationality,
                  (lang === 'ar'
                    ? selected.nationalityAr
                    : selected.nationalityEn) ?? r.required,
                ],
                [r.licence, selected.licenceType],
                [r.licenceExpiry, selected.licenceExpiry ?? r.required],
                [r.experience, fmt(selected.experienceYears, lang)],
                [
                  r.platformExp,
                  selected.platformExperience.length
                    ? selected.platformExperience
                        .map((p) => t.platforms[p])
                        .join(' · ')
                    : '—',
                ],
                [r.source, r.sources[selected.source]],
                [r.applied, selected.appliedDate],
                [r.inStageSince, selected.stageEnteredDate],
                [r.iqama, selected.iqamaMasked],
                [r.iban, selected.ibanMasked],
                [
                  r.desired,
                  `${selected.desiredCategory ?? r.required} / ${
                    selected.desiredPlatform
                      ? t.platforms[selected.desiredPlatform]
                      : r.required
                  }`,
                ],
              ] as [string, string][]
            ).map(([label, value]) => (
              <div key={label} className="rounded-xl bg-[#F8FAF8] p-3">
                <dt className="text-[11px] font-semibold text-[#6B7C74]">
                  {label}
                </dt>
                <dd className="mt-0.5 font-bold text-[#0C1F18]">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div>
              <h4 className="font-extrabold text-[#0B4A36]">
                {r.documentsTitle}
              </h4>
              <ul className="mt-2 space-y-2">
                {(Object.keys(r.docNames) as (keyof CandidateDocuments)[]).map(
                  (key) => (
                    <li
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E1E8E4] px-3 py-2 text-sm"
                    >
                      <span className="font-semibold">{r.docNames[key]}</span>
                      <button
                        type="button"
                        data-doc={key}
                        onClick={() => cycleDocument(selectedRaw, key)}
                        className={
                          selected.documents[key] === 'verified'
                            ? 'rounded-full bg-[#E3F2E8] px-3 py-1 text-xs font-bold text-[#1E7A4F]'
                            : selected.documents[key] === 'received'
                              ? 'rounded-full bg-[#FEF8E6] px-3 py-1 text-xs font-bold text-[#8A6D3B]'
                              : 'rounded-full bg-[#FDECEA] px-3 py-1 text-xs font-bold text-[#B3261E]'
                        }
                      >
                        {r.docStatus[selected.documents[key]]}
                      </button>
                    </li>
                  ),
                )}
              </ul>
              <h4 className="mt-5 font-extrabold text-[#0B4A36]">
                {r.checksTitle}
              </h4>
              <ul className="mt-2 space-y-2">
                {(
                  [
                    ['medical', r.medicalCheck],
                    ['licence', r.licenceCheck],
                  ] as const
                ).map(([key, label]) => (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E1E8E4] px-3 py-2 text-sm"
                  >
                    <span className="font-semibold">{label}</span>
                    <button
                      type="button"
                      data-check={key}
                      disabled={!canManageRecruitment(role)}
                      onClick={() => cycleCheck(selectedRaw, key)}
                      className="rounded-full bg-[#EEF5F1] px-3 py-1 text-xs font-bold text-[#0B4A36] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {r.checkStatus[selected.checks[key]]}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="font-extrabold text-[#0B4A36]">{r.notesTitle}</h4>
              {selected.notes.length === 0 ? (
                <p className="mt-2 text-sm text-[#6B7C74]">{r.noNotes}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {selected.notes.map((note) => (
                    <li
                      key={note.id}
                      className="rounded-xl bg-[#F8FAF8] p-3 text-sm"
                    >
                      <p>{note.text}</p>
                      <p className="mt-1 text-[11px] text-[#6B7C74]">
                        {note.date} · {note.authorRole}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex gap-2">
                <input
                  className={inputCls}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={r.notePlaceholder}
                />
                <button
                  type="button"
                  className={`${btnOutline} shrink-0`}
                  onClick={() => {
                    if (!noteText.trim()) return;
                    props.onUpdateCandidate(
                      {
                        ...selectedRaw,
                        notes: [
                          ...selectedRaw.notes,
                          {
                            id: `note-${selectedRaw.id}-${selectedRaw.notes.length + 1}-${today}`,
                            date: today,
                            authorRole: role,
                            text: noteText.trim(),
                          },
                        ],
                      },
                      'candidate_note_added',
                      `ملاحظة مقابلة لمرشح تجريبي ${selectedRaw.code}`,
                      `Interview note for demo candidate ${selectedRaw.code}`,
                    );
                    setNoteText('');
                  }}
                >
                  {r.addNote}
                </button>
              </div>

              <h4 className="mt-5 font-extrabold text-[#0B4A36]">
                {r.historyTitle}
              </h4>
              <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                {selected.history.map((event, i) => (
                  <li
                    key={`${event.stage}-${i}`}
                    className="flex items-center gap-1.5"
                  >
                    <span className="rounded-full bg-[#EEF5F1] px-2.5 py-1 font-bold text-[#0B4A36]">
                      {r.stages[event.stage]} · {event.date}
                    </span>
                    {i < selected.history.length - 1 && <span>←</span>}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#E1E8E4] pt-4">
            {nextStage(selected.stage) && (
              <button
                type="button"
                data-move={nextStage(selected.stage)!}
                className={btnSolid}
                disabled={!canMoveToStage(role, nextStage(selected.stage)!)}
                onClick={() => move(selectedRaw, nextStage(selected.stage)!)}
              >
                {r.moveTo}: {r.stages[nextStage(selected.stage)!]}
              </button>
            )}
            {PIPELINE_PATH.indexOf(selected.stage) > 0 &&
              selected.stage !== 'hired' && (
                <button
                  type="button"
                  className={btnOutline}
                  disabled={
                    !canMoveToStage(
                      role,
                      PIPELINE_PATH[PIPELINE_PATH.indexOf(selected.stage) - 1]!,
                    )
                  }
                  onClick={() =>
                    move(
                      selectedRaw,
                      PIPELINE_PATH[PIPELINE_PATH.indexOf(selected.stage) - 1]!,
                    )
                  }
                >
                  {r.backStage}
                </button>
              )}
            {selected.stage === 'on_hold' ? (
              <button
                type="button"
                className={btnOutline}
                onClick={() =>
                  move(selectedRaw, selected.heldFrom ?? 'screening')
                }
              >
                {r.resume}: {r.stages[selected.heldFrom ?? 'screening']}
              </button>
            ) : (
              selected.stage !== 'hired' &&
              selected.stage !== 'rejected' && (
                <button
                  type="button"
                  className={btnOutline}
                  disabled={!canMoveToStage(role, 'on_hold')}
                  onClick={() => move(selectedRaw, 'on_hold')}
                >
                  {r.hold}
                </button>
              )
            )}
            {selected.stage === 'rejected' ? (
              <button
                type="button"
                className={btnOutline}
                disabled={!canManageRecruitment(role)}
                onClick={() => move(selectedRaw, 'new')}
              >
                {r.reopen}
              </button>
            ) : (
              selected.stage !== 'hired' && (
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-xl border border-[#B3261E] bg-white px-3 py-2.5 text-sm font-bold text-[#B3261E] hover:bg-[#FDECEA] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!canMoveToStage(role, 'rejected')}
                  onClick={() => move(selectedRaw, 'rejected')}
                >
                  {r.reject}
                </button>
              )
            )}
            {selected.stage === 'hired' &&
              (selected.hiredDriverId ? (
                <span className="flex items-center gap-2 rounded-xl bg-[#E3F2E8] px-3 py-2.5 text-sm font-bold text-[#1E7A4F]">
                  <UserCheck className="size-4" aria-hidden />
                  {r.converted} · {selected.hiredDriverId}
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="convert-candidate"
                  className={btnSolid}
                  disabled={!canConvertCandidate(role)}
                  onClick={() => {
                    const result = props.onConvertCandidate(selectedRaw);
                    setMessage(
                      result.ok
                        ? `${r.converted}: ${result.driverCode ?? ''} · ${r.requiredFields} (REQUIRED): ${requiredDriverFields(selectedRaw).join(', ')}`
                        : (r.errors[result.error ?? ''] ?? ''),
                    );
                  }}
                >
                  <UserCheck className="size-4" aria-hidden />
                  {r.convert}
                </button>
              ))}
            {canDeleteCandidate(role) && (
              <button
                type="button"
                className="ms-auto flex items-center gap-2 rounded-xl border border-[#B3261E] bg-white px-3 py-2.5 text-sm font-bold text-[#B3261E] hover:bg-[#FDECEA]"
                onClick={() => {
                  props.onDeleteCandidate(selectedRaw);
                  setSelectedId(null);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                {r.deleteCandidate}
              </button>
            )}
          </div>
          {selected.stage === 'hired' && !selected.hiredDriverId && (
            <p className="mt-2 text-xs text-[#6B7C74]">{r.convertNote}</p>
          )}
        </section>
      ) : (
        <section className={card}>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex overflow-hidden rounded-xl border border-[#0B4A36] text-sm font-bold"
              role="group"
              aria-label={`${r.kanban} / ${r.list}`}
            >
              <button
                type="button"
                aria-pressed={view === 'kanban'}
                onClick={() => setView('kanban')}
                className={
                  view === 'kanban'
                    ? 'flex items-center gap-1.5 bg-[#0B4A36] px-3 py-2 text-[#F8F6EE]'
                    : 'flex items-center gap-1.5 bg-white px-3 py-2 text-[#0B4A36]'
                }
              >
                <LayoutGrid className="size-4" aria-hidden />
                {r.kanban}
              </button>
              <button
                type="button"
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
                className={
                  view === 'list'
                    ? 'flex items-center gap-1.5 bg-[#0B4A36] px-3 py-2 text-[#F8F6EE]'
                    : 'flex items-center gap-1.5 bg-white px-3 py-2 text-[#0B4A36]'
                }
              >
                <List className="size-4" aria-hidden />
                {r.list}
              </button>
            </div>
            <label className="relative min-w-52 flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
                aria-hidden
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={r.search}
                className="w-full rounded-xl border border-[#E1E8E4] bg-[#F1F5F2] py-2.5 pe-3 ps-9 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
              />
            </label>
          </div>

          {view === 'kanban' ? (
            <div className="mt-4 overflow-x-auto pb-2">
              <div className="flex min-w-[1080px] gap-3">
                {CANDIDATE_STAGES.map((stage) => {
                  const inStage = filtered.filter((c) => c.stage === stage);
                  return (
                    <div
                      key={stage}
                      data-stage-column={stage}
                      className="w-60 shrink-0 rounded-2xl bg-[#F1F5F2] p-2.5"
                    >
                      <h3 className="flex items-center justify-between px-1 text-sm font-extrabold text-[#0B4A36]">
                        <span className="flex items-center gap-1.5">
                          <span
                            aria-hidden
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: STAGE_COLORS[stage] }}
                          />
                          {r.stages[stage]}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs">
                          {fmt(inStage.length, lang)}
                        </span>
                      </h3>
                      <div className="mt-2 space-y-2">
                        {inStage.length === 0 ? (
                          <p className="px-1 py-3 text-xs text-[#6B7C74]">
                            {r.noCandidates}
                          </p>
                        ) : (
                          inStage.map(candidateCard)
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-start text-sm">
                <thead>
                  <tr className="border-b border-[#E1E8E4] text-xs text-[#6B7C74]">
                    <th className="px-2 py-2 text-start">{r.tableCandidate}</th>
                    <th className="px-2 py-2 text-start">{r.tableStage}</th>
                    <th className="px-2 py-2 text-start">{r.phone}</th>
                    <th className="px-2 py-2 text-start">{r.experience}</th>
                    <th className="px-2 py-2 text-start">{r.source}</th>
                    <th className="px-2 py-2 text-start">{r.applied}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((raw) => {
                    const c = candidateForRole(raw, role)!;
                    return (
                      <tr
                        key={raw.id}
                        className="cursor-pointer border-b border-[#EEF2EF] hover:bg-[#F8FAF8]"
                        onClick={() => setSelectedId(raw.id)}
                      >
                        <td className="px-2 py-2.5 font-bold">
                          {nameOf(c)}{' '}
                          <span
                            className="text-xs font-normal text-[#6B7C74]"
                            dir="ltr"
                          >
                            {c.code}
                          </span>
                        </td>
                        <td className="px-2 py-2.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                            style={{
                              backgroundColor: STAGE_COLORS[c.stage],
                            }}
                          >
                            {r.stages[c.stage]}
                          </span>
                        </td>
                        <td className="px-2 py-2.5" dir="ltr">
                          {c.phone}
                        </td>
                        <td className="px-2 py-2.5">
                          {fmt(c.experienceYears, lang)}
                        </td>
                        <td className="px-2 py-2.5">{r.sources[c.source]}</td>
                        <td className="px-2 py-2.5">{c.appliedDate}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

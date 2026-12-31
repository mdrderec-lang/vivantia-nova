'use client';

/** Multi-step create-driver wizard (Phase 1: client state only, demo). */
import { useState } from 'react';

import { X } from 'lucide-react';

import type { DemoDriver, Platform } from '~/lib/drivers/demo-data';
import {
  DEFAULT_FREELANCER_RULE,
  type DriverCategory,
} from '~/lib/drivers/payroll-engine';

import type { Lang } from './labels';

const W = {
  ar: {
    title: 'إضافة سائق (تجريبي)',
    steps: ['الهوية', 'الفئة والراتب', 'المنصة والمركبة', 'المستندات'],
    nameAr: 'الاسم بالعربية *',
    nameEn: 'الاسم بالإنجليزية *',
    phone: 'الجوال *',
    nationality: 'الجنسية',
    city: 'المدينة',
    category: 'الفئة',
    orders: 'طلبات الشهر المتوقعة',
    platform: 'المنصة',
    plate: 'لوحة المركبة',
    model: 'موديل المركبة',
    iqamaDays: 'انتهاء الإقامة (بعد كم يوم)',
    licenseDays: 'انتهاء الرخصة (بعد كم يوم)',
    back: 'السابق',
    next: 'التالي',
    create: 'إنشاء السائق',
    required: 'يرجى تعبئة الحقول المطلوبة في هذه الخطوة.',
    note: 'يُضاف إلى القائمة محلياً فقط — لا يُحفظ في قاعدة بيانات (مرحلة تجريبية).',
    close: 'إغلاق',
  },
  en: {
    title: 'Add driver (demo)',
    steps: [
      'Identity',
      'Category & payroll',
      'Platform & vehicle',
      'Documents',
    ],
    nameAr: 'Arabic name *',
    nameEn: 'English name *',
    phone: 'Phone *',
    nationality: 'Nationality',
    city: 'City',
    category: 'Category',
    orders: 'Expected monthly orders',
    platform: 'Platform',
    plate: 'Vehicle plate',
    model: 'Vehicle model',
    iqamaDays: 'Iqama expiry (days from now)',
    licenseDays: 'Licence expiry (days from now)',
    back: 'Back',
    next: 'Next',
    create: 'Create driver',
    required: 'Please complete the required fields in this step.',
    note: 'Added to the local list only — nothing is saved to a database (demo phase).',
    close: 'Close',
  },
} as const;

export function CreateDriverWizard({
  lang,
  existingCount,
  onClose,
  onCreate,
}: {
  lang: Lang;
  existingCount: number;
  onClose: () => void;
  onCreate: (driver: DemoDriver) => void;
}) {
  const w = W[lang];
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    nameAr: '',
    nameEn: '',
    phone: '',
    nationality: lang === 'ar' ? 'سعودي' : 'Saudi',
    city: lang === 'ar' ? 'بريدة' : 'Buraydah',
    category: 'sponsored_t1' as DriverCategory,
    orders: 450,
    platform: 'hungerstation' as Platform,
    plate: '',
    model: '',
    iqamaDays: 365,
    licenseDays: 365,
  });
  const set = (k: keyof typeof form, v: string | number) =>
    setForm((f) => ({ ...f, [k]: v }));

  const validateStep = () => {
    if (
      step === 0 &&
      (!form.nameAr.trim() || !form.nameEn.trim() || !form.phone.trim())
    )
      return w.required;
    if (step === 1 && (form.orders < 0 || form.orders > 2000))
      return w.required;
    return '';
  };

  const next = () => {
    const err = validateStep();
    if (err) return setError(err);
    setError('');
    setStep((s) => Math.min(3, s + 1));
  };

  const create = () => {
    const err = validateStep();
    if (err) return setError(err);
    const n = existingCount + 1;
    const code = `VN-DRV-${String(n).padStart(3, '0')}`;
    onCreate({
      id: `drv-new-${Date.now()}`,
      code,
      nameAr: `${form.nameAr.trim()} (تجريبي)`,
      nameEn: `${form.nameEn.trim()} (Demo)`,
      category: form.category,
      platform: form.platform,
      status: 'active',
      phone: form.phone.trim(),
      nationalityAr: form.nationality,
      nationalityEn: form.nationality,
      cityAr: form.city,
      cityEn: form.city,
      joinDate: new Date().toISOString().slice(0, 10),
      supervisorAr: '—',
      supervisorEn: '—',
      iqamaMasked: '2••••••000',
      iqamaExpiryInDays: form.iqamaDays,
      licenseExpiryInDays: form.licenseDays,
      contractExpiryInDays: 365,
      vehiclePlate: form.plate.trim() || null,
      vehicleModel: form.model.trim() || null,
      ordersThisMonth: form.orders,
      activeDays: 0,
      attendanceRate: 100,
      openTasks: 0,
      freelancerRule:
        form.category === 'freelancer'
          ? { ...DEFAULT_FREELANCER_RULE }
          : undefined,
      deductions: [],
      violations: [],
      documents: [],
      timeline: [
        {
          id: 'created',
          date: new Date().toISOString().slice(0, 10),
          titleAr: 'تم إنشاء السائق (تجريبي)',
          titleEn: 'Driver created (demo)',
          detailAr: 'أُضيف محلياً عبر المعالج',
          detailEn: 'Added locally via wizard',
        },
      ],
      payrollHistory: [],
    });
  };

  const inputCls =
    'mt-1 w-full rounded-xl border border-[#E1E8E4] px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50';
  const labelCls = 'block text-sm font-semibold text-[#0B4A36]';

  return (
    <div
      className="vn-no-print fixed inset-0 z-50 flex items-end justify-center bg-[#001A12]/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={w.title}
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#0B4A36]">{w.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={w.close}
            className="rounded-full bg-[#EEF5F1] p-2 text-[#0B4A36]"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <ol className="mt-4 flex gap-1">
          {w.steps.map((s, i) => (
            <li
              key={s}
              className={`flex-1 rounded-full px-2 py-1.5 text-center text-[11px] font-bold sm:text-xs ${
                i === step
                  ? 'bg-[#0B4A36] text-[#F8F6EE]'
                  : i < step
                    ? 'bg-[#E8B04B] text-[#00261A]'
                    : 'bg-[#F1F5F2] text-[#6B7C74]'
              }`}
            >
              {i + 1}. {s}
            </li>
          ))}
        </ol>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {step === 0 && (
            <>
              <label className={labelCls}>
                {w.nameAr}
                <input
                  className={inputCls}
                  value={form.nameAr}
                  onChange={(e) => set('nameAr', e.target.value)}
                />
              </label>
              <label className={labelCls}>
                {w.nameEn}
                <input
                  className={inputCls}
                  value={form.nameEn}
                  onChange={(e) => set('nameEn', e.target.value)}
                />
              </label>
              <label className={labelCls}>
                {w.phone}
                <input
                  className={inputCls}
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  placeholder="+966 5X XXX XXXX"
                />
              </label>
              <label className={labelCls}>
                {w.nationality}
                <input
                  className={inputCls}
                  value={form.nationality}
                  onChange={(e) => set('nationality', e.target.value)}
                />
              </label>
              <label className={labelCls}>
                {w.city}
                <input
                  className={inputCls}
                  value={form.city}
                  onChange={(e) => set('city', e.target.value)}
                />
              </label>
            </>
          )}
          {step === 1 && (
            <>
              <label className={labelCls}>
                {w.category}
                <select
                  className={inputCls}
                  value={form.category}
                  onChange={(e) => set('category', e.target.value)}
                >
                  <option value="sponsored_t1">
                    Sponsored T1 — 2000 SAR / 450
                  </option>
                  <option value="sponsored_t2">
                    Sponsored T2 — 3200 SAR / 400
                  </option>
                  <option value="freelancer">Freelancer — configurable</option>
                </select>
              </label>
              <label className={labelCls}>
                {w.orders}
                <input
                  type="number"
                  min={0}
                  max={2000}
                  className={inputCls}
                  value={form.orders}
                  onChange={(e) => set('orders', Number(e.target.value))}
                />
              </label>
            </>
          )}
          {step === 2 && (
            <>
              <label className={labelCls}>
                {w.platform}
                <select
                  className={inputCls}
                  value={form.platform}
                  onChange={(e) => set('platform', e.target.value)}
                >
                  <option value="hungerstation">
                    Hungerstation / هنقرستيشن
                  </option>
                  <option value="jahez">Jahez / جاهز</option>
                  <option value="keeta">Keeta / كيتا</option>
                  <option value="ninja">Ninja / نينجا</option>
                </select>
              </label>
              <label className={labelCls}>
                {w.plate}
                <input
                  className={inputCls}
                  value={form.plate}
                  onChange={(e) => set('plate', e.target.value)}
                />
              </label>
              <label className={labelCls}>
                {w.model}
                <input
                  className={inputCls}
                  value={form.model}
                  onChange={(e) => set('model', e.target.value)}
                />
              </label>
            </>
          )}
          {step === 3 && (
            <>
              <label className={labelCls}>
                {w.iqamaDays}
                <input
                  type="number"
                  className={inputCls}
                  value={form.iqamaDays}
                  onChange={(e) => set('iqamaDays', Number(e.target.value))}
                />
              </label>
              <label className={labelCls}>
                {w.licenseDays}
                <input
                  type="number"
                  className={inputCls}
                  value={form.licenseDays}
                  onChange={(e) => set('licenseDays', Number(e.target.value))}
                />
              </label>
              <p className="text-sm text-[#6B7C74] sm:col-span-2">{w.note}</p>
            </>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-between gap-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="rounded-xl border border-[#0B4A36] px-4 py-2.5 text-sm font-bold text-[#0B4A36] disabled:opacity-40"
          >
            {w.back}
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={next}
              className="rounded-xl bg-[#0B4A36] px-5 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#0E5B43]"
            >
              {w.next}
            </button>
          ) : (
            <button
              type="button"
              onClick={create}
              className="rounded-xl bg-[#E8B04B] px-5 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A]"
            >
              {w.create}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

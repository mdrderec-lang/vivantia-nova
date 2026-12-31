'use client';

/**
 * Phase 3 operations modules: Vehicles, Attendance, Violations.
 * Demo data only (shared local state in portal.tsx, persisted to
 * localStorage, resettable). Brand: Section 0 — solid buttons, gold only
 * on emerald/dark, Arabic RTL default + EN toggle.
 */
import { useMemo, useState } from 'react';

import {
  CalendarCheck,
  Car,
  Download,
  Plus,
  Search,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';

import type { DemoDriver } from '~/lib/drivers/demo-data';
import type { ExpenseRecord, MaintenanceRecord } from '~/lib/drivers/finance';
import {
  ABSENCE_DEDUCTION_SAR,
  attendanceHeatmap,
  monthOf,
  summarizeAttendance,
  todayIso,
  vehicleExpiryRisk,
  warningLevelFor,
  type AttendanceRecord,
  type AttendanceStatus,
  type DemoVehicle,
  type VehicleStatus,
  type ViolationRecord,
  type ViolationSource,
  type ViolationType,
} from '~/lib/drivers/operations';
import { can, isLimited, type Role } from '~/lib/drivers/permissions';

import { fmt, L, type Lang } from './labels';

export const P3 = {
  ar: {
    vehicles: 'المركبات',
    attendance: 'الحضور',
    violations: 'المخالفات',
    totalVehicles: 'إجمالي المركبات',
    assigned: 'مُسندة',
    available: 'متاحة',
    inMaintenance: 'في الصيانة',
    expiringDocs: 'مستندات تنتهي ≤ ٣٠ يوماً',
    plate: 'اللوحة',
    makeModel: 'الصنع / الطراز',
    chassis: 'رقم الهيكل',
    insurance: 'التأمين',
    inspection: 'الفحص الدوري',
    registration: 'الاستمارة',
    status: 'الحالة',
    driver: 'السائق',
    all: 'الكل',
    searchVehicle: 'ابحث باللوحة أو الصنع أو السائق…',
    expiryRisk: 'مخاطر الانتهاء',
    riskOk: 'سليم',
    riskWarning: 'قريب',
    riskCritical: 'حرج',
    riskExpired: 'منتهٍ',
    addVehicle: 'إضافة مركبة',
    exportCsv: 'تصدير CSV',
    restricted: 'غير متاح لدورك',
    vehicleStatuses: {
      available: 'متاحة',
      assigned: 'مُسندة',
      in_maintenance: 'في الصيانة',
      retired: 'خارج الخدمة',
    } as Record<VehicleStatus, string>,
    unassigned: 'غير مُسندة',
    assignDriver: 'إسناد سائق',
    unassign: 'إلغاء الإسناد',
    sendMaintenance: 'إرسال للصيانة',
    backAvailable: 'إعادة للإتاحة',
    assignmentHistory: 'سجل الإسناد',
    maintenanceHistory: 'سجل الصيانة',
    fuelExpenses: 'مصروفات الوقود',
    vehicleViolations: 'مخالفات المركبة/السائق',
    odometer: 'العداد',
    km: 'كم',
    color: 'اللون',
    year: 'السنة',
    engine: 'رقم المحرك',
    close: 'إغلاق',
    save: 'حفظ',
    cancel: 'إلغاء',
    required: 'هذا الحقل مطلوب',
    make: 'الصنع',
    model: 'الطراز',
    plateAr: 'اللوحة (عربي)',
    plateEn: 'اللوحة (إنجليزي)',
    noResults: 'لا توجد نتائج مطابقة.',
    date: 'التاريخ',
    checkIn: 'الدخول',
    checkOut: 'الخروج',
    mark: 'تسجيل',
    attStatuses: {
      present: 'حاضر',
      absent: 'غائب',
      late: 'متأخر',
      sick_leave: 'إجازة مرضية',
      annual_leave: 'إجازة سنوية',
      holiday: 'عطلة',
    } as Record<AttendanceStatus, string>,
    presentToday: 'حاضر اليوم',
    absentToday: 'غائب اليوم',
    lateToday: 'متأخر اليوم',
    onLeaveToday: 'في إجازة اليوم',
    monthlySummary: 'الملخص الشهري',
    month: 'الشهر',
    presentDays: 'أيام الحضور',
    absences: 'الغياب',
    lateCount: 'التأخير',
    rate: 'نسبة الحضور',
    heatmap: 'تقويم الحضور',
    selectDriver: 'اختر سائقاً',
    unexcused: 'غياب بدون عذر',
    absenceNote: `الغياب بدون عذر يُنشئ تلقائياً مخالفة معلّقة وخصماً استشارياً (${ABSENCE_DEDUCTION_SAR} ر.س تجريبي) يظهر في ملف السائق ورواتبه.`,
    readOnly: 'دورك للعرض فقط في هذه الوحدة.',
    addRestricted: 'إضافة المخالفات غير متاحة لدورك — يمكنك اعتماد الخصومات.',
    totalViolations: 'إجمالي المخالفات',
    pending: 'معلّقة',
    approved: 'معتمدة',
    applied: 'مُطبقة على الرواتب',
    pendingAmount: 'مبلغ معلّق',
    type: 'النوع',
    source: 'المصدر',
    amount: 'المبلغ',
    warning: 'مستوى الإنذار',
    warningLevels: ['الأول', 'الثاني', 'الثالث+'],
    vioTypes: {
      traffic: 'مرورية',
      late_shift: 'تأخر وردية',
      customer_complaint: 'شكوى عميل',
      internal: 'داخلية',
      absence: 'غياب',
    } as Record<ViolationType, string>,
    vioSources: {
      manual: 'يدوي',
      absher: 'أبشر (تجريبي)',
      platform: 'المنصة',
      attendance: 'الحضور',
    } as Record<ViolationSource, string>,
    vioStatuses: {
      pending: 'معلّقة',
      approved: 'معتمدة',
      rejected: 'مرفوضة',
      applied: 'مُطبقة',
    } as Record<ViolationRecord['status'], string>,
    addViolation: 'إضافة مخالفة',
    approve: 'اعتماد الخصم',
    reject: 'رفض',
    note: 'ملاحظة',
    payrollImpact: 'الأثر على الرواتب',
    masked: '••••••',
    searchViolation: 'ابحث بالسائق أو الملاحظة…',
  },
  en: {
    vehicles: 'Vehicles',
    attendance: 'Attendance',
    violations: 'Violations',
    totalVehicles: 'Total vehicles',
    assigned: 'Assigned',
    available: 'Available',
    inMaintenance: 'In maintenance',
    expiringDocs: 'Docs expiring ≤ 30 days',
    plate: 'Plate',
    makeModel: 'Make / model',
    chassis: 'Chassis',
    insurance: 'Insurance',
    inspection: 'Inspection',
    registration: 'Registration',
    status: 'Status',
    driver: 'Driver',
    all: 'All',
    searchVehicle: 'Search plate, make or driver…',
    expiryRisk: 'Expiry risk',
    riskOk: 'OK',
    riskWarning: 'Soon',
    riskCritical: 'Critical',
    riskExpired: 'Expired',
    addVehicle: 'Add vehicle',
    exportCsv: 'Export CSV',
    restricted: 'Not available for your role',
    vehicleStatuses: {
      available: 'Available',
      assigned: 'Assigned',
      in_maintenance: 'In maintenance',
      retired: 'Retired',
    } as Record<VehicleStatus, string>,
    unassigned: 'Unassigned',
    assignDriver: 'Assign driver',
    unassign: 'Unassign',
    sendMaintenance: 'Send to maintenance',
    backAvailable: 'Back to available',
    assignmentHistory: 'Assignment history',
    maintenanceHistory: 'Maintenance history',
    fuelExpenses: 'Fuel expenses',
    vehicleViolations: 'Vehicle/driver violations',
    odometer: 'Odometer',
    km: 'km',
    color: 'Colour',
    year: 'Year',
    engine: 'Engine no.',
    close: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    required: 'This field is required',
    make: 'Make',
    model: 'Model',
    plateAr: 'Plate (Arabic)',
    plateEn: 'Plate (English)',
    noResults: 'No matching results.',
    date: 'Date',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    mark: 'Mark',
    attStatuses: {
      present: 'Present',
      absent: 'Absent',
      late: 'Late',
      sick_leave: 'Sick leave',
      annual_leave: 'Annual leave',
      holiday: 'Holiday',
    } as Record<AttendanceStatus, string>,
    presentToday: 'Present today',
    absentToday: 'Absent today',
    lateToday: 'Late today',
    onLeaveToday: 'On leave today',
    monthlySummary: 'Monthly summary',
    month: 'Month',
    presentDays: 'Present days',
    absences: 'Absences',
    lateCount: 'Late count',
    rate: 'Attendance rate',
    heatmap: 'Attendance calendar',
    selectDriver: 'Select driver',
    unexcused: 'Unexcused absence',
    absenceNote: `Unexcused absence auto-creates a pending violation and advisory deduction (${ABSENCE_DEDUCTION_SAR} SAR demo) shown in the driver profile/payroll.`,
    readOnly: 'Your role is read-only in this module.',
    addRestricted:
      'Adding violations is not available for your role — you can approve deductions.',
    totalViolations: 'Total violations',
    pending: 'Pending',
    approved: 'Approved',
    applied: 'Applied to payroll',
    pendingAmount: 'Pending amount',
    type: 'Type',
    source: 'Source',
    amount: 'Amount',
    warning: 'Warning level',
    warningLevels: ['1st', '2nd', '3rd+'],
    vioTypes: {
      traffic: 'Traffic',
      late_shift: 'Late shift',
      customer_complaint: 'Customer complaint',
      internal: 'Internal',
      absence: 'Absence',
    } as Record<ViolationType, string>,
    vioSources: {
      manual: 'Manual',
      absher: 'Absher (demo)',
      platform: 'Platform',
      attendance: 'Attendance',
    } as Record<ViolationSource, string>,
    vioStatuses: {
      pending: 'Pending',
      approved: 'Approved',
      rejected: 'Rejected',
      applied: 'Applied',
    } as Record<ViolationRecord['status'], string>,
    addViolation: 'Add violation',
    approve: 'Approve deduction',
    reject: 'Reject',
    note: 'Note',
    payrollImpact: 'Payroll impact',
    masked: '••••••',
    searchViolation: 'Search driver or note…',
  },
} as const;

export interface OpsProps {
  lang: Lang;
  role: Role;
  drivers: DemoDriver[];
  vehicles: DemoVehicle[];
  attendance: AttendanceRecord[];
  violations: ViolationRecord[];
  onAddVehicle: (v: DemoVehicle) => void;
  onAssignVehicle: (vehicleId: string, driverId: string | null) => void;
  onVehicleStatus: (vehicleId: string, status: VehicleStatus) => void;
  onAttendanceChange: (record: AttendanceRecord) => void;
  onAddViolation: (v: ViolationRecord) => void;
  onViolationDecision: (id: string, approved: boolean) => void;
  onExport: (module: string, count: number) => void;
  /** Phase 5 live finance records for the vehicle drawer (optional). */
  financeExpenses?: ExpenseRecord[];
  financeMaintenance?: MaintenanceRecord[];
}

const driverName = (drivers: DemoDriver[], id: string | null, lang: Lang) => {
  const d = drivers.find((x) => x.id === id);
  return d ? (lang === 'ar' ? d.nameAr : d.nameEn) : '—';
};

function downloadCsv(
  filename: string,
  head: string[],
  rows: (string | number)[][],
) {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const blob = new Blob(
    [
      '\uFEFF# VIVANTIA NOVA export — DEMO DATA\n',
      head.join(','),
      '\n',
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
            className={`mt-1 truncate text-xl font-extrabold sm:text-2xl ${k.danger ? 'text-red-700' : 'text-[#0C1F18]'}`}
          >
            {k.value}
          </p>
        </div>
      ))}
    </section>
  );
}

function ExportButton({
  props,
  module,
  onClick,
}: {
  props: OpsProps;
  module: string;
  onClick: () => void;
}) {
  const t = P3[props.lang];
  const allowed =
    can(props.role, 'bulk_export_drivers') ||
    isLimited(props.role, 'bulk_export_drivers');
  return (
    <button
      type="button"
      disabled={!allowed}
      title={allowed ? undefined : t.restricted}
      onClick={() => {
        onClick();
      }}
      data-export={module}
      className="flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Download className="size-4" aria-hidden /> {t.exportCsv}
    </button>
  );
}

const inputCls =
  'w-full rounded-xl border border-[#E1E8E4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50';
const btnGold =
  'flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40';
const btnEmerald =
  'flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#083B2B] disabled:cursor-not-allowed disabled:opacity-40';

function RiskBadge({ days, lang }: { days: number; lang: Lang }) {
  const t = L[lang];
  const cls =
    days < 0
      ? 'bg-red-100 text-red-900'
      : days <= 15
        ? 'bg-red-100 text-red-900'
        : days <= 30
          ? 'bg-amber-100 text-amber-900'
          : 'bg-emerald-100 text-emerald-900';
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}
    >
      {days < 0
        ? `${t.expired} ${fmt(-days, lang)}`
        : `${fmt(days, lang)} ${t.daysLeft}`}
    </span>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-semibold text-[#0B4A36]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl border border-[#E1E8E4] bg-white px-2 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ── Vehicles ───────────────────────────────────────────────────────── */

export function VehiclesModule(props: OpsProps) {
  const { lang, role, drivers, vehicles, violations } = props;
  const t = P3[lang];
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | VehicleStatus>('all');
  const [make, setMake] = useState('all');
  const [risk, setRisk] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const canAssign = can(role, 'assign_vehicle');
  const canAdd = role === 'admin' || role === 'general_manager';
  const makes = [...new Set(vehicles.map((v) => v.make))];

  const filtered = useMemo(
    () =>
      vehicles.filter((v) => {
        if (status !== 'all' && v.status !== status) return false;
        if (make !== 'all' && v.make !== make) return false;
        if (risk !== 'all' && vehicleExpiryRisk(v).risk !== risk) return false;
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return [
          v.plateAr,
          v.plateEn,
          v.make,
          v.model,
          driverName(drivers, v.driverId, 'en'),
          driverName(drivers, v.driverId, 'ar'),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      }),
    [vehicles, status, make, risk, query, drivers],
  );

  const selected = vehicles.find((v) => v.id === selectedId) ?? null;
  const limited = isLimited(role, 'bulk_export_drivers');

  return (
    <>
      <Kpis
        items={[
          { label: t.totalVehicles, value: fmt(vehicles.length, lang) },
          {
            label: t.assigned,
            value: fmt(
              vehicles.filter((v) => v.status === 'assigned').length,
              lang,
            ),
          },
          {
            label: t.available,
            value: fmt(
              vehicles.filter((v) => v.status === 'available').length,
              lang,
            ),
          },
          {
            label: t.inMaintenance,
            value: fmt(
              vehicles.filter((v) => v.status === 'in_maintenance').length,
              lang,
            ),
          },
          {
            label: t.expiringDocs,
            value: fmt(
              vehicles.filter((v) => vehicleExpiryRisk(v).minDays <= 30).length,
              lang,
            ),
            danger: true,
          },
        ]}
      />
      <section className="vn-no-print mb-4 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchVehicle}
              className="w-full rounded-xl border border-[#E1E8E4] bg-[#F1F5F2] py-2.5 pe-3 ps-9 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
            />
          </label>
          <Select
            label={t.status}
            value={status}
            onChange={(v) => setStatus(v as typeof status)}
            options={[['all', t.all], ...Object.entries(t.vehicleStatuses)]}
          />
          <Select
            label={t.make}
            value={make}
            onChange={setMake}
            options={[
              ['all', t.all],
              ...makes.map((m) => [m, m] as [string, string]),
            ]}
          />
          <Select
            label={t.expiryRisk}
            value={risk}
            onChange={setRisk}
            options={[
              ['all', t.all],
              ['ok', t.riskOk],
              ['warning', t.riskWarning],
              ['critical', t.riskCritical],
              ['expired', t.riskExpired],
            ]}
          />
          <div className="ms-auto flex gap-2">
            <ExportButton
              props={props}
              module="vehicles"
              onClick={() => {
                props.onExport('vehicles', filtered.length);
                downloadCsv(
                  'vivantia-nova-vehicles-demo.csv',
                  [
                    'plate_en',
                    'plate_ar',
                    'make',
                    'model',
                    'year',
                    'status',
                    'driver',
                    'chassis_masked',
                    ...(limited
                      ? []
                      : [
                          'insurance_days',
                          'inspection_days',
                          'registration_days',
                        ]),
                  ],
                  filtered.map((v) => [
                    v.plateEn,
                    v.plateAr,
                    v.make,
                    v.model,
                    v.year,
                    v.status,
                    driverName(drivers, v.driverId, 'en'),
                    v.chassisMasked,
                    ...(limited
                      ? []
                      : [
                          v.insuranceExpiryInDays,
                          v.inspectionExpiryInDays,
                          v.registrationExpiryInDays,
                        ]),
                  ]),
                );
              }}
            />
            <button
              type="button"
              disabled={!canAdd}
              title={canAdd ? undefined : t.restricted}
              onClick={() => setFormOpen(true)}
              className={btnGold}
            >
              <Plus className="size-4" aria-hidden /> {t.addVehicle}
            </button>
          </div>
        </div>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="bg-[#0B4A36] text-[#F8F6EE]">
              {[
                t.plate,
                t.makeModel,
                t.chassis,
                t.insurance,
                t.inspection,
                t.registration,
                t.status,
                t.driver,
              ].map((h) => (
                <th key={h} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((v) => (
              <tr
                key={v.id}
                onClick={() => setSelectedId(v.id)}
                className="cursor-pointer border-t border-[#E1E8E4] hover:bg-[#EEF5F1]"
              >
                <td className="px-4 py-3 font-bold">
                  {lang === 'ar' ? v.plateAr : v.plateEn}
                  <span className="block text-xs font-normal text-[#6B7C74]">
                    {lang === 'ar' ? v.plateEn : v.plateAr}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {v.make} {v.model} {v.year}
                  <span className="block text-xs text-[#6B7C74]">
                    {lang === 'ar' ? v.colorAr : v.colorEn}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs" dir="ltr">
                  {v.chassisMasked}
                </td>
                <td className="px-4 py-3">
                  <RiskBadge days={v.insuranceExpiryInDays} lang={lang} />
                </td>
                <td className="px-4 py-3">
                  <RiskBadge days={v.inspectionExpiryInDays} lang={lang} />
                </td>
                <td className="px-4 py-3">
                  <RiskBadge days={v.registrationExpiryInDays} lang={lang} />
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                      v.status === 'assigned'
                        ? 'bg-emerald-100 text-emerald-900'
                        : v.status === 'available'
                          ? 'bg-[#EEF5F1] text-[#0B4A36] ring-1 ring-[#0B4A36]/20'
                          : v.status === 'in_maintenance'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {t.vehicleStatuses[v.status]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {v.driverId
                    ? driverName(drivers, v.driverId, lang)
                    : t.unassigned}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-8 text-center text-sm text-[#6B7C74]">
            {t.noResults}
          </p>
        )}
      </section>

      {selected && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-start gap-3">
              <Car className="size-9 text-[#0B4A36]" aria-hidden />
              <div className="flex-1">
                <h2 className="text-xl font-extrabold">
                  {lang === 'ar' ? selected.plateAr : selected.plateEn}
                </h2>
                <p className="text-sm text-[#6B7C74]">
                  {selected.make} {selected.model} {selected.year} ·{' '}
                  {lang === 'ar' ? selected.colorAr : selected.colorEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label={t.close}
                className="rounded-xl border border-[#E1E8E4] p-2 hover:bg-[#EEF5F1]"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
              {[
                [t.chassis, selected.chassisMasked],
                [t.engine, selected.engineMasked],
                [t.odometer, `${fmt(selected.odometerKm, lang)} ${t.km}`],
                [t.status, t.vehicleStatuses[selected.status]],
                [
                  t.driver,
                  selected.driverId
                    ? driverName(drivers, selected.driverId, lang)
                    : t.unassigned,
                ],
                [t.insurance, `${fmt(selected.insuranceExpiryInDays, lang)}`],
                [t.inspection, `${fmt(selected.inspectionExpiryInDays, lang)}`],
                [
                  t.registration,
                  `${fmt(selected.registrationExpiryInDays, lang)}`,
                ],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-[#EEF5F1] px-3 py-2">
                  <dt className="text-xs text-[#6B7C74]">{k}</dt>
                  <dd className="font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap items-end gap-2">
              <label className="text-sm">
                <span className="mb-1 block font-semibold text-[#0B4A36]">
                  {t.assignDriver}
                </span>
                <select
                  disabled={!canAssign}
                  value={selected.driverId ?? ''}
                  onChange={(e) =>
                    props.onAssignVehicle(selected.id, e.target.value || null)
                  }
                  className="rounded-xl border border-[#E1E8E4] bg-white px-2 py-2.5 text-sm outline-none disabled:opacity-40"
                >
                  <option value="">{t.unassigned}</option>
                  {drivers
                    .filter((d) => d.status === 'active')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {lang === 'ar' ? d.nameAr : d.nameEn} ({d.code})
                      </option>
                    ))}
                </select>
              </label>
              {selected.status !== 'in_maintenance' ? (
                <button
                  type="button"
                  disabled={!canAssign}
                  title={canAssign ? undefined : t.restricted}
                  onClick={() =>
                    props.onVehicleStatus(selected.id, 'in_maintenance')
                  }
                  className={btnEmerald}
                >
                  <Wrench className="size-4" aria-hidden /> {t.sendMaintenance}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canAssign}
                  title={canAssign ? undefined : t.restricted}
                  onClick={() =>
                    props.onVehicleStatus(selected.id, 'available')
                  }
                  className={btnEmerald}
                >
                  <Car className="size-4" aria-hidden /> {t.backAvailable}
                </button>
              )}
              {!canAssign && (
                <p className="text-xs text-[#6B7C74]">{t.readOnly}</p>
              )}
            </div>
            <h3 className="mt-5 font-bold text-[#0B4A36]">
              {t.assignmentHistory}
            </h3>
            <ul className="mt-2 space-y-2 text-sm">
              {selected.assignmentHistory.map((h, i) => (
                <li key={i} className="rounded-xl bg-[#EEF5F1] px-4 py-2.5">
                  {h.date} ·{' '}
                  {h.driverId
                    ? driverName(drivers, h.driverId, lang)
                    : t.unassigned}{' '}
                  · {lang === 'ar' ? h.noteAr : h.noteEn}
                </li>
              ))}
              {selected.assignmentHistory.length === 0 && (
                <li className="text-[#6B7C74]">{t.noResults}</li>
              )}
            </ul>
            <h3 className="mt-5 font-bold text-[#0B4A36]">
              {t.maintenanceHistory}
            </h3>
            <ul className="mt-2 space-y-2 text-sm">
              {(props.financeMaintenance ?? [])
                .filter((m) => m.vehicleId === selected.id)
                .map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap gap-2 rounded-xl bg-[#FEF8E6] px-4 py-2.5"
                  >
                    <span>
                      {m.completedDate ?? m.scheduledDate ?? m.reportedDate} ·{' '}
                      {lang === 'ar' ? m.descriptionAr : m.descriptionEn} ·{' '}
                      {m.status}
                    </span>
                    <span className="ms-auto font-bold">
                      {can(role, 'view_salary')
                        ? `${fmt(m.cost, lang)} ${L[lang].sar}`
                        : t.masked}
                    </span>
                  </li>
                ))}
              {selected.maintenance.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap gap-2 rounded-xl bg-[#EEF5F1] px-4 py-2.5"
                >
                  <span>
                    {m.date} · {lang === 'ar' ? m.issueAr : m.issueEn}
                  </span>
                  <span className="ms-auto font-bold">
                    {can(role, 'view_salary')
                      ? `${fmt(m.cost, lang)} ${L[lang].sar}`
                      : t.masked}
                  </span>
                </li>
              ))}
              {selected.maintenance.length === 0 &&
                !(props.financeMaintenance ?? []).some(
                  (m) => m.vehicleId === selected.id,
                ) && <li className="text-[#6B7C74]">{t.noResults}</li>}
            </ul>
            <h3 className="mt-5 font-bold text-[#0B4A36]">{t.fuelExpenses}</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {(props.financeExpenses ?? [])
                .filter(
                  (e) => e.vehicleId === selected.id && e.category === 'fuel',
                )
                .map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap gap-2 rounded-xl bg-[#FEF8E6] px-4 py-2.5"
                  >
                    <span>
                      {e.date} · {lang === 'ar' ? e.noteAr : e.noteEn} ·{' '}
                      {e.status}
                    </span>
                    <span className="ms-auto font-bold">
                      {can(role, 'view_salary')
                        ? `${fmt(e.amount, lang)} ${L[lang].sar}`
                        : t.masked}
                    </span>
                  </li>
                ))}
              {selected.fuelExpenses.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-wrap gap-2 rounded-xl bg-[#EEF5F1] px-4 py-2.5"
                >
                  <span>
                    {f.date} · {fmt(f.liters, lang)} L
                  </span>
                  <span className="ms-auto font-bold">
                    {can(role, 'view_salary')
                      ? `${fmt(f.amount, lang)} ${L[lang].sar}`
                      : t.masked}
                  </span>
                </li>
              ))}
              {selected.fuelExpenses.length === 0 &&
                !(props.financeExpenses ?? []).some(
                  (e) => e.vehicleId === selected.id && e.category === 'fuel',
                ) && <li className="text-[#6B7C74]">{t.noResults}</li>}
            </ul>
            <h3 className="mt-5 font-bold text-[#0B4A36]">
              {t.vehicleViolations}
            </h3>
            <ul className="mt-2 space-y-2 text-sm">
              {violations
                .filter((v) => v.driverId === selected.driverId)
                .map((v) => (
                  <li
                    key={v.id}
                    className="rounded-xl bg-[#EEF5F1] px-4 py-2.5"
                  >
                    {v.date} · {t.vioTypes[v.type]} · {t.vioStatuses[v.status]}
                  </li>
                ))}
              {violations.filter((v) => v.driverId === selected.driverId)
                .length === 0 && (
                <li className="text-[#6B7C74]">{t.noResults}</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {formOpen && (
        <VehicleForm props={props} onClose={() => setFormOpen(false)} />
      )}
    </>
  );
}

function VehicleForm({
  props,
  onClose,
}: {
  props: OpsProps;
  onClose: () => void;
}) {
  const t = P3[props.lang];
  const [form, setForm] = useState({
    plateAr: '',
    plateEn: '',
    make: '',
    model: '',
    year: '2024',
    colorEn: 'White',
    colorAr: 'أبيض',
  });
  const [error, setError] = useState('');
  const set =
    (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = () => {
    if (
      !form.plateAr.trim() ||
      !form.plateEn.trim() ||
      !form.make.trim() ||
      !form.model.trim()
    ) {
      setError(t.required);
      return;
    }
    const n = props.vehicles.length + 1;
    props.onAddVehicle({
      id: `veh-${Date.now()}`,
      plateAr: form.plateAr.trim(),
      plateEn: form.plateEn.trim(),
      make: form.make.trim(),
      model: form.model.trim(),
      year: Number(form.year) || 2024,
      colorAr: form.colorAr,
      colorEn: form.colorEn,
      chassisMasked: `DEMO••••••${2000 + n}`,
      engineMasked: `ENG••••${2000 + n}`,
      status: 'available',
      driverId: null,
      insuranceExpiryInDays: 365,
      inspectionExpiryInDays: 365,
      registrationExpiryInDays: 365,
      odometerKm: 0,
      assignmentHistory: [],
      maintenance: [],
      fuelExpenses: [],
    });
    onClose();
  };
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <h2 className="text-lg font-extrabold text-[#0B4A36]">
          {t.addVehicle}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {(
            [
              ['plateAr', t.plateAr],
              ['plateEn', t.plateEn],
              ['make', t.make],
              ['model', t.model],
              ['year', t.year],
              ['colorEn', t.color],
            ] as [keyof typeof form, string][]
          ).map(([k, label]) => (
            <label key={k} className="text-sm">
              <span className="mb-1 block font-semibold text-[#0B4A36]">
                {label} *
              </span>
              <input value={form[k]} onChange={set(k)} className={inputCls} />
            </label>
          ))}
        </div>
        {error && (
          <p className="mt-3 text-sm font-semibold text-red-700">{error}</p>
        )}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={submit} className={btnGold}>
            {t.save}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36]"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Attendance ─────────────────────────────────────────────────────── */

const ATT_COLORS: Record<AttendanceStatus, string> = {
  present: 'bg-[#0B4A36] text-[#F8F6EE]',
  late: 'bg-[#E8B04B] text-[#00261A]',
  absent: 'bg-red-100 text-red-900',
  sick_leave: 'bg-amber-100 text-amber-900',
  annual_leave: 'bg-[#D5E7DD] text-[#0B4A36]',
  holiday: 'bg-[#F1F5F2] text-[#6B7C74]',
};

export function AttendanceModule(props: OpsProps) {
  const { lang, role, drivers, attendance } = props;
  const t = P3[lang];
  const today = todayIso();
  const [date, setDate] = useState(today);
  const [heatDriver, setHeatDriver] = useState(drivers[0]?.id ?? '');
  const month = monthOf(date);
  const canEdit = role !== 'accountant'; // Supervisor limited-edit, Admin/GM full
  const limited = isLimited(role, 'bulk_export_drivers');

  const roster = drivers.map((d) => ({
    driver: d,
    record:
      attendance.find((r) => r.driverId === d.id && r.date === date) ?? null,
  }));
  const countStatus = (s: AttendanceStatus) =>
    roster.filter((r) => r.record?.status === s).length;
  const cells = attendanceHeatmap(attendance, heatDriver, month);

  const change = (
    driver: DemoDriver,
    status: AttendanceStatus,
    unexcused: boolean,
  ) => {
    props.onAttendanceChange({
      id: `att-${driver.id}-${date}`,
      driverId: driver.id,
      date,
      status,
      checkIn:
        status === 'present' ? '07:55' : status === 'late' ? '08:45' : null,
      checkOut: status === 'present' || status === 'late' ? '18:05' : null,
      unexcused: status === 'absent' ? unexcused : false,
    });
  };

  return (
    <>
      <Kpis
        items={[
          { label: t.presentToday, value: fmt(countStatus('present'), lang) },
          { label: t.lateToday, value: fmt(countStatus('late'), lang) },
          {
            label: t.absentToday,
            value: fmt(countStatus('absent'), lang),
            danger: countStatus('absent') > 0,
          },
          {
            label: t.onLeaveToday,
            value: fmt(
              countStatus('annual_leave') + countStatus('sick_leave'),
              lang,
            ),
          },
          {
            label: t.rate,
            value: `${fmt(drivers.length ? Math.round(((countStatus('present') + countStatus('late')) / drivers.length) * 100) : 0, lang)}%`,
          },
        ]}
      />
      <section className="vn-no-print mb-4 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <CalendarCheck className="size-5 text-[#0B4A36]" aria-hidden />
            <span className="font-semibold text-[#0B4A36]">{t.date}</span>
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value || today)}
              className="rounded-xl border border-[#E1E8E4] bg-white px-2 py-2.5 text-sm outline-none focus:border-[#E8B04B]"
            />
          </label>
          <div className="ms-auto">
            <ExportButton
              props={props}
              module="attendance"
              onClick={() => {
                const rows = attendance.filter((r) => r.date.startsWith(month));
                props.onExport('attendance', rows.length);
                downloadCsv(
                  'vivantia-nova-attendance-demo.csv',
                  [
                    'date',
                    'driver_code',
                    'driver_en',
                    'status',
                    ...(limited ? [] : ['check_in', 'check_out', 'unexcused']),
                  ],
                  rows.map((r) => {
                    const d = drivers.find((x) => x.id === r.driverId);
                    return [
                      r.date,
                      d?.code ?? r.driverId,
                      d?.nameEn ?? '',
                      r.status,
                      ...(limited
                        ? []
                        : [
                            r.checkIn ?? '',
                            r.checkOut ?? '',
                            r.unexcused ? 'yes' : 'no',
                          ]),
                    ];
                  }),
                );
              }}
            />
          </div>
        </div>
        <p className="mt-3 text-xs text-[#6B7C74]">
          {t.absenceNote}
          {!canEdit && ` ${t.readOnly}`}
        </p>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="bg-[#0B4A36] text-[#F8F6EE]">
              {[
                t.driver,
                t.status,
                t.checkIn,
                t.checkOut,
                t.unexcused,
                t.mark,
              ].map((h) => (
                <th key={h} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roster.map(({ driver, record }) => (
              <tr
                key={driver.id}
                className="border-t border-[#E1E8E4] hover:bg-[#EEF5F1]"
              >
                <td className="px-4 py-3 font-bold">
                  {lang === 'ar' ? driver.nameAr : driver.nameEn}
                  <span className="block text-xs font-normal text-[#6B7C74]">
                    {driver.code}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {record ? (
                    <span
                      className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${ATT_COLORS[record.status]}`}
                    >
                      {t.attStatuses[record.status]}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-4 py-3" dir="ltr">
                  {record?.checkIn ?? '—'}
                </td>
                <td className="px-4 py-3" dir="ltr">
                  {record?.checkOut ?? '—'}
                </td>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    disabled={!canEdit || record?.status !== 'absent'}
                    checked={Boolean(record?.unexcused)}
                    aria-label={t.unexcused}
                    onChange={(e) =>
                      record && change(driver, 'absent', e.target.checked)
                    }
                    className="size-4 accent-[#0B4A36]"
                  />
                </td>
                <td className="px-4 py-3">
                  <select
                    disabled={!canEdit}
                    value={record?.status ?? 'present'}
                    aria-label={`${t.mark} ${driver.code}`}
                    onChange={(e) =>
                      change(
                        driver,
                        e.target.value as AttendanceStatus,
                        Boolean(record?.unexcused),
                      )
                    }
                    className="rounded-xl border border-[#E1E8E4] bg-white px-2 py-2 text-sm outline-none disabled:opacity-40"
                  >
                    {(Object.keys(t.attStatuses) as AttendanceStatus[]).map(
                      (s) => (
                        <option key={s} value={s}>
                          {t.attStatuses[s]}
                        </option>
                      ),
                    )}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
          <h2 className="font-extrabold text-[#0B4A36]">
            {t.monthlySummary} · {month}
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="text-start text-xs text-[#6B7C74]">
                  {[
                    t.driver,
                    t.presentDays,
                    t.absences,
                    t.lateCount,
                    t.rate,
                  ].map((h) => (
                    <th key={h} className="px-2 py-2 text-start font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => {
                  const s = summarizeAttendance(attendance, d.id, month);
                  return (
                    <tr key={d.id} className="border-t border-[#E1E8E4]">
                      <td className="px-2 py-2 font-semibold">
                        {lang === 'ar' ? d.nameAr : d.nameEn}
                      </td>
                      <td className="px-2 py-2">
                        {fmt(s.present + s.late, lang)}
                      </td>
                      <td className="px-2 py-2">{fmt(s.absent, lang)}</td>
                      <td className="px-2 py-2">{fmt(s.late, lang)}</td>
                      <td className="px-2 py-2 font-bold text-[#0B4A36]">
                        {fmt(s.rate, lang)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-extrabold text-[#0B4A36]">
              {t.heatmap} · {month}
            </h2>
            <select
              value={heatDriver}
              onChange={(e) => setHeatDriver(e.target.value)}
              aria-label={t.selectDriver}
              className="ms-auto rounded-xl border border-[#E1E8E4] bg-white px-2 py-2 text-sm outline-none"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ar' ? d.nameAr : d.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div
            className="mt-3 grid max-w-md grid-cols-7 gap-1.5"
            dir="ltr"
            data-testid="attendance-heatmap"
          >
            {cells.map((c, i) => (
              <span
                key={i}
                title={c ? t.attStatuses[c] : ''}
                className={`flex aspect-square items-center justify-center rounded-lg text-[11px] font-bold ${
                  c
                    ? ATT_COLORS[c]
                    : 'bg-white text-[#6B7C74] ring-1 ring-[#E1E8E4]'
                }`}
              >
                {i + 1}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {(Object.keys(t.attStatuses) as AttendanceStatus[]).map((s) => (
              <span
                key={s}
                className={`rounded-full px-2.5 py-1 font-bold ${ATT_COLORS[s]}`}
              >
                {t.attStatuses[s]}
              </span>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

/* ── Violations ─────────────────────────────────────────────────────── */

export function ViolationsModule(props: OpsProps) {
  const { lang, role, drivers, violations } = props;
  const t = P3[lang];
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | ViolationType>('all');
  const [status, setStatus] = useState<'all' | ViolationRecord['status']>(
    'all',
  );
  const [driverId, setDriverId] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const canAdd = can(role, 'add_violations');
  const canApprove = can(role, 'approve_deductions');
  const seeSalary = can(role, 'view_salary');
  const limited = isLimited(role, 'bulk_export_drivers');
  const money = (n: number) =>
    seeSalary ? `${fmt(n, lang)} ${L[lang].sar}` : t.masked;

  const filtered = useMemo(
    () =>
      violations
        .filter((v) => {
          if (type !== 'all' && v.type !== type) return false;
          if (status !== 'all' && v.status !== status) return false;
          if (driverId !== 'all' && v.driverId !== driverId) return false;
          const q = query.trim().toLowerCase();
          if (!q) return true;
          return [
            driverName(drivers, v.driverId, 'en'),
            driverName(drivers, v.driverId, 'ar'),
            v.noteEn,
            v.noteAr,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q);
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [violations, type, status, driverId, query, drivers],
  );

  return (
    <>
      <Kpis
        items={[
          { label: t.totalViolations, value: fmt(violations.length, lang) },
          {
            label: t.pending,
            value: fmt(
              violations.filter((v) => v.status === 'pending').length,
              lang,
            ),
            danger: true,
          },
          {
            label: t.approved,
            value: fmt(
              violations.filter((v) => v.status === 'approved').length,
              lang,
            ),
          },
          {
            label: t.applied,
            value: fmt(
              violations.filter((v) => v.status === 'applied').length,
              lang,
            ),
          },
          {
            label: t.pendingAmount,
            value: money(
              violations
                .filter((v) => v.status === 'pending')
                .reduce((s, v) => s + v.amount, 0),
            ),
          },
        ]}
      />
      <section className="vn-no-print mb-4 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchViolation}
              className="w-full rounded-xl border border-[#E1E8E4] bg-[#F1F5F2] py-2.5 pe-3 ps-9 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
            />
          </label>
          <Select
            label={t.type}
            value={type}
            onChange={(v) => setType(v as typeof type)}
            options={[['all', t.all], ...Object.entries(t.vioTypes)]}
          />
          <Select
            label={t.status}
            value={status}
            onChange={(v) => setStatus(v as typeof status)}
            options={[['all', t.all], ...Object.entries(t.vioStatuses)]}
          />
          <Select
            label={t.driver}
            value={driverId}
            onChange={setDriverId}
            options={[
              ['all', t.all],
              ...drivers.map(
                (d) =>
                  [d.id, lang === 'ar' ? d.nameAr : d.nameEn] as [
                    string,
                    string,
                  ],
              ),
            ]}
          />
          <div className="ms-auto flex gap-2">
            <ExportButton
              props={props}
              module="violations"
              onClick={() => {
                props.onExport('violations', filtered.length);
                downloadCsv(
                  'vivantia-nova-violations-demo.csv',
                  [
                    'date',
                    'driver_en',
                    'type',
                    'source',
                    'status',
                    'warning_level',
                    ...(limited || !seeSalary ? [] : ['amount_sar']),
                  ],
                  filtered.map((v) => [
                    v.date,
                    driverName(drivers, v.driverId, 'en'),
                    v.type,
                    v.source,
                    v.status,
                    warningLevelFor(violations, v.driverId, v.date),
                    ...(limited || !seeSalary ? [] : [v.amount]),
                  ]),
                );
              }}
            />
            <button
              type="button"
              disabled={!canAdd}
              title={canAdd ? undefined : t.restricted}
              onClick={() => setFormOpen(true)}
              className={btnGold}
            >
              <ShieldAlert className="size-4" aria-hidden /> {t.addViolation}
            </button>
          </div>
        </div>
        {!canAdd && (
          <p className="mt-2 text-xs text-[#6B7C74]">{t.addRestricted}</p>
        )}
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm">
        <table className="w-full min-w-[920px] text-sm">
          <thead>
            <tr className="bg-[#0B4A36] text-[#F8F6EE]">
              {[
                t.date,
                t.driver,
                t.type,
                t.source,
                t.amount,
                t.warning,
                t.status,
                t.payrollImpact,
              ].map((h) => (
                <th key={h} className="px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((v) => {
              const level = warningLevelFor(violations, v.driverId, v.date);
              return (
                <tr
                  key={v.id}
                  className="border-t border-[#E1E8E4] hover:bg-[#EEF5F1]"
                >
                  <td className="whitespace-nowrap px-4 py-3">{v.date}</td>
                  <td className="px-4 py-3 font-bold">
                    {driverName(drivers, v.driverId, lang)}
                    <span className="block text-xs font-normal text-[#6B7C74]">
                      {lang === 'ar' ? v.noteAr : v.noteEn}
                    </span>
                  </td>
                  <td className="px-4 py-3">{t.vioTypes[v.type]}</td>
                  <td className="px-4 py-3">{t.vioSources[v.source]}</td>
                  <td className="px-4 py-3 font-bold text-[#0B4A36]">
                    {money(v.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                        level === 1
                          ? 'bg-amber-100 text-amber-900'
                          : level === 2
                            ? 'bg-orange-200 text-orange-950'
                            : 'bg-red-100 text-red-900'
                      }`}
                    >
                      {t.warningLevels[level - 1]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                        v.status === 'pending'
                          ? 'bg-amber-100 text-amber-900'
                          : v.status === 'rejected'
                            ? 'bg-gray-200 text-gray-700'
                            : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {t.vioStatuses[v.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {v.status === 'pending' ? (
                      <span className="flex gap-2">
                        <button
                          type="button"
                          disabled={!canApprove}
                          title={canApprove ? undefined : t.restricted}
                          onClick={() => props.onViolationDecision(v.id, true)}
                          className="rounded-xl bg-[#0B4A36] px-3 py-1.5 text-xs font-bold text-[#F8F6EE] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t.approve}
                        </button>
                        <button
                          type="button"
                          disabled={!canApprove}
                          title={canApprove ? undefined : t.restricted}
                          onClick={() => props.onViolationDecision(v.id, false)}
                          className="rounded-xl border border-red-700 bg-white px-3 py-1.5 text-xs font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t.reject}
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-[#6B7C74]">
                        {v.status === 'rejected' ? '—' : money(v.amount)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-8 text-center text-sm text-[#6B7C74]">
            {t.noResults}
          </p>
        )}
      </section>

      {formOpen && (
        <ViolationForm props={props} onClose={() => setFormOpen(false)} />
      )}
    </>
  );
}

function ViolationForm({
  props,
  onClose,
}: {
  props: OpsProps;
  onClose: () => void;
}) {
  const t = P3[props.lang];
  const [driverId, setDriverId] = useState(props.drivers[0]?.id ?? '');
  const [type, setType] = useState<ViolationType>('traffic');
  const [source, setSource] = useState<ViolationSource>('manual');
  const [amount, setAmount] = useState('150');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const submit = () => {
    if (!driverId || !date || Number(amount) < 0 || amount === '') {
      setError(t.required);
      return;
    }
    props.onAddViolation({
      id: `vio-${Date.now()}`,
      driverId,
      date,
      type,
      source,
      amount: Number(amount) || 0,
      status: 'pending',
      noteAr: note.trim() || `${t.vioTypes[type]} (تجريبية)`,
      noteEn: note.trim() || `${P3.en.vioTypes[type]} (demo)`,
    });
    onClose();
  };
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <h2 className="text-lg font-extrabold text-[#0B4A36]">
          {t.addViolation}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="col-span-2 text-sm">
            <span className="mb-1 block font-semibold text-[#0B4A36]">
              {t.driver} *
            </span>
            <select
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
              className={inputCls}
            >
              {props.drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {props.lang === 'ar' ? d.nameAr : d.nameEn} ({d.code})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-[#0B4A36]">
              {t.type}
            </span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ViolationType)}
              className={inputCls}
            >
              {(Object.keys(t.vioTypes) as ViolationType[]).map((k) => (
                <option key={k} value={k}>
                  {t.vioTypes[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-[#0B4A36]">
              {t.source}
            </span>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as ViolationSource)}
              className={inputCls}
            >
              {(Object.keys(t.vioSources) as ViolationSource[]).map((k) => (
                <option key={k} value={k}>
                  {t.vioSources[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-[#0B4A36]">
              {t.amount} ({L[props.lang].sar}) *
            </span>
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-[#0B4A36]">
              {t.date} *
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="col-span-2 text-sm">
            <span className="mb-1 block font-semibold text-[#0B4A36]">
              {t.note}
            </span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>
        {error && (
          <p className="mt-3 text-sm font-semibold text-red-700">{error}</p>
        )}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={submit} className={btnGold}>
            {t.save}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36]"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * DEMO DATA — بيانات تجريبية
 * Every driver below is fictional, invented for Phase 1 UI review.
 * No real person, iqama, phone, plate or payroll record is represented.
 * Iqama numbers are masked at rest (never store full numbers in demo data).
 * Expiry fields are day-offsets from "today" so risk badges stay meaningful
 * whenever the demo is opened.
 */
import type {
  DriverCategory,
  FreelancerRule,
  PayrollDeduction,
} from './payroll-engine';
import { DEFAULT_FREELANCER_RULE } from './payroll-engine';

export type Platform = 'hungerstation' | 'jahez' | 'keeta' | 'ninja';
export type DriverStatus =
  | 'active'
  | 'suspended'
  | 'on_leave'
  | 'inactive'
  | 'archived';

export interface DemoViolation {
  id: string;
  date: string;
  typeAr: string;
  typeEn: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
}

export interface DemoDocument {
  id: string;
  nameAr: string;
  nameEn: string;
  status: 'valid' | 'expiring' | 'expired' | 'missing';
  expiryInDays: number | null;
}

export interface DemoTimelineEvent {
  id: string;
  date: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}

export interface DemoDriver {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  category: DriverCategory;
  platform: Platform;
  status: DriverStatus;
  phone: string;
  nationalityAr: string;
  nationalityEn: string;
  cityAr: string;
  cityEn: string;
  joinDate: string;
  supervisorAr: string;
  supervisorEn: string;
  iqamaMasked: string;
  iqamaExpiryInDays: number;
  licenseExpiryInDays: number;
  contractExpiryInDays: number;
  vehiclePlate: string | null;
  vehicleModel: string | null;
  ordersThisMonth: number;
  activeDays: number;
  attendanceRate: number; // 0-100
  openTasks: number;
  freelancerRule?: FreelancerRule;
  deductions: PayrollDeduction[];
  violations: DemoViolation[];
  documents: DemoDocument[];
  timeline: DemoTimelineEvent[];
  payrollHistory: {
    period: string;
    orders: number;
    net: number;
    status: 'paid' | 'approved' | 'calculated';
  }[];
}

const docs = (
  iqama: number,
  license: number,
  contract: number,
  health: number | null,
): DemoDocument[] => [
  {
    id: 'iqama',
    nameAr: 'الإقامة',
    nameEn: 'Iqama',
    status: iqama < 0 ? 'expired' : iqama <= 30 ? 'expiring' : 'valid',
    expiryInDays: iqama,
  },
  {
    id: 'license',
    nameAr: 'رخصة القيادة',
    nameEn: 'Driving licence',
    status: license < 0 ? 'expired' : license <= 30 ? 'expiring' : 'valid',
    expiryInDays: license,
  },
  {
    id: 'contract',
    nameAr: 'عقد العمل',
    nameEn: 'Employment contract',
    status: contract < 0 ? 'expired' : contract <= 30 ? 'expiring' : 'valid',
    expiryInDays: contract,
  },
  {
    id: 'health',
    nameAr: 'البطاقة الصحية',
    nameEn: 'Health card',
    status: health === null ? 'missing' : health <= 30 ? 'expiring' : 'valid',
    expiryInDays: health,
  },
];

const tl = (
  joined: string,
  extra: DemoTimelineEvent[] = [],
): DemoTimelineEvent[] => [
  ...extra,
  {
    id: 'joined',
    date: joined,
    titleAr: 'انضم إلى فيفانتيا نوفا',
    titleEn: 'Joined Vivantia Nova',
    detailAr: 'تم إنشاء ملف السائق (بيانات تجريبية)',
    detailEn: 'Driver record created (demo data)',
  },
];

export const DEMO_DRIVERS: DemoDriver[] = [
  {
    id: 'drv-001',
    code: 'VN-DRV-001',
    nameAr: 'أحمد الشمري (تجريبي)',
    nameEn: 'Ahmed Alshammari (Demo)',
    category: 'sponsored_t1',
    platform: 'hungerstation',
    status: 'active',
    phone: '+966 5X XXX 0101',
    nationalityAr: 'سعودي',
    nationalityEn: 'Saudi',
    cityAr: 'بريدة',
    cityEn: 'Buraydah',
    joinDate: '2025-03-02',
    supervisorAr: 'مشرف العمليات أ',
    supervisorEn: 'Ops Supervisor A',
    iqamaMasked: '2••••••101',
    iqamaExpiryInDays: 214,
    licenseExpiryInDays: 402,
    contractExpiryInDays: 96,
    vehiclePlate: 'ق ص م ١٢٣٤',
    vehicleModel: 'Toyota Yaris 2023',
    ordersThisMonth: 512,
    activeDays: 24,
    attendanceRate: 96,
    openTasks: 1,
    deductions: [
      {
        id: 'd-001-a',
        source: 'violations',
        amount: 150,
        reason: 'Approved traffic violation (demo)',
        status: 'approved',
      },
    ],
    violations: [
      {
        id: 'v-001',
        date: '2026-12-10',
        typeAr: 'مخالفة سرعة (تجريبية)',
        typeEn: 'Speeding (demo)',
        amount: 150,
        status: 'approved',
      },
    ],
    documents: docs(214, 402, 96, 180),
    timeline: tl('2025-03-02', [
      {
        id: 't-001',
        date: '2026-12-01',
        titleAr: 'تحديث المنصة',
        titleEn: 'Platform updated',
        detailAr: 'هنقرستيشن — بريدة',
        detailEn: 'Hungerstation — Buraydah',
      },
    ]),
    payrollHistory: [
      { period: '2026-11', orders: 498, net: 2432, status: 'paid' },
      { period: '2026-10', orders: 461, net: 2099, status: 'paid' },
    ],
  },
  {
    id: 'drv-002',
    code: 'VN-DRV-002',
    nameAr: 'محمد خان (تجريبي)',
    nameEn: 'Mohammad Khan (Demo)',
    category: 'sponsored_t1',
    platform: 'jahez',
    status: 'active',
    phone: '+966 5X XXX 0102',
    nationalityAr: 'باكستاني',
    nationalityEn: 'Pakistani',
    cityAr: 'بريدة',
    cityEn: 'Buraydah',
    joinDate: '2025-06-15',
    supervisorAr: 'مشرف العمليات أ',
    supervisorEn: 'Ops Supervisor A',
    iqamaMasked: '2••••••102',
    iqamaExpiryInDays: 18,
    licenseExpiryInDays: 140,
    contractExpiryInDays: 210,
    vehiclePlate: 'ق ص م ٢٣٤٥',
    vehicleModel: 'Hyundai Accent 2022',
    ordersThisMonth: 398,
    activeDays: 22,
    attendanceRate: 88,
    openTasks: 2,
    deductions: [
      {
        id: 'd-002-a',
        source: 'advance',
        amount: 200,
        reason: 'Approved advance recovery (demo)',
        status: 'approved',
      },
      {
        id: 'd-002-b',
        source: 'violations',
        amount: 300,
        reason: 'Pending violation review (demo)',
        status: 'pending',
      },
    ],
    violations: [
      {
        id: 'v-002',
        date: '2026-12-18',
        typeAr: 'مخالفة وقوف (تجريبية)',
        typeEn: 'Parking violation (demo)',
        amount: 300,
        status: 'pending',
      },
    ],
    documents: docs(18, 140, 210, 90),
    timeline: tl('2025-06-15'),
    payrollHistory: [
      { period: '2026-11', orders: 433, net: 1881, status: 'paid' },
    ],
  },
  {
    id: 'drv-003',
    code: 'VN-DRV-003',
    nameAr: 'خالد العنزي (تجريبي)',
    nameEn: 'Khalid Alenezi (Demo)',
    category: 'sponsored_t2',
    platform: 'keeta',
    status: 'active',
    phone: '+966 5X XXX 0103',
    nationalityAr: 'سعودي',
    nationalityEn: 'Saudi',
    cityAr: 'عنيزة',
    cityEn: 'Unaizah',
    joinDate: '2024-11-20',
    supervisorAr: 'مشرف العمليات ب',
    supervisorEn: 'Ops Supervisor B',
    iqamaMasked: '2••••••103',
    iqamaExpiryInDays: 320,
    licenseExpiryInDays: 26,
    contractExpiryInDays: 150,
    vehiclePlate: 'ق ص م ٣٤٥٦',
    vehicleModel: 'Kia Rio 2023',
    ordersThisMonth: 445,
    activeDays: 25,
    attendanceRate: 98,
    openTasks: 0,
    deductions: [],
    violations: [],
    documents: docs(320, 26, 150, 240),
    timeline: tl('2024-11-20'),
    payrollHistory: [
      { period: '2026-11', orders: 452, net: 3200, status: 'paid' },
      { period: '2026-10', orders: 418, net: 3200, status: 'paid' },
    ],
  },
  {
    id: 'drv-004',
    code: 'VN-DRV-004',
    nameAr: 'راجيش كومار (تجريبي)',
    nameEn: 'Rajesh Kumar (Demo)',
    category: 'sponsored_t2',
    platform: 'ninja',
    status: 'active',
    phone: '+966 5X XXX 0104',
    nationalityAr: 'هندي',
    nationalityEn: 'Indian',
    cityAr: 'بريدة',
    cityEn: 'Buraydah',
    joinDate: '2025-01-12',
    supervisorAr: 'مشرف العمليات ب',
    supervisorEn: 'Ops Supervisor B',
    iqamaMasked: '2••••••104',
    iqamaExpiryInDays: 75,
    licenseExpiryInDays: 190,
    contractExpiryInDays: 44,
    vehiclePlate: 'ق ص م ٤٥٦٧',
    vehicleModel: 'Nissan Sunny 2021',
    ordersThisMonth: 362,
    activeDays: 21,
    attendanceRate: 84,
    openTasks: 3,
    deductions: [
      {
        id: 'd-004-a',
        source: 'maintenance',
        amount: 120,
        reason: 'Approved maintenance chargeback (demo)',
        status: 'approved',
      },
    ],
    violations: [],
    documents: docs(75, 190, 44, 60),
    timeline: tl('2025-01-12'),
    payrollHistory: [
      { period: '2026-11', orders: 405, net: 3200, status: 'paid' },
    ],
  },
  {
    id: 'drv-005',
    code: 'VN-DRV-005',
    nameAr: 'سارة الحربي (تجريبي)',
    nameEn: 'Sara Alharbi (Demo)',
    category: 'freelancer',
    platform: 'hungerstation',
    status: 'active',
    phone: '+966 5X XXX 0105',
    nationalityAr: 'سعودية',
    nationalityEn: 'Saudi',
    cityAr: 'الرس',
    cityEn: 'Ar Rass',
    joinDate: '2025-09-01',
    supervisorAr: 'مشرف العمليات أ',
    supervisorEn: 'Ops Supervisor A',
    iqamaMasked: '2••••••105',
    iqamaExpiryInDays: 500,
    licenseExpiryInDays: 600,
    contractExpiryInDays: 120,
    vehiclePlate: 'ق ص م ٥٦٧٨',
    vehicleModel: 'Own vehicle (demo)',
    ordersThisMonth: 430,
    activeDays: 20,
    attendanceRate: 92,
    openTasks: 1,
    freelancerRule: { ...DEFAULT_FREELANCER_RULE },
    deductions: [
      {
        id: 'd-005-a',
        source: 'maintenance',
        amount: 250,
        reason: 'Maintenance — not applied per freelancer rule (demo)',
        status: 'approved',
      },
    ],
    violations: [],
    documents: docs(500, 600, 120, 300),
    timeline: tl('2025-09-01'),
    payrollHistory: [
      { period: '2026-11', orders: 410, net: 3200, status: 'paid' },
    ],
  },
  {
    id: 'drv-006',
    code: 'VN-DRV-006',
    nameAr: 'عمر فاروق (تجريبي)',
    nameEn: 'Omar Farouk (Demo)',
    category: 'freelancer',
    platform: 'jahez',
    status: 'on_leave',
    phone: '+966 5X XXX 0106',
    nationalityAr: 'مصري',
    nationalityEn: 'Egyptian',
    cityAr: 'بريدة',
    cityEn: 'Buraydah',
    joinDate: '2025-04-08',
    supervisorAr: 'مشرف العمليات ب',
    supervisorEn: 'Ops Supervisor B',
    iqamaMasked: '2••••••106',
    iqamaExpiryInDays: 9,
    licenseExpiryInDays: -5,
    contractExpiryInDays: 30,
    vehiclePlate: null,
    vehicleModel: null,
    ordersThisMonth: 120,
    activeDays: 8,
    attendanceRate: 62,
    openTasks: 4,
    freelancerRule: {
      ...DEFAULT_FREELANCER_RULE,
      payType: 'per_order',
      baseAmount: 0,
      perOrderRate: 11,
      targetOrders: 0,
      extraOrderRate: 0,
    },
    deductions: [],
    violations: [
      {
        id: 'v-006',
        date: '2026-11-28',
        typeAr: 'تأخر متكرر (تجريبي)',
        typeEn: 'Repeated lateness (demo)',
        amount: 0,
        status: 'approved',
      },
    ],
    documents: docs(9, -5, 30, null),
    timeline: tl('2025-04-08', [
      {
        id: 't-006',
        date: '2026-12-20',
        titleAr: 'إجازة',
        titleEn: 'On leave',
        detailAr: 'حالة تجريبية',
        detailEn: 'Demo status',
      },
    ]),
    payrollHistory: [
      { period: '2026-11', orders: 380, net: 4180, status: 'paid' },
    ],
  },
  {
    id: 'drv-007',
    code: 'VN-DRV-007',
    nameAr: 'يوسف إبراهيم (تجريبي)',
    nameEn: 'Yousef Ibrahim (Demo)',
    category: 'sponsored_t1',
    platform: 'keeta',
    status: 'suspended',
    phone: '+966 5X XXX 0107',
    nationalityAr: 'سوداني',
    nationalityEn: 'Sudanese',
    cityAr: 'عنيزة',
    cityEn: 'Unaizah',
    joinDate: '2024-08-19',
    supervisorAr: 'مشرف العمليات أ',
    supervisorEn: 'Ops Supervisor A',
    iqamaMasked: '2••••••107',
    iqamaExpiryInDays: 160,
    licenseExpiryInDays: 88,
    contractExpiryInDays: 15,
    vehiclePlate: 'ق ص م ٦٧٨٩',
    vehicleModel: 'Toyota Corolla 2022',
    ordersThisMonth: 0,
    activeDays: 0,
    attendanceRate: 0,
    openTasks: 2,
    deductions: [
      {
        id: 'd-007-a',
        source: 'penalties',
        amount: 500,
        reason: 'Approved penalty (demo)',
        status: 'approved',
      },
    ],
    violations: [
      {
        id: 'v-007',
        date: '2026-12-05',
        typeAr: 'مخالفة تشغيلية (تجريبية)',
        typeEn: 'Operational violation (demo)',
        amount: 500,
        status: 'approved',
      },
    ],
    documents: docs(160, 88, 15, 45),
    timeline: tl('2024-08-19'),
    payrollHistory: [
      { period: '2026-11', orders: 470, net: 2180, status: 'paid' },
    ],
  },
  {
    id: 'drv-008',
    code: 'VN-DRV-008',
    nameAr: 'فيصل القحطاني (تجريبي)',
    nameEn: 'Faisal Alqahtani (Demo)',
    category: 'sponsored_t2',
    platform: 'ninja',
    status: 'active',
    phone: '+966 5X XXX 0108',
    nationalityAr: 'سعودي',
    nationalityEn: 'Saudi',
    cityAr: 'بريدة',
    cityEn: 'Buraydah',
    joinDate: '2026-01-05',
    supervisorAr: 'مشرف العمليات ب',
    supervisorEn: 'Ops Supervisor B',
    iqamaMasked: '2••••••108',
    iqamaExpiryInDays: 640,
    licenseExpiryInDays: 720,
    contractExpiryInDays: 340,
    vehiclePlate: 'ق ص م ٧٨٩٠',
    vehicleModel: 'Hyundai Elantra 2024',
    ordersThisMonth: 400,
    activeDays: 23,
    attendanceRate: 94,
    openTasks: 0,
    deductions: [],
    violations: [],
    documents: docs(640, 720, 340, 400),
    timeline: tl('2026-01-05'),
    payrollHistory: [],
  },
];

export function expiryDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

export type RiskLevel = 'ok' | 'warning' | 'critical' | 'expired';

export function expiryRisk(days: number): RiskLevel {
  if (days < 0) return 'expired';
  if (days <= 15) return 'critical';
  if (days <= 30) return 'warning';
  return 'ok';
}

/* ── Phase 2 extended demo extras ─────────────────────────────────────
 * Derived deterministically from the driver record so wizard-created
 * drivers also get complete tabs. All values fictional; the "full" iqama
 * and IBAN are sequential demo numbers (…0101, …0102) that exist ONLY so
 * RBAC masking can be demonstrated — never real identifiers. */

export interface DemoExpense {
  id: string;
  date: string;
  typeAr: string;
  typeEn: string;
  amount: number;
  status: 'approved' | 'pending' | 'paid';
}

export interface DemoMaintenance {
  id: string;
  date: string;
  issueAr: string;
  issueEn: string;
  cost: number;
  driverCaused: boolean;
  status: 'open' | 'closed';
  lostDays: number;
}

export interface DemoNote {
  id: string;
  authorAr: string;
  authorEn: string;
  date: string;
  textAr: string;
  textEn: string;
  pinned: boolean;
  visibility: 'shared' | 'private';
}

export interface DemoTask {
  id: string;
  titleAr: string;
  titleEn: string;
  due: string;
  done: boolean;
}

export interface DriverExtras {
  iqamaFullDemo: string;
  ibanDemo: string;
  bankAr: string;
  bankEn: string;
  email: string;
  secondaryPhone: string;
  addressAr: string;
  addressEn: string;
  emergency: { nameAr: string; nameEn: string; phone: string } | null;
  shiftAr: string;
  shiftEn: string;
  zoneAr: string;
  zoneEn: string;
  leaveBalanceDays: number;
  probationAr: string;
  probationEn: string;
  training: { nameAr: string; nameEn: string; date: string }[];
  expenses: DemoExpense[];
  maintenance: DemoMaintenance[];
  notes: DemoNote[];
  tasks: DemoTask[];
  /** Monthly trend, oldest → newest (demo). */
  trend: {
    period: string;
    orders: number;
    attendance: number;
    violations: number;
    penalties: number;
  }[];
}

export function driverExtras(d: DemoDriver): DriverExtras {
  const n = Number(d.code.slice(-3)) || 0;
  const suffix = String(100 + n);
  const advances = d.deductions
    .filter((x) => x.source === 'advance')
    .map<DemoExpense>((x) => ({
      id: `exp-${x.id}`,
      date: '2026-12-05',
      typeAr: 'سلفة (تجريبية)',
      typeEn: 'Advance / salaf (demo)',
      amount: x.amount,
      status: 'approved',
    }));
  const maintenance: DemoMaintenance[] = d.deductions
    .filter((x) => x.source === 'maintenance')
    .map((x) => ({
      id: `mnt-${x.id}`,
      date: '2026-12-08',
      issueAr: 'إصلاح بسبب السائق (تجريبي)',
      issueEn: 'Driver-caused repair (demo)',
      cost: x.amount,
      driverCaused: true,
      status: 'closed',
      lostDays: 1,
    }));
  if (d.vehiclePlate && d.attendanceRate < 90) {
    maintenance.push({
      id: `mnt-${d.id}-svc`,
      date: '2026-11-22',
      issueAr: 'صيانة دورية (تجريبية)',
      issueEn: 'Periodic service (demo)',
      cost: 450,
      driverCaused: false,
      status: 'closed',
      lostDays: 1,
    });
  }
  const baseOrders = Math.max(0, d.ordersThisMonth);
  const trend = [-3, -2, -1, 0].map((offset, i) => {
    const hist = d.payrollHistory[d.payrollHistory.length - 1 - (2 - i)];
    const orders =
      offset === 0
        ? baseOrders
        : (hist?.orders ?? Math.round(baseOrders * (0.82 + i * 0.06)));
    return {
      period: `2026-${String(12 + offset).padStart(2, '0')}`,
      orders,
      attendance: Math.min(
        100,
        Math.max(0, d.attendanceRate + (offset === 0 ? 0 : offset * 2)),
      ),
      violations: offset === 0 ? d.violations.length : i === 1 ? 1 : 0,
      penalties:
        offset === 0
          ? d.violations.reduce((s, v) => s + v.amount, 0)
          : i === 1
            ? 150
            : 0,
    };
  });
  return {
    iqamaFullDemo: `2000000${suffix}`,
    ibanDemo: `SA00 0000 0000 0000 0000 0${suffix}`,
    bankAr: 'بنك تجريبي',
    bankEn: 'Demo Bank',
    email: `driver${n}@example.invalid`,
    secondaryPhone: `+966 5X XXX 02${String(n).padStart(2, '0')}`,
    addressAr: `${d.cityAr} — حي تجريبي`,
    addressEn: `${d.cityEn} — Demo district`,
    emergency:
      d.openTasks >= 4
        ? null
        : {
            nameAr: 'جهة اتصال طوارئ (تجريبية)',
            nameEn: 'Emergency contact (demo)',
            phone: `+966 5X XXX 03${String(n).padStart(2, '0')}`,
          },
    shiftAr: d.platform === 'ninja' ? 'مسائي ٤م–١٢ص' : 'صباحي ٨ص–٦م',
    shiftEn: d.platform === 'ninja' ? 'Evening 4pm–12am' : 'Day 8am–6pm',
    zoneAr: `${d.cityAr} — منطقة ${1 + (n % 4)}`,
    zoneEn: `${d.cityEn} — Zone ${1 + (n % 4)}`,
    leaveBalanceDays: d.status === 'on_leave' ? 4 : 12 + (n % 8),
    probationAr: 'مكتملة (تجريبي)',
    probationEn: 'Completed (demo)',
    training: [
      {
        nameAr: 'سلامة القيادة (تجريبي)',
        nameEn: 'Safe driving (demo)',
        date: '2026-06-15',
      },
    ],
    expenses: [
      ...advances,
      ...(d.vehiclePlate
        ? [
            {
              id: `exp-fuel-${d.id}`,
              date: '2026-12-12',
              typeAr: 'وقود (تجريبي)',
              typeEn: 'Fuel (demo)',
              amount: 320 + n * 15,
              status: 'paid' as const,
            },
          ]
        : []),
    ],
    maintenance,
    notes: [
      {
        id: `note-${d.id}-1`,
        authorAr: d.supervisorAr,
        authorEn: d.supervisorEn,
        date: '2026-12-15',
        textAr: 'ملاحظة تشغيلية تجريبية — الأداء ضمن المتوقع.',
        textEn: 'Demo operations note — performance within expectations.',
        pinned: true,
        visibility: 'shared',
      },
    ],
    tasks: Array.from({ length: Math.min(d.openTasks, 3) }, (_, i) => ({
      id: `task-${d.id}-${i}`,
      titleAr: ['تجديد الإقامة', 'رفع العقد', 'مراجعة الرواتب'][i]!,
      titleEn: ['Renew iqama', 'Upload contract', 'Review payroll'][i]!,
      due: expiryDate(7 + i * 7),
      done: false,
    })),
    trend,
  };
}

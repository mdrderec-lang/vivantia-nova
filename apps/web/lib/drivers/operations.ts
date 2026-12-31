/**
 * VIVANTIA NOVA — Phase 3 operations modules (Vehicles / Attendance /
 * Violations). Pure TypeScript logic + fictional demo seed data.
 * Master prompt v3.0 core modules 2, 3, 5. No I/O, no real records:
 * plates, chassis and amounts are invented demo values.
 */

export type VehicleStatus =
  | 'available'
  | 'assigned'
  | 'in_maintenance'
  | 'retired';

export interface DemoVehicle {
  id: string;
  plateAr: string;
  plateEn: string;
  make: string;
  model: string;
  year: number;
  colorAr: string;
  colorEn: string;
  chassisMasked: string;
  engineMasked: string;
  status: VehicleStatus;
  driverId: string | null;
  insuranceExpiryInDays: number;
  inspectionExpiryInDays: number;
  registrationExpiryInDays: number;
  odometerKm: number;
  assignmentHistory: {
    date: string;
    driverId: string | null;
    noteAr: string;
    noteEn: string;
  }[];
  maintenance: {
    id: string;
    date: string;
    issueAr: string;
    issueEn: string;
    cost: number;
    status: 'open' | 'closed';
  }[];
  fuelExpenses: { id: string; date: string; amount: number; liters: number }[];
}

export type AttendanceStatus =
  | 'present'
  | 'absent'
  | 'late'
  | 'sick_leave'
  | 'annual_leave'
  | 'holiday';

export interface AttendanceRecord {
  id: string;
  driverId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  /** Absence without permission → auto pending violation + deduction. */
  unexcused?: boolean;
  /** Phase 10: row created/updated by driver self check-in/out (demo). */
  selfService?: boolean;
}

export type ViolationType =
  | 'traffic'
  | 'late_shift'
  | 'customer_complaint'
  | 'internal'
  | 'absence';

export type ViolationSource = 'manual' | 'absher' | 'platform' | 'attendance';

export interface ViolationRecord {
  id: string;
  driverId: string;
  date: string;
  type: ViolationType;
  source: ViolationSource;
  amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'applied';
  noteAr: string;
  noteEn: string;
}

/** Demo absence deduction (SAR). Admin-configurable in production. */
export const ABSENCE_DEDUCTION_SAR = 100;

/* ── Pure logic ─────────────────────────────────────────────────────── */

/** Warning level: 1st / 2nd / 3rd+ offense (prior non-rejected count). */
export function warningLevel(priorOffenses: number): 1 | 2 | 3 {
  if (priorOffenses <= 0) return 1;
  if (priorOffenses === 1) return 2;
  return 3;
}

export function warningLevelFor(
  violations: ViolationRecord[],
  driverId: string,
  beforeDate: string,
): 1 | 2 | 3 {
  const prior = violations.filter(
    (v) =>
      v.driverId === driverId && v.status !== 'rejected' && v.date < beforeDate,
  ).length;
  return warningLevel(prior);
}

export type ExpiryRisk = 'ok' | 'warning' | 'critical' | 'expired';

export function vehicleExpiryRisk(v: DemoVehicle): {
  risk: ExpiryRisk;
  minDays: number;
} {
  const minDays = Math.min(
    v.insuranceExpiryInDays,
    v.inspectionExpiryInDays,
    v.registrationExpiryInDays,
  );
  const risk: ExpiryRisk =
    minDays < 0
      ? 'expired'
      : minDays <= 15
        ? 'critical'
        : minDays <= 30
          ? 'warning'
          : 'ok';
  return { risk, minDays };
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  sick: number;
  annual: number;
  holiday: number;
  unexcusedAbsences: number;
  /** (present + late) / scheduled days, 0–100, rounded. */
  rate: number;
}

export function summarizeAttendance(
  records: AttendanceRecord[],
  driverId: string,
  month: string, // YYYY-MM
): AttendanceSummary {
  const rows = records.filter(
    (r) => r.driverId === driverId && r.date.startsWith(month),
  );
  const count = (s: AttendanceStatus) =>
    rows.filter((r) => r.status === s).length;
  const present = count('present');
  const late = count('late');
  const absent = count('absent');
  const sick = count('sick_leave');
  const annual = count('annual_leave');
  const holiday = count('holiday');
  const scheduled = present + late + absent + sick;
  return {
    present,
    absent,
    late,
    sick,
    annual,
    holiday,
    unexcusedAbsences: rows.filter((r) => r.status === 'absent' && r.unexcused)
      .length,
    rate:
      scheduled === 0 ? 0 : Math.round(((present + late) / scheduled) * 100),
  };
}

/** Heatmap cells for one month: status per day, null = no record/future. */
export function attendanceHeatmap(
  records: AttendanceRecord[],
  driverId: string,
  month: string,
): (AttendanceStatus | null)[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(y, m, 0).getDate();
  const byDate = new Map(
    records
      .filter((r) => r.driverId === driverId && r.date.startsWith(month))
      .map((r) => [r.date, r.status]),
  );
  return Array.from({ length: days }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    return byDate.get(date) ?? null;
  });
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* ── Demo seed: vehicles (8) ────────────────────────────────────────── */

const veh = (
  partial: Omit<
    DemoVehicle,
    'assignmentHistory' | 'maintenance' | 'fuelExpenses'
  > &
    Partial<
      Pick<DemoVehicle, 'assignmentHistory' | 'maintenance' | 'fuelExpenses'>
    >,
): DemoVehicle => ({
  assignmentHistory: partial.driverId
    ? [
        {
          date: '2026-11-01',
          driverId: partial.driverId,
          noteAr: 'إسناد تجريبي',
          noteEn: 'Demo assignment',
        },
      ]
    : [],
  maintenance: [],
  fuelExpenses: [
    {
      id: `${partial.id}-fuel-1`,
      date: '2026-12-12',
      amount: 340,
      liters: 145,
    },
    {
      id: `${partial.id}-fuel-2`,
      date: '2026-12-20',
      amount: 295,
      liters: 126,
    },
  ],
  ...partial,
});

export const DEMO_VEHICLES: DemoVehicle[] = [
  veh({
    id: 'veh-001',
    plateAr: 'ق ص م ١٢٣٤',
    plateEn: 'QSM 1234',
    make: 'Toyota',
    model: 'Yaris',
    year: 2023,
    colorAr: 'أبيض',
    colorEn: 'White',
    chassisMasked: 'JTDB••••••1001',
    engineMasked: 'ENG••••1001',
    status: 'assigned',
    driverId: 'drv-001',
    insuranceExpiryInDays: 180,
    inspectionExpiryInDays: 95,
    registrationExpiryInDays: 240,
    odometerKm: 84210,
    maintenance: [
      {
        id: 'mnt-v1',
        date: '2026-11-22',
        issueAr: 'صيانة دورية (تجريبية)',
        issueEn: 'Periodic service (demo)',
        cost: 450,
        status: 'closed',
      },
    ],
  }),
  veh({
    id: 'veh-002',
    plateAr: 'ق ص م ٢٣٤٥',
    plateEn: 'QSM 2345',
    make: 'Hyundai',
    model: 'Accent',
    year: 2022,
    colorAr: 'فضي',
    colorEn: 'Silver',
    chassisMasked: 'KMHC••••••1002',
    engineMasked: 'ENG••••1002',
    status: 'assigned',
    driverId: 'drv-002',
    insuranceExpiryInDays: 22,
    inspectionExpiryInDays: 130,
    registrationExpiryInDays: 200,
    odometerKm: 121540,
  }),
  veh({
    id: 'veh-003',
    plateAr: 'ق ص م ٣٤٥٦',
    plateEn: 'QSM 3456',
    make: 'Kia',
    model: 'Rio',
    year: 2023,
    colorAr: 'رمادي',
    colorEn: 'Grey',
    chassisMasked: 'KNAD••••••1003',
    engineMasked: 'ENG••••1003',
    status: 'assigned',
    driverId: 'drv-003',
    insuranceExpiryInDays: 300,
    inspectionExpiryInDays: 12,
    registrationExpiryInDays: 260,
    odometerKm: 68930,
  }),
  veh({
    id: 'veh-004',
    plateAr: 'ق ص م ٤٥٦٧',
    plateEn: 'QSM 4567',
    make: 'Nissan',
    model: 'Sunny',
    year: 2021,
    colorAr: 'أبيض',
    colorEn: 'White',
    chassisMasked: 'JN1C••••••1004',
    engineMasked: 'ENG••••1004',
    status: 'assigned',
    driverId: 'drv-004',
    insuranceExpiryInDays: 90,
    inspectionExpiryInDays: 60,
    registrationExpiryInDays: -4,
    odometerKm: 158220,
    maintenance: [
      {
        id: 'mnt-v4',
        date: '2026-12-08',
        issueAr: 'إصلاح بسبب السائق (تجريبي)',
        issueEn: 'Driver-caused repair (demo)',
        cost: 120,
        status: 'closed',
      },
    ],
  }),
  veh({
    id: 'veh-005',
    plateAr: 'ق ص م ٦٧٨٩',
    plateEn: 'QSM 6789',
    make: 'Toyota',
    model: 'Corolla',
    year: 2022,
    colorAr: 'أسود',
    colorEn: 'Black',
    chassisMasked: 'JTDB••••••1005',
    engineMasked: 'ENG••••1005',
    status: 'assigned',
    driverId: 'drv-007',
    insuranceExpiryInDays: 150,
    inspectionExpiryInDays: 80,
    registrationExpiryInDays: 190,
    odometerKm: 97500,
  }),
  veh({
    id: 'veh-006',
    plateAr: 'ق ص م ٧٨٩٠',
    plateEn: 'QSM 7890',
    make: 'Hyundai',
    model: 'Elantra',
    year: 2024,
    colorAr: 'أزرق',
    colorEn: 'Blue',
    chassisMasked: 'KMHD••••••1006',
    engineMasked: 'ENG••••1006',
    status: 'assigned',
    driverId: 'drv-008',
    insuranceExpiryInDays: 340,
    inspectionExpiryInDays: 210,
    registrationExpiryInDays: 330,
    odometerKm: 31240,
  }),
  veh({
    id: 'veh-007',
    plateAr: 'ق ص م ٨٩٠١',
    plateEn: 'QSM 8901',
    make: 'Kia',
    model: 'Pegas',
    year: 2024,
    colorAr: 'أبيض',
    colorEn: 'White',
    chassisMasked: 'KNAD••••••1007',
    engineMasked: 'ENG••••1007',
    status: 'available',
    driverId: null,
    insuranceExpiryInDays: 280,
    inspectionExpiryInDays: 170,
    registrationExpiryInDays: 300,
    odometerKm: 12480,
    fuelExpenses: [],
  }),
  veh({
    id: 'veh-008',
    plateAr: 'ق ص م ٩٠١٢',
    plateEn: 'QSM 9012',
    make: 'Nissan',
    model: 'Sunny',
    year: 2020,
    colorAr: 'فضي',
    colorEn: 'Silver',
    chassisMasked: 'JN1C••••••1008',
    engineMasked: 'ENG••••1008',
    status: 'in_maintenance',
    driverId: null,
    insuranceExpiryInDays: 45,
    inspectionExpiryInDays: 28,
    registrationExpiryInDays: 120,
    odometerKm: 196730,
    maintenance: [
      {
        id: 'mnt-v8',
        date: '2026-12-24',
        issueAr: 'عطل ناقل حركة (تجريبي)',
        issueEn: 'Transmission fault (demo)',
        cost: 1850,
        status: 'open',
      },
    ],
  }),
];

/* ── Demo seed: violations ──────────────────────────────────────────── */

export const DEMO_VIOLATIONS: ViolationRecord[] = [
  {
    id: 'vio-001',
    driverId: 'drv-001',
    date: '2026-12-10',
    type: 'traffic',
    source: 'absher',
    amount: 150,
    status: 'approved',
    noteAr: 'مخالفة سرعة (تجريبية)',
    noteEn: 'Speeding (demo)',
  },
  {
    id: 'vio-002',
    driverId: 'drv-002',
    date: '2026-12-18',
    type: 'traffic',
    source: 'manual',
    amount: 300,
    status: 'pending',
    noteAr: 'مخالفة وقوف (تجريبية)',
    noteEn: 'Parking violation (demo)',
  },
  {
    id: 'vio-003',
    driverId: 'drv-006',
    date: '2026-11-28',
    type: 'late_shift',
    source: 'platform',
    amount: 0,
    status: 'approved',
    noteAr: 'تأخر متكرر (تجريبي)',
    noteEn: 'Repeated lateness (demo)',
  },
  {
    id: 'vio-004',
    driverId: 'drv-007',
    date: '2026-12-05',
    type: 'internal',
    source: 'manual',
    amount: 500,
    status: 'approved',
    noteAr: 'مخالفة تشغيلية (تجريبية)',
    noteEn: 'Operational violation (demo)',
  },
  {
    id: 'vio-005',
    driverId: 'drv-004',
    date: '2026-12-14',
    type: 'customer_complaint',
    source: 'platform',
    amount: 75,
    status: 'pending',
    noteAr: 'شكوى عميل (تجريبية)',
    noteEn: 'Customer complaint (demo)',
  },
  {
    id: 'vio-006',
    driverId: 'drv-002',
    date: '2026-11-15',
    type: 'late_shift',
    source: 'platform',
    amount: 50,
    status: 'applied',
    noteAr: 'تأخر وردية (تجريبي)',
    noteEn: 'Late shift (demo)',
  },
];

/* ── Demo seed: attendance (deterministic, current + prior month) ───── */

export function seedAttendance(
  driverIds: { id: string; status: string; attendanceRate: number }[],
  today = todayIso(),
): AttendanceRecord[] {
  const records: AttendanceRecord[] = [];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  const months: [number, number][] = [
    [tm === 1 ? ty - 1 : ty, tm === 1 ? 12 : tm - 1],
    [ty, tm],
  ];
  driverIds.forEach((driver, di) => {
    months.forEach(([y, m], mi) => {
      const daysInMonth = new Date(y, m, 0).getDate();
      const lastDay = mi === 1 ? td : daysInMonth;
      for (let day = 1; day <= lastDay; day++) {
        const date = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dow = new Date(y, m - 1, day).getDay();
        let status: AttendanceStatus = 'present';
        if (dow === 5) status = 'holiday'; // Friday
        else if (driver.status === 'suspended') status = 'absent';
        else if (driver.status === 'on_leave' && mi === 1 && day > 10)
          status = 'annual_leave';
        else {
          const roll = (di * 37 + day * 13 + mi * 7) % 100;
          const absentCut = Math.max(0, 100 - driver.attendanceRate);
          if (roll < absentCut / 2) status = 'absent';
          else if (roll < absentCut) status = 'late';
          else if (roll === 97) status = 'sick_leave';
        }
        records.push({
          id: `att-${driver.id}-${date}`,
          driverId: driver.id,
          date,
          status,
          checkIn:
            status === 'present'
              ? '07:5' + (day % 10)
              : status === 'late'
                ? '08:4' + (day % 10)
                : null,
          checkOut:
            status === 'present' || status === 'late'
              ? '18:0' + (day % 10)
              : null,
          unexcused: status === 'absent' && driver.status === 'active',
        });
      }
    });
  });
  return records;
}

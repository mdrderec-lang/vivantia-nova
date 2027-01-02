'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 2 (demo data, demo auth/RBAC).
 * Brand: master prompt v3.0 Section 0 (authoritative): emerald structure,
 * gold emphasis only on emerald/dark, SOLID buttons, rounded-2xl cards.
 * Sign-in is a local demo gate (sessionStorage role); production must use
 * Supabase Auth + server-side RBAC/RLS before any real data.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { useRouter } from 'next/navigation';

import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarCheck,
  Car,
  Download,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Network,
  Receipt,
  Plus,
  Printer,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';

import {
  DEMO_DRIVERS,
  driverExtras,
  expiryDate,
  expiryRisk,
  type DemoDriver,
  type DriverStatus,
  type Platform,
} from '~/lib/drivers/demo-data';
import {
  appendAudit,
  clearDemoSession,
  getAuditLog,
  getDemoSession,
  setDemoSession,
  type AuditEntry,
  type DemoSession,
} from '~/lib/drivers/demo-session';
import {
  calculateDriverPayroll,
  type DriverCategory,
} from '~/lib/drivers/payroll-engine';
import {
  ABSENCE_DEDUCTION_SAR,
  DEMO_VEHICLES,
  DEMO_VIOLATIONS,
  monthOf,
  seedAttendance,
  summarizeAttendance,
  todayIso,
  type AttendanceRecord,
  type DemoVehicle,
  type VehicleStatus,
  type ViolationRecord,
} from '~/lib/drivers/operations';
import {
  calculateRun,
  createRun,
  previousPeriod,
  seedDemoRuns,
  transitionRun,
  type PayrollRun,
  type RunAction,
  type RunDriverInput,
  type RunError,
} from '~/lib/drivers/payroll-runs';
import {
  advisoryDeductionFor,
  completeMaintenance,
  seedFinance,
  transitionExpense,
  type ExpenseRecord,
  type FinanceState,
  type PlatformCode,
  type PlatformSettings,
} from '~/lib/drivers/finance';
import {
  buildDocumentRegistry,
  changedSections,
  DEFAULT_SETTINGS,
  mergeSettings,
  payrollRuleFor,
  saveSettings,
  type CustomDocument,
  type PortalSettings,
} from '~/lib/drivers/overview';
import {
  buildPortalExport,
  canImportExport,
  portalExportCounts,
  type PortalStateSnapshot,
} from '~/lib/drivers/import-export';
import {
  alertsForRole,
  applyReadState,
  generateAlerts,
  pruneReadIds,
} from '~/lib/drivers/alerts-audit-print';
import {
  can,
  isLimited,
  maskIban,
  ROLES,
  type Role,
} from '~/lib/drivers/permissions';
import {
  checkTransition,
  createDriverRequest,
  ownAlerts,
  ownAttendance,
  ownDriver,
  ownRequests,
  ownVehicle,
  ownViolations,
  requestsForAdmin,
  type CheckAction,
  type DriverRequest,
} from '~/lib/drivers/driver-self';

import {
  buildReadiness,
  CONTACT_CHANNEL_STORAGE_KEY,
  DEFAULT_GO_LIVE,
  GO_LIVE_STORAGE_KEY,
  sanitizeGoLive,
  saveGoLive,
  serializeContactChannel,
  type GoLiveState,
} from '~/lib/drivers/go-live';
import type { CompanySettings } from '~/lib/drivers/overview';

import {
  convertToDriver,
  DEMO_CANDIDATES,
  type Candidate,
} from '~/lib/drivers/recruitment';

import {
  billingAlerts,
  seedBilling,
  type BillingState,
} from '~/lib/drivers/contracts';

import { AnalyticsModule } from './analytics';
import { ContractsModule } from './contracts';
import { RecruitmentModule } from './recruitment';
import { CreateDriverWizard } from './create-driver-wizard';
import { DriverSelfService } from './driver-self';
import { DriverProfile } from './driver-profile';
import { fmt, L, P2, type Lang } from './labels';
import {
  ExpensesModule,
  MaintenanceModule,
  PlatformsModule,
  type FinanceProps,
} from './finance';
import { DashboardModule, DocumentsModule } from './overview';
import { PayrollModule, ReportsModule } from './payroll';
import { SettingsModule } from './settings';
import {
  AuditModule,
  NotificationsBell,
  NotificationsModule,
  PrintCenterModule,
} from './visibility';
import {
  AttendanceModule,
  VehiclesModule,
  ViolationsModule,
  type OpsProps,
} from './operations';

const OPS_STORAGE_KEY = 'vn-operations-demo-v1';
const PAYROLL_STORAGE_KEY = 'vn-payroll-demo-v1';
const FINANCE_STORAGE_KEY = 'vn-finance-demo-v1';
const SETTINGS_STORAGE_KEY = 'vn-settings-demo-v1';
const DOCUMENTS_STORAGE_KEY = 'vn-documents-demo-v1';
const DRIVERS_STORAGE_KEY = 'vn-drivers-demo-v1';
const ALERTS_READ_STORAGE_KEY = 'vn-alerts-read-demo-v1';
const REQUESTS_STORAGE_KEY = 'vn-driver-requests-demo-v1';
const RECRUITMENT_STORAGE_KEY = 'vn-recruitment-demo-v1';
const BILLING_STORAGE_KEY = 'vn-billing-demo-v1';
/**
 * Phase 6: every module is functional — Dashboard, Drivers, Vehicles,
 * Attendance, Payroll, Violations, Expenses, Maintenance, Platforms,
 * Documents, Reports, Settings. No "Soon" states remain.
 */
const ENABLED_MODULES = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
]);

interface OpsState {
  vehicles: DemoVehicle[];
  attendance: AttendanceRecord[];
  violations: ViolationRecord[];
}

function seedOps(): OpsState {
  return {
    vehicles: DEMO_VEHICLES,
    attendance: seedAttendance(DEMO_DRIVERS),
    violations: DEMO_VIOLATIONS,
  };
}

const MODULE_ICONS = [
  Landmark,
  LayoutDashboard,
  Users,
  Car,
  CalendarCheck,
  Wallet,
  ShieldAlert,
  Receipt,
  Wrench,
  Network,
  FileText,
  BarChart3,
  Settings,
  Bell,
  ScrollText,
  Printer,
  TrendingUp,
  UserPlus,
  Landmark,
];

export function payrollFor(
  driver: DemoDriver,
  orders = driver.ordersThisMonth,
  settings: PortalSettings = DEFAULT_SETTINGS,
) {
  // Phase 6: configured payroll rules govern NEW calculations (profile
  // estimates, unlocked run recalculation). Locked runs keep stored lines.
  return calculateDriverPayroll({
    category: driver.category,
    ordersAchieved: orders,
    deductions: driver.deductions,
    rule: payrollRuleFor(settings, driver.category, driver.freelancerRule),
  });
}

const ACTOR_LABELS: Record<Role, string> = {
  general_manager: 'GM (demo)',
  admin: 'Admin (demo)',
  supervisor: 'Supervisor (demo)',
  accountant: 'Accountant (demo)',
};

/** Assemble payroll-run inputs from shared demo state for one period. */
function buildRunInputs(
  drivers: DemoDriver[],
  ops: OpsState,
  period: string,
  prior: boolean,
  settings: PortalSettings = DEFAULT_SETTINGS,
): RunDriverInput[] {
  return drivers.map((d) => {
    const vehicle = ops.vehicles.find((v) => v.driverId === d.id);
    const hasAttendance = ops.attendance.some(
      (r) => r.driverId === d.id && r.date.startsWith(period),
    );
    const summary = summarizeAttendance(ops.attendance, d.id, period);
    const historyOrders = d.payrollHistory.find(
      (h) => h.period === period,
    )?.orders;
    return {
      driverId: d.id,
      code: d.code,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      category: d.category,
      platform: d.platform,
      orders: prior
        ? (historyOrders ?? Math.round(d.ordersThisMonth * 0.92))
        : d.ordersThisMonth,
      // Prior demo run: order history only, no carried deductions.
      deductions: prior ? [] : d.deductions,
      rule: payrollRuleFor(settings, d.category, d.freelancerRule),
      attendance: hasAttendance
        ? {
            present: summary.present + summary.late,
            absent: summary.absent,
            late: summary.late,
            rate: summary.rate,
          }
        : null,
      vehiclePlate: vehicle ? vehicle.plateAr : d.vehiclePlate,
      supervisorAr: d.supervisorAr,
      supervisorEn: d.supervisorEn,
      joinDate: d.joinDate,
      iqamaMasked: d.iqamaMasked,
      ibanMasked: maskIban(driverExtras(d).ibanDemo, 'supervisor'),
    };
  });
}

function seedRuns(ops: OpsState): PayrollRun[] {
  const current = monthOf(todayIso());
  return seedDemoRuns(
    current,
    buildRunInputs(DEMO_DRIVERS, ops, previousPeriod(current), true),
    buildRunInputs(DEMO_DRIVERS, ops, current, false),
    calculateDriverPayroll,
  );
}

export function DriversPortal() {
  const router = useRouter();
  // Demo session lives in sessionStorage (client-only). useSyncExternalStore
  // gives a hydration-safe "mounted" flag without setState-in-effect.
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [sessionOverride, setSessionOverride] = useState<
    DemoSession | null | undefined
  >(undefined);
  const session =
    sessionOverride !== undefined
      ? sessionOverride
      : mounted
        ? getDemoSession()
        : null;
  const sessionChecked = mounted;
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(() => getAuditLog());
  // Phase 6 settings + custom documents: own localStorage keys (demo).
  const [settings, setSettings] = useState<PortalSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) return mergeSettings(JSON.parse(raw));
    } catch {
      // Corrupt demo state → founder defaults.
    }
    return DEFAULT_SETTINGS;
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(settings),
      );
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [settings]);
  // Phase 11 go-live wizard: own demo localStorage key. State holds NO
  // secret values (presence booleans only; sanitizeGoLive whitelists).
  const [goLive, setGoLive] = useState<GoLiveState>(() => {
    if (typeof window === 'undefined') return DEFAULT_GO_LIVE;
    try {
      const raw = window.localStorage.getItem(GO_LIVE_STORAGE_KEY);
      if (raw) return sanitizeGoLive(JSON.parse(raw));
    } catch {
      // Corrupt demo state → empty wizard (everything REQUIRED).
    }
    return DEFAULT_GO_LIVE;
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        GO_LIVE_STORAGE_KEY,
        JSON.stringify(sanitizeGoLive(goLive)),
      );
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [goLive]);
  // Phase 11 contact channel: a valid saved company email is shared with
  // the public contact page via localStorage (email only, no secrets).
  // Delivery stays off until a backend is connected — the contact page
  // labels the channel configured but never fake-sends.
  useEffect(() => {
    try {
      const serialized = serializeContactChannel(settings.company.email);
      if (serialized) {
        window.localStorage.setItem(CONTACT_CHANNEL_STORAGE_KEY, serialized);
      } else {
        window.localStorage.removeItem(CONTACT_CHANNEL_STORAGE_KEY);
        window.localStorage.removeItem(RECRUITMENT_STORAGE_KEY);
        window.localStorage.removeItem(BILLING_STORAGE_KEY);
        window.localStorage.removeItem(RECRUITMENT_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [settings.company.email]);
  const [customDocuments, setCustomDocuments] = useState<CustomDocument[]>(
    () => {
      if (typeof window === 'undefined') return [];
      try {
        const raw = window.localStorage.getItem(DOCUMENTS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CustomDocument[];
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // Corrupt demo state → empty registry additions.
      }
      return [];
    },
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(
        DOCUMENTS_STORAGE_KEY,
        JSON.stringify(customDocuments),
      );
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [customDocuments]);
  const [lang, setLang] = useState<Lang>(settings.preferences.defaultLang);
  // Phase 7: drivers persisted like other demo state so CSV/state imports
  // survive reload (demo only; production data belongs in Supabase).
  const [drivers, setDrivers] = useState<DemoDriver[]>(() => {
    if (typeof window === 'undefined') return DEMO_DRIVERS;
    try {
      const raw = window.localStorage.getItem(DRIVERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoDriver[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Corrupt demo state → seed.
    }
    return DEMO_DRIVERS;
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(DRIVERS_STORAGE_KEY, JSON.stringify(drivers));
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [drivers]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | DriverCategory>('all');
  const [platform, setPlatform] = useState<'all' | Platform>('all');
  const [status, setStatus] = useState<'all' | DriverStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  // Dashboard is the executive landing module.
  const [activeModule, setActiveModule] = useState(0);
  // Shared demo operations state: localStorage persistence (labelled demo).
  // Lazy init is hydration-safe here because rendering is gated behind the
  // `mounted` flag above (loading screen until client mount).
  const [ops, setOps] = useState<OpsState>(() => {
    if (typeof window === 'undefined') return seedOps();
    try {
      const raw = window.localStorage.getItem(OPS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as OpsState;
        if (parsed.vehicles && parsed.attendance && parsed.violations) {
          return parsed;
        }
      }
    } catch {
      // Corrupt demo state → seed.
    }
    return seedOps();
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(OPS_STORAGE_KEY, JSON.stringify(ops));
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [ops]);
  // Phase 4 payroll runs: own localStorage key, seeded deterministically.
  const [runs, setRuns] = useState<PayrollRun[]>(() => {
    if (typeof window === 'undefined') return seedRuns(seedOps());
    try {
      const raw = window.localStorage.getItem(PAYROLL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PayrollRun[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Corrupt demo state → seed.
    }
    return seedRuns(ops);
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(PAYROLL_STORAGE_KEY, JSON.stringify(runs));
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [runs]);
  // Phase 5 expenses/maintenance/platforms: own localStorage key.
  const [finance, setFinance] = useState<FinanceState>(() => {
    if (typeof window === 'undefined') return seedFinance(todayIso());
    try {
      const raw = window.localStorage.getItem(FINANCE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FinanceState;
        if (parsed.expenses && parsed.maintenance && parsed.platformSettings) {
          return parsed;
        }
      }
    } catch {
      // Corrupt demo state → seed.
    }
    return seedFinance(todayIso());
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify(finance));
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [finance]);
  const t = L[lang];
  const p2 = P2[lang];
  const isDriverSession = session?.role === 'driver';
  const role: Role =
    session && session.role !== 'driver' ? session.role : 'supervisor';
  const seeSalary = can(role, 'view_salary');

  // Demo-auth gate: no demo session → branded login.
  useEffect(() => {
    if (mounted && !session) router.replace('/drivers/login');
  }, [mounted, session, router]);

  const audit = (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => {
    if (!session) return;
    setAuditLog(
      appendAudit({
        actorRole: session.role,
        actorEmail: session.email,
        module,
        entityId,
        action,
        detailAr,
        detailEn,
      }),
    );
  };

  const switchRole = (next: Role) => {
    if (!session || session.role === 'driver' || next === session.role) return;
    const updated = { ...session, role: next };
    setDemoSession(updated);
    setSessionOverride(updated);
    setAuditLog(
      appendAudit({
        actorRole: next,
        actorEmail: session.email,
        module: 'auth',
        entityId: 'drivers-portal',
        action: 'demo_role_switch',
        detailAr: `تبديل الدور التجريبي إلى ${P2.ar.roles[next]}`,
        detailEn: `Demo role switched to ${P2.en.roles[next]}`,
      }),
    );
  };

  const signOut = () => {
    audit(
      'demo_logout',
      'auth',
      'drivers-portal',
      'تسجيل خروج تجريبي',
      'Demo sign-out',
    );
    clearDemoSession();
    setSessionOverride(null);
    router.replace('/drivers/login');
  };

  /* ── Phase 3 cross-module sync ─────────────────────────────────── */
  const syncViolationToDriver = (v: ViolationRecord) => {
    setDrivers((prev) =>
      prev.map((d) => {
        if (d.id !== v.driverId) return d;
        const dedId = `vio-${v.id}`;
        const deduction = {
          id: dedId,
          source:
            v.type === 'absence'
              ? ('absence' as const)
              : ('violations' as const),
          amount: v.amount,
          reason: `${v.noteEn} (demo)`,
          status: v.status,
          sourceRecordId: v.id,
        };
        return {
          ...d,
          deductions: [
            // Drop the Phase 1/2 seed placeholder for the same pending item.
            ...d.deductions.filter(
              (x) =>
                x.id !== dedId &&
                !(
                  !x.id.startsWith('vio-') &&
                  x.status === 'pending' &&
                  x.amount === v.amount &&
                  (x.source === 'violations' || x.source === 'absence')
                ),
            ),
            ...(v.amount > 0 ? [deduction] : []),
          ],
          violations: [
            ...d.violations.filter((x) => x.id !== v.id),
            {
              id: v.id,
              date: v.date,
              typeAr: v.noteAr,
              typeEn: v.noteEn,
              amount: v.amount,
              status: v.status === 'applied' ? ('approved' as const) : v.status,
            },
          ],
        };
      }),
    );
  };

  const addViolation = (v: ViolationRecord) => {
    setOps((prev) => ({ ...prev, violations: [v, ...prev.violations] }));
    syncViolationToDriver(v);
    audit(
      'violation_added',
      'violations',
      v.id,
      `إضافة مخالفة تجريبية للسائق ${v.driverId} (${v.type})`,
      `Added demo violation for driver ${v.driverId} (${v.type})`,
    );
  };

  const opsProps: OpsProps = {
    lang,
    role,
    drivers,
    vehicles: ops.vehicles,
    attendance: ops.attendance,
    violations: ops.violations,
    onAddVehicle: (vehicle) => {
      setOps((prev) => ({ ...prev, vehicles: [vehicle, ...prev.vehicles] }));
      audit(
        'vehicle_created',
        'vehicles',
        vehicle.id,
        `إضافة مركبة تجريبية ${vehicle.plateEn}`,
        `Added demo vehicle ${vehicle.plateEn}`,
      );
    },
    onAssignVehicle: (vehicleId, driverId) => {
      const vehicle = ops.vehicles.find((v) => v.id === vehicleId);
      setOps((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => {
          if (v.id === vehicleId) {
            return {
              ...v,
              driverId,
              status: driverId
                ? ('assigned' as const)
                : v.status === 'in_maintenance'
                  ? v.status
                  : ('available' as const),
              assignmentHistory: [
                {
                  date: todayIso(),
                  driverId,
                  noteAr: driverId ? 'إسناد تجريبي' : 'إلغاء إسناد تجريبي',
                  noteEn: driverId ? 'Demo assignment' : 'Demo unassignment',
                },
                ...v.assignmentHistory,
              ],
            };
          }
          // One vehicle per driver: release the driver's previous vehicle.
          if (driverId && v.driverId === driverId) {
            return { ...v, driverId: null, status: 'available' as const };
          }
          return v;
        }),
      }));
      if (vehicle) {
        setDrivers((prev) =>
          prev.map((d) => {
            if (driverId && d.id === driverId) {
              return {
                ...d,
                vehiclePlate: lang === 'ar' ? vehicle.plateAr : vehicle.plateAr,
                vehicleModel: `${vehicle.make} ${vehicle.model} ${vehicle.year}`,
              };
            }
            if (d.id === vehicle.driverId && d.id !== driverId) {
              return { ...d, vehiclePlate: null, vehicleModel: null };
            }
            return d;
          }),
        );
      }
      audit(
        'vehicle_assigned',
        'vehicles',
        vehicleId,
        driverId
          ? `إسناد مركبة تجريبية إلى ${driverId}`
          : 'إلغاء إسناد مركبة تجريبية',
        driverId
          ? `Assigned demo vehicle to ${driverId}`
          : 'Unassigned demo vehicle',
      );
    },
    onVehicleStatus: (vehicleId, status: VehicleStatus) => {
      setOps((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === vehicleId
            ? {
                ...v,
                status,
                driverId: status === 'in_maintenance' ? null : v.driverId,
              }
            : v,
        ),
      }));
      audit(
        'vehicle_status',
        'vehicles',
        vehicleId,
        `تغيير حالة مركبة تجريبية إلى ${status}`,
        `Demo vehicle status changed to ${status}`,
      );
    },
    onAttendanceChange: (record) => {
      setOps((prev) => ({
        ...prev,
        attendance: [
          ...prev.attendance.filter((r) => r.id !== record.id),
          record,
        ],
      }));
      audit(
        'attendance_edited',
        'attendance',
        record.id,
        `تعديل حضور تجريبي ${record.driverId} ${record.date}: ${record.status}`,
        `Edited demo attendance ${record.driverId} ${record.date}: ${record.status}`,
      );
      // Unexcused absence → pending violation + advisory deduction (once).
      if (record.status === 'absent' && record.unexcused) {
        const vioId = `vio-att-${record.driverId}-${record.date}`;
        if (!ops.violations.some((v) => v.id === vioId)) {
          addViolation({
            id: vioId,
            driverId: record.driverId,
            date: record.date,
            type: 'absence',
            source: 'attendance',
            amount: ABSENCE_DEDUCTION_SAR,
            status: 'pending',
            noteAr: 'غياب بدون عذر (تجريبي)',
            noteEn: 'Unexcused absence (demo)',
          });
        }
      }
    },
    onAddViolation: addViolation,
    onViolationDecision: (id, approved) => {
      const target = ops.violations.find((v) => v.id === id);
      if (!target) return;
      const updated: ViolationRecord = {
        ...target,
        status: approved ? 'approved' : 'rejected',
      };
      setOps((prev) => ({
        ...prev,
        violations: prev.violations.map((v) => (v.id === id ? updated : v)),
      }));
      syncViolationToDriver(updated);
      audit(
        approved ? 'deduction_approved' : 'deduction_rejected',
        'violations',
        id,
        approved ? 'اعتماد خصم مخالفة تجريبية' : 'رفض خصم مخالفة تجريبية',
        approved
          ? 'Approved demo violation deduction'
          : 'Rejected demo violation deduction',
      );
    },
    financeExpenses: finance.expenses,
    financeMaintenance: finance.maintenance,
    onExport: (module, count) => {
      audit(
        'bulk_export',
        module,
        'drivers-portal',
        `تصدير CSV تجريبي من وحدة ${module} (${count} سجل)`,
        `Demo CSV export from ${module} module (${count} records)`,
      );
    },
  };

  /* ── Phase 4 payroll run actions (logic guards in payroll-runs.ts) ── */
  const nowIso = () => new Date().toISOString();
  const applyRunResult = (
    result: { ok: true; run: PayrollRun } | { ok: false; error: RunError },
    auditAction: string,
    detailAr: string,
    detailEn: string,
  ): RunError | null => {
    if (!result.ok) return result.error;
    setRuns((prev) => {
      const exists = prev.some((r) => r.id === result.run.id);
      return exists
        ? prev.map((r) => (r.id === result.run.id ? result.run : r))
        : [...prev, result.run];
    });
    audit(auditAction, 'payroll', result.run.id, detailAr, detailEn);
    return null;
  };
  const payrollHandlers = {
    onCreate: (period: string) =>
      applyRunResult(
        createRun(runs, period, role, ACTOR_LABELS[role], nowIso()),
        'payroll_run_created',
        `إنشاء مسيرة رواتب تجريبية لفترة ${period}`,
        `Created demo payroll run for ${period}`,
      ),
    onCalculate: (runId: string) => {
      const run = runs.find((r) => r.id === runId);
      if (!run) return 'invalid_transition' as RunError;
      return applyRunResult(
        calculateRun(
          run,
          buildRunInputs(drivers, ops, run.period, false, settings),
          calculateDriverPayroll,
          role,
          ACTOR_LABELS[role],
          nowIso(),
        ),
        'payroll_run_calculated',
        `حساب مسيرة رواتب ${run.period} (تجريبي)`,
        `Calculated demo payroll run ${run.period}`,
      );
    },
    onTransition: (runId: string, action: Exclude<RunAction, 'calculate'>) => {
      const run = runs.find((r) => r.id === runId);
      if (!run) return 'invalid_transition' as RunError;
      const labels = {
        submit: [
          'payroll_run_submitted',
          `إرسال مسيرة رواتب ${run.period} للاعتماد (تجريبي)`,
          `Submitted demo payroll run ${run.period} for approval`,
        ],
        approve: [
          'payroll_run_approved',
          `اعتماد مسيرة رواتب ${run.period} من ${role === 'admin' ? 'مسؤول النظام' : 'المدير العام'} (تجريبي)`,
          `${role === 'admin' ? 'Admin' : 'GM'} approved demo payroll run ${run.period}`,
        ],
        mark_paid: [
          'payroll_run_paid',
          `تحديد مسيرة رواتب ${run.period} كمدفوعة (تجريبي)`,
          `Marked demo payroll run ${run.period} paid`,
        ],
      } as const;
      const [auditAction, ar, en] = labels[action];
      return applyRunResult(
        transitionRun(run, action, role, ACTOR_LABELS[role], nowIso()),
        auditAction,
        ar,
        en,
      );
    },
  };

  /* ── Phase 5 expenses / maintenance / platforms ──────────────────── */
  /** Approved driver-borne advance/maintenance → PENDING advisory deduction
   *  on the driver (never a silent pay deduction; needs its own approval). */
  const syncAdvisoryDeduction = (expense: ExpenseRecord) => {
    const advisory = advisoryDeductionFor(expense);
    if (!advisory || !expense.driverId) return;
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === expense.driverId &&
        !d.deductions.some((x) => x.id === advisory.id)
          ? { ...d, deductions: [...d.deductions, advisory] }
          : d,
      ),
    );
    audit(
      'advisory_deduction_created',
      'expenses',
      expense.id,
      `خصم استشاري معلق من مصروف ${expense.id} — بانتظار اعتماد خصم منفصل (تجريبي)`,
      `Pending advisory deduction from expense ${expense.id} — awaiting separate deduction approval (demo)`,
    );
  };

  const setVehicleMaintenanceStatus = (
    vehicleId: string,
    inMaintenance: boolean,
  ) => {
    setOps((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              status: inMaintenance
                ? ('in_maintenance' as const)
                : v.driverId
                  ? ('assigned' as const)
                  : ('available' as const),
            }
          : v,
      ),
    }));
  };

  const financeProps: FinanceProps = {
    lang,
    role,
    drivers,
    vehicles: ops.vehicles,
    finance,
    onUpsertExpense: (expense, isNew) => {
      setFinance((prev) => ({
        ...prev,
        expenses: isNew
          ? [expense, ...prev.expenses]
          : prev.expenses.map((e) => (e.id === expense.id ? expense : e)),
      }));
      audit(
        isNew ? 'expense_created' : 'expense_updated',
        'expenses',
        expense.id,
        `${isNew ? 'إضافة' : 'تعديل'} مصروف تجريبي ${expense.category} ${expense.amount} ر.س`,
        `${isNew ? 'Added' : 'Updated'} demo ${expense.category} expense ${expense.amount} SAR`,
      );
    },
    onExpenseAction: (id, action) => {
      const target = finance.expenses.find((e) => e.id === id);
      if (!target) return 'invalid_transition';
      const result = transitionExpense(target, action, role);
      if (!result.ok) return result.error;
      setFinance((prev) => ({
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === id ? result.expense : e)),
      }));
      audit(
        action === 'approve'
          ? 'expense_approved'
          : action === 'reject'
            ? 'expense_rejected'
            : 'expense_paid',
        'expenses',
        id,
        `مصروف تجريبي ${id}: ${result.expense.status}`,
        `Demo expense ${id}: ${result.expense.status}`,
      );
      if (action === 'approve') syncAdvisoryDeduction(result.expense);
      return null;
    },
    onUpsertMaintenance: (record, isNew) => {
      setFinance((prev) => ({
        ...prev,
        maintenance: isNew
          ? [record, ...prev.maintenance]
          : prev.maintenance.map((m) => (m.id === record.id ? record : m)),
      }));
      audit(
        isNew ? 'maintenance_created' : 'maintenance_updated',
        'maintenance',
        record.id,
        `${isNew ? 'إضافة' : 'تعديل'} صيانة تجريبية للمركبة ${record.vehicleId}`,
        `${isNew ? 'Added' : 'Updated'} demo maintenance for vehicle ${record.vehicleId}`,
      );
    },
    onStartMaintenance: (id) => {
      const target = finance.maintenance.find((m) => m.id === id);
      if (!target || target.status !== 'scheduled') return;
      setFinance((prev) => ({
        ...prev,
        maintenance: prev.maintenance.map((m) =>
          m.id === id ? { ...m, status: 'in_progress' as const } : m,
        ),
      }));
      setVehicleMaintenanceStatus(target.vehicleId, true);
      audit(
        'maintenance_started',
        'maintenance',
        id,
        `بدء صيانة تجريبية ${id} — المركبة في الصيانة`,
        `Started demo maintenance ${id} — vehicle in maintenance`,
      );
    },
    onCancelMaintenance: (id) => {
      const target = finance.maintenance.find((m) => m.id === id);
      if (!target) return;
      setFinance((prev) => ({
        ...prev,
        maintenance: prev.maintenance.map((m) =>
          m.id === id ? { ...m, status: 'cancelled' as const } : m,
        ),
      }));
      if (target.status === 'in_progress') {
        setVehicleMaintenanceStatus(target.vehicleId, false);
      }
      audit(
        'maintenance_cancelled',
        'maintenance',
        id,
        `إلغاء صيانة تجريبية ${id}`,
        `Cancelled demo maintenance ${id}`,
      );
    },
    onCompleteMaintenance: (id, input) => {
      const target = finance.maintenance.find((m) => m.id === id);
      if (!target) return 'invalid_transition';
      const result = completeMaintenance(target, input, role);
      if (!result.ok) return result.error;
      setFinance((prev) => ({
        ...prev,
        maintenance: prev.maintenance.map((m) =>
          m.id === id ? result.record : m,
        ),
        expenses: prev.expenses.some((e) => e.id === result.expense.id)
          ? prev.expenses
          : [result.expense, ...prev.expenses],
      }));
      setVehicleMaintenanceStatus(target.vehicleId, false);
      audit(
        'maintenance_completed',
        'maintenance',
        id,
        `إكمال صيانة تجريبية ${id} — التكلفة سُجلت كمصروف معلق ${result.expense.id}`,
        `Completed demo maintenance ${id} — cost logged as pending expense ${result.expense.id}`,
      );
      return null;
    },
    onAssignPlatform: (driverId, platform: PlatformCode) => {
      setDrivers((prev) =>
        prev.map((d) => (d.id === driverId ? { ...d, platform } : d)),
      );
      audit(
        'platform_assigned',
        'platforms',
        driverId,
        `إسناد السائق ${driverId} إلى منصة ${platform} (تجريبي)`,
        `Assigned driver ${driverId} to platform ${platform} (demo)`,
      );
    },
    onSavePlatformSettings: (settings: PlatformSettings) => {
      setFinance((prev) => ({
        ...prev,
        platformSettings: prev.platformSettings.map((x) =>
          x.code === settings.code ? settings : x,
        ),
      }));
      audit(
        'platform_settings_updated',
        'platforms',
        settings.code,
        `تحديث إعدادات منصة ${settings.code} التجريبية (سعر/عمولة/دورة)`,
        `Updated demo platform settings for ${settings.code} (rate/commission/cycle)`,
      );
    },
    onAudit: audit,
  };

  /* ── Phase 6 dashboard / documents / settings ──────────────────── */
  const documents = useMemo(
    () =>
      buildDocumentRegistry({
        drivers,
        vehicles: ops.vehicles,
        company: settings.company,
        custom: customDocuments,
        today: todayIso(),
        thresholdDays: settings.alerts.expiryThresholdDays,
      }),
    [drivers, ops.vehicles, settings, customDocuments],
  );

  /* ── Phase 9 notifications (derived alerts + per-role read-state) ── */
  const [alertReadIds, setAlertReadIds] = useState<Record<Role, string[]>>(
    () => {
      const empty: Record<Role, string[]> = {
        general_manager: [],
        admin: [],
        supervisor: [],
        accountant: [],
      };
      if (typeof window === 'undefined') return empty;
      try {
        const raw = window.localStorage.getItem(ALERTS_READ_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<Record<Role, string[]>>;
          for (const r of Object.keys(empty) as Role[]) {
            if (Array.isArray(parsed[r])) empty[r] = parsed[r]!;
          }
        }
      } catch {
        // Corrupt demo state → all unread.
      }
      return empty;
    },
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(
        ALERTS_READ_STORAGE_KEY,
        JSON.stringify(alertReadIds),
      );
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [alertReadIds]);
  // Phase 10 driver requests (renewal / contact update): shared demo
  // state so Admin/GM see them in Notifications; driver sees own only.
  const [driverRequests, setDriverRequests] = useState<DriverRequest[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(REQUESTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DriverRequest[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Corrupt demo state → empty inbox.
    }
    return [];
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        REQUESTS_STORAGE_KEY,
        JSON.stringify(driverRequests),
      );
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [driverRequests]);
  // Phase 13 recruitment pipeline: own localStorage key, demo seed.
  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    if (typeof window === 'undefined') return DEMO_CANDIDATES;
    try {
      const raw = window.localStorage.getItem(RECRUITMENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Candidate[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Corrupt demo state → seed.
    }
    return DEMO_CANDIDATES;
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(
        RECRUITMENT_STORAGE_KEY,
        JSON.stringify(candidates),
      );
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [candidates]);
  // Phase 14 contracts & invoicing: own localStorage key, DEMO seed with
  // REQUIRED rates/VAT (unset until GM/Admin enters demo values).
  const [billing, setBilling] = useState<BillingState>(() => {
    if (typeof window === 'undefined') return seedBilling(todayIso());
    try {
      const raw = window.localStorage.getItem(BILLING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BillingState;
        if (parsed.clients && parsed.contracts && parsed.invoices) {
          return parsed;
        }
      }
    } catch {
      // Corrupt demo state → seed.
    }
    return seedBilling(todayIso());
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(BILLING_STORAGE_KEY, JSON.stringify(billing));
    } catch {
      // Storage full/blocked: demo continues in memory.
    }
  }, [billing]);
  const roleAlerts = useMemo(
    () =>
      applyReadState(
        alertsForRole(
          [
            ...generateAlerts({
              today: todayIso(),
              documents,
              vehicles: ops.vehicles,
              drivers,
              expenses: finance.expenses,
              maintenance: finance.maintenance,
              runs,
              attendance: ops.attendance,
            }),
            // Phase 14 billing alerts are finance-only (Supervisor and
            // driver sessions never receive them).
            ...billingAlerts(billing, todayIso()).map((a) => ({
              id: a.id,
              kind: a.kind,
              severity: a.severity,
              moduleIndex: 17,
              entityId: a.entityId,
              titleAr: a.titleAr,
              titleEn: a.titleEn,
              detailAr: a.detailAr,
              detailEn: a.detailEn,
              amountSar: a.amountSar,
              finance: true,
              date: a.date,
              daysLeft: a.daysLeft,
            })),
          ],
          role,
        ),
        alertReadIds[role],
      ),
    [documents, ops, drivers, finance, runs, role, alertReadIds, billing],
  );
  // Mark-read is personal UI state (not a Part 14 business action), so it
  // is deliberately NOT audit-logged; see alerts-audit-print.ts header.
  const alertHandlers = {
    onToggleRead: (id: string, read: boolean) =>
      setAlertReadIds((prev) => ({
        ...prev,
        [role]: pruneReadIds(
          read ? [...prev[role], id] : prev[role].filter((x) => x !== id),
          roleAlerts,
        ),
      })),
    onMarkAllRead: () =>
      setAlertReadIds((prev) => ({
        ...prev,
        [role]: roleAlerts.map((a) => a.id),
      })),
    onNavigate: (moduleIndex: number, entityId?: string) => {
      setActiveModule(moduleIndex);
      // Deduction/absence alerts deep-link to the driver profile.
      if (
        entityId &&
        drivers.some((d) => d.id === entityId) &&
        (moduleIndex === 1 || moduleIndex === 3)
      ) {
        setSelectedId(entityId);
      } else {
        setSelectedId(null);
      }
    },
  };

  const handleSaveSettings = (next: PortalSettings): string | null => {
    const result = saveSettings(next, role, ACTOR_LABELS[role], nowIso());
    if (!result.ok) return result.errors.join(',');
    const sections = changedSections(settings, result.settings);
    setSettings(result.settings);
    setLang(result.settings.preferences.defaultLang);
    audit(
      'settings_updated',
      'settings',
      'drivers-portal',
      `تحديث إعدادات تجريبية (${sections.join(', ') || 'بدون تغيير'}؛ الإصدار ${result.settings.version})`,
      `Updated demo settings (${sections.join(', ') || 'no changes'}; version ${result.settings.version})`,
    );
    return null;
  };

  /* ── Phase 11 go-live wizard save (Admin/GM; audit-logged) ─────── */
  const handleSaveGoLive = (
    next: GoLiveState,
    company: CompanySettings,
  ): string | null => {
    const result = saveGoLive(
      next,
      company,
      role,
      ACTOR_LABELS[role],
      nowIso(),
    );
    if (!result.ok) return result.errors.join(',');
    setGoLive(result.state);
    const readiness = buildReadiness({
      company,
      goLive: result.state,
      platformSettings: finance.platformSettings,
      data: {
        driverCount: drivers.length,
        vehicleCount: ops.vehicles.length,
        demoDriverCount: DEMO_DRIVERS.length,
        demoVehicleCount: DEMO_VEHICLES.length,
        documentsTotal: documents.length,
        documentsComplete: documents.filter(
          (d) => d.status === 'valid' || d.status === 'expiring',
        ).length,
      },
    });
    audit(
      'go_live_wizard_updated',
      'settings',
      'go-live',
      `تحديث معالج الإطلاق التجريبي (الجاهزية ${readiness.percent}٪؛ الإصدار ${result.state.version}؛ دون أي قيم سرية)`,
      `Updated demo go-live wizard (readiness ${readiness.percent}%; version ${result.state.version}; no secret values)`,
    );
    return null;
  };

  /* ── Phase 7 import/export (Admin/GM only; demo state) ─────────── */
  const handleExportState = () => {
    if (!canImportExport(role)) return;
    const envelope = buildPortalExport(
      {
        drivers,
        ops,
        runs,
        finance,
        settings,
        customDocuments,
      },
      nowIso(),
    );
    const blob = new Blob([JSON.stringify(envelope, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vivantia-nova-drivers-demo-export-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    const c = portalExportCounts(envelope.state);
    audit(
      'state_exported',
      'settings',
      'drivers-portal',
      `تصدير الحالة التجريبية الكاملة JSON (${c.drivers} سائق، ${c.vehicles} مركبة، ${c.runs} مسيرة رواتب)`,
      `Exported full demo state JSON (${c.drivers} drivers, ${c.vehicles} vehicles, ${c.runs} payroll runs)`,
    );
  };

  const handleImportState = (state: PortalStateSnapshot) => {
    if (!canImportExport(role)) return;
    setDrivers(state.drivers);
    setOps(state.ops);
    setRuns(state.runs);
    setFinance(state.finance);
    // mergeSettings defends values; bump version so the Settings draft
    // re-syncs even when the imported version equals the current one.
    const merged = mergeSettings(state.settings);
    setSettings({
      ...merged,
      version: Math.max(settings.version, merged.version) + 1,
      updatedAt: nowIso(),
      updatedBy: ACTOR_LABELS[role],
    });
    setCustomDocuments(state.customDocuments);
    setSelectedId(null);
    const c = portalExportCounts(state);
    audit(
      'state_imported',
      'settings',
      'drivers-portal',
      `استيراد حالة تجريبية كاملة JSON واستبدال البيانات (${c.drivers} سائق، ${c.vehicles} مركبة، ${c.runs} مسيرة رواتب)`,
      `Imported full demo state JSON and replaced data (${c.drivers} drivers, ${c.vehicles} vehicles, ${c.runs} payroll runs)`,
    );
  };

  const handleImportDrivers = (records: DemoDriver[]) => {
    if (!canImportExport(role) || records.length === 0) return;
    setDrivers((prev) => {
      const codes = new Set(prev.map((d) => d.code.trim().toUpperCase()));
      const fresh = records.filter(
        (r) => !codes.has(r.code.trim().toUpperCase()),
      );
      return [...prev, ...fresh];
    });
    audit(
      'drivers_csv_imported',
      'settings',
      'drivers',
      `استيراد ${records.length} سائق عبر CSV (تجريبي، قيم مقنّعة فقط)`,
      `Imported ${records.length} drivers via CSV (demo, masked values only)`,
    );
  };

  const handleImportVehicles = (records: DemoVehicle[]) => {
    if (!canImportExport(role) || records.length === 0) return;
    setOps((prev) => {
      const plates = new Set(
        prev.vehicles.map((v) => v.plateEn.replace(/[\s-]/g, '').toUpperCase()),
      );
      const fresh = records.filter(
        (r) => !plates.has(r.plateEn.replace(/[\s-]/g, '').toUpperCase()),
      );
      return { ...prev, vehicles: [...prev.vehicles, ...fresh] };
    });
    // Keep the driver record's plate/model in sync for assigned vehicles.
    setDrivers((prev) =>
      prev.map((d) => {
        const vehicle = records.find((r) => r.driverId === d.id);
        return vehicle
          ? {
              ...d,
              vehiclePlate: vehicle.plateAr,
              vehicleModel: `${vehicle.make} ${vehicle.model} ${vehicle.year}`,
            }
          : d;
      }),
    );
    audit(
      'vehicles_csv_imported',
      'settings',
      'vehicles',
      `استيراد ${records.length} مركبة عبر CSV (تجريبي)`,
      `Imported ${records.length} vehicles via CSV (demo)`,
    );
  };

  const handleAddDocument = (doc: CustomDocument) => {
    setCustomDocuments((prev) => [doc, ...prev]);
    audit(
      'document_added',
      'documents',
      doc.id,
      `إضافة مستند تجريبي (بيانات وصفية فقط): ${doc.nameAr} — ${doc.ownerAr}`,
      `Added demo document (metadata only): ${doc.nameEn} — ${doc.ownerEn}`,
    );
  };

  const handleVerifyDocument = (id: string) => {
    setCustomDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, verified: true } : d)),
    );
    audit(
      'document_verified',
      'documents',
      id,
      `توثيق مستند تجريبي ${id}`,
      `Verified demo document ${id}`,
    );
  };

  const resetDemo = () => {
    try {
      window.localStorage.removeItem(OPS_STORAGE_KEY);
      window.localStorage.removeItem(PAYROLL_STORAGE_KEY);
      window.localStorage.removeItem(FINANCE_STORAGE_KEY);
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
      window.localStorage.removeItem(DOCUMENTS_STORAGE_KEY);
      window.localStorage.removeItem(DRIVERS_STORAGE_KEY);
      window.localStorage.removeItem(ALERTS_READ_STORAGE_KEY);
      window.localStorage.removeItem(REQUESTS_STORAGE_KEY);
      window.localStorage.removeItem(GO_LIVE_STORAGE_KEY);
      window.localStorage.removeItem(CONTACT_CHANNEL_STORAGE_KEY);
      window.localStorage.removeItem(RECRUITMENT_STORAGE_KEY);
      window.localStorage.removeItem(BILLING_STORAGE_KEY);
    } catch {
      // ignore
    }
    setOps(seedOps());
    setRuns(seedRuns(seedOps()));
    setFinance(seedFinance(todayIso()));
    setSettings(DEFAULT_SETTINGS);
    setCustomDocuments([]);
    setLang(DEFAULT_SETTINGS.preferences.defaultLang);
    setDrivers(DEMO_DRIVERS);
    setAlertReadIds({
      general_manager: [],
      admin: [],
      supervisor: [],
      accountant: [],
    });
    setDriverRequests([]);
    setGoLive(DEFAULT_GO_LIVE);
    setCandidates(DEMO_CANDIDATES);
    setBilling(seedBilling(todayIso()));
    setSelectedId(null);
    audit(
      'demo_reset',
      'drivers',
      'drivers-portal',
      'إعادة تعيين البيانات التجريبية',
      'Demo data reset',
    );
  };

  /** Profile updates from Phase 2 tabs sync back into operations state. */
  const handleUpdateDriver = (updated: DemoDriver) => {
    setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    // Deduction approvals in the payroll tab → violation status.
    updated.deductions
      .filter((d) => d.id.startsWith('vio-'))
      .forEach((d) => {
        const vioId = d.id.slice(4);
        setOps((prev) => ({
          ...prev,
          violations: prev.violations.map((v) =>
            v.id === vioId && v.status !== d.status
              ? { ...v, status: d.status }
              : v,
          ),
        }));
      });
    // Violations added from the profile tab → violations module.
    updated.violations
      .filter((v) => !ops.violations.some((x) => x.id === v.id))
      .forEach((v) => {
        setOps((prev) =>
          prev.violations.some((x) => x.id === v.id)
            ? prev
            : {
                ...prev,
                violations: [
                  {
                    id: v.id,
                    driverId: updated.id,
                    date: v.date,
                    type: 'internal' as const,
                    source: 'manual' as const,
                    amount: v.amount,
                    status: v.status,
                    noteAr: v.typeAr,
                    noteEn: v.typeEn,
                  },
                  ...prev.violations,
                ],
              },
        );
      });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return drivers.filter((d) => {
      if (category !== 'all' && d.category !== category) return false;
      if (platform !== 'all' && d.platform !== platform) return false;
      if (status !== 'all' && d.status !== status) return false;
      if (!q) return true;
      return [
        d.nameAr,
        d.nameEn,
        d.code,
        d.phone,
        d.vehiclePlate ?? '',
        d.cityAr,
        d.cityEn,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [drivers, query, category, platform, status]);

  const latestRun = [...runs].sort((a, b) =>
    b.period.localeCompare(a.period),
  )[0];
  const kpis = useMemo(
    () => [
      { label: t.total, value: fmt(drivers.length, lang) },
      {
        label: t.active,
        value: fmt(drivers.filter((d) => d.status === 'active').length, lang),
      },
      {
        label: t.iqamaRisk,
        value: fmt(
          drivers.filter((d) => d.iqamaExpiryInDays <= 30).length,
          lang,
        ),
        danger: true,
      },
      {
        label: t.licenseRisk,
        value: fmt(
          drivers.filter((d) => d.licenseExpiryInDays <= 30).length,
          lang,
        ),
        danger: true,
      },
      {
        label: t.noVehicle,
        value: fmt(drivers.filter((d) => !d.vehiclePlate).length, lang),
      },
      {
        // Latest payroll run total (Phase 4); falls back to live estimate.
        label: latestRun
          ? `${t.payrollEstimate} (${latestRun.period})`
          : t.payrollEstimate,
        value: seeSalary
          ? `${fmt(
              latestRun
                ? latestRun.totals.netPayroll
                : drivers.reduce(
                    (s, d) =>
                      s + payrollFor(d, d.ordersThisMonth, settings).netPayroll,
                    0,
                  ),
              lang,
            )} ${t.sar}`
          : '••••••',
        gold: true,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drivers, lang, t, seeSalary, runs, settings],
  );

  const selectedBase = drivers.find((d) => d.id === selectedId) ?? null;
  // Enrich profile with live operations data (vehicle / attendance / violations).
  const selected = useMemo(() => {
    if (!selectedBase) return null;
    const vehicle = ops.vehicles.find((v) => v.driverId === selectedBase.id);
    const summary = summarizeAttendance(
      ops.attendance,
      selectedBase.id,
      monthOf(todayIso()),
    );
    const hasAttendance = ops.attendance.some(
      (r) => r.driverId === selectedBase.id,
    );
    return {
      ...selectedBase,
      vehiclePlate: vehicle ? vehicle.plateAr : selectedBase.vehiclePlate,
      vehicleModel: vehicle
        ? `${vehicle.make} ${vehicle.model} ${vehicle.year}`
        : selectedBase.vehicleModel,
      activeDays: hasAttendance
        ? summary.present + summary.late
        : selectedBase.activeDays,
      attendanceRate: hasAttendance
        ? summary.rate
        : selectedBase.attendanceRate,
      violations: ops.violations
        .filter((v) => v.driverId === selectedBase.id)
        .map((v) => ({
          id: v.id,
          date: v.date,
          typeAr: v.noteAr,
          typeEn: v.noteEn,
          amount: v.amount,
          status: v.status === 'applied' ? ('approved' as const) : v.status,
        })),
    };
  }, [selectedBase, ops]);

  const exportCsv = () => {
    const limitedExport = isLimited(role, 'bulk_export_drivers');
    if (!can(role, 'bulk_export_drivers') && !limitedExport) return;
    audit(
      'bulk_export',
      'drivers',
      'drivers-portal',
      `تصدير CSV تجريبي (${filtered.length} سائق${limitedExport ? '، محدود بدون رواتب' : ''})`,
      `Demo CSV export (${filtered.length} drivers${limitedExport ? ', limited, no salary column' : ''})`,
    );
    const head = [
      'code',
      'name_ar',
      'name_en',
      'category',
      'platform',
      'status',
      'phone',
      'city_en',
      'vehicle_plate',
      'iqama_masked',
      'iqama_expiry',
      'license_expiry',
      'orders_month',
      ...(limitedExport ? [] : ['net_payroll_estimate_sar']),
    ];
    const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
    const rows = filtered.map((d) =>
      [
        d.code,
        d.nameAr,
        d.nameEn,
        d.category,
        d.platform,
        d.status,
        d.phone,
        d.cityEn,
        d.vehiclePlate ?? '',
        d.iqamaMasked,
        expiryDate(d.iqamaExpiryInDays),
        expiryDate(d.licenseExpiryInDays),
        d.ordersThisMonth,
        ...(limitedExport
          ? []
          : [payrollFor(d, d.ordersThisMonth, settings).netPayroll]),
      ]
        .map(esc)
        .join(','),
    );
    const blob = new Blob(
      [
        '\uFEFF# VIVANTIA NOVA drivers export — DEMO DATA\n',
        head.join(','),
        '\n',
        rows.join('\n'),
      ],
      { type: 'text/csv;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vivantia-nova-drivers-demo.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const resolvedTheme =
    settings.preferences.theme === 'system'
      ? mounted &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : settings.preferences.theme;

  if (!sessionChecked || !session) {
    return (
      <div
        dir={t.dir}
        lang={lang}
        data-vn-theme={resolvedTheme}
        className="vn-portal flex min-h-screen items-center justify-center bg-[#00261A] text-[#F8F6EE]"
      >
        <p className="text-sm font-semibold">
          VIVANTIA NOVA · {t.portal} · {t.demo}…
        </p>
      </div>
    );
  }

  /* ── Phase 10 driver self-service (own data only) ─────────────── */
  if (isDriverSession) {
    const me = ownDriver(drivers, session.driverId);
    if (!me) {
      return (
        <div
          dir={t.dir}
          lang={lang}
          data-vn-theme={resolvedTheme}
          className="vn-portal flex min-h-screen flex-col items-center justify-center gap-4 bg-[#00261A] px-4 text-center text-[#F8F6EE]"
        >
          <p className="text-sm font-semibold">
            {lang === 'ar'
              ? 'السائق التجريبي غير موجود — سجّل الخروج واختر سائقاً آخر.'
              : 'Demo driver not found — sign out and pick another driver.'}
          </p>
          <button
            type="button"
            onClick={signOut}
            className="rounded-xl bg-[#E8B04B] px-4 py-3 font-extrabold text-[#00261A]"
          >
            {p2.signOut}
          </button>
        </div>
      );
    }
    const myVehicle = ownVehicle(ops.vehicles, me.id);
    const myAlerts = ownAlerts(
      generateAlerts({
        today: todayIso(),
        documents,
        vehicles: ops.vehicles,
        drivers,
        expenses: finance.expenses,
        maintenance: finance.maintenance,
        runs,
        attendance: ops.attendance,
      }),
      me.id,
      myVehicle?.id ?? null,
    );
    const handleCheck = (action: CheckAction) => {
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const result = checkTransition(
        ops.attendance,
        me.id,
        todayIso(),
        time,
        action,
      );
      if (!result.ok) return;
      setOps((prev) => ({
        ...prev,
        attendance: [
          ...prev.attendance.filter((r) => r.id !== result.record.id),
          result.record,
        ],
      }));
      audit(
        action === 'check_in' ? 'driver_check_in' : 'driver_check_out',
        'attendance',
        result.record.id,
        `${action === 'check_in' ? 'تسجيل حضور' : 'تسجيل انصراف'} ذاتي تجريبي ${me.code} ${time}`,
        `Demo self ${action === 'check_in' ? 'check-in' : 'check-out'} ${me.code} ${time}`,
      );
    };
    const addRequest = (
      req: DriverRequest,
      detailAr: string,
      detailEn: string,
    ) => {
      setDriverRequests((prev) => [req, ...prev]);
      audit('driver_request_created', 'drivers', req.id, detailAr, detailEn);
    };
    return (
      <DriverSelfService
        lang={lang}
        onLangChange={setLang}
        theme={resolvedTheme}
        driver={me}
        vehicle={myVehicle}
        attendance={ownAttendance(ops.attendance, me.id)}
        violations={ownViolations(ops.violations, me.id)}
        runs={runs}
        settings={settings}
        alerts={myAlerts}
        requests={ownRequests(driverRequests, me.id)}
        onCheck={handleCheck}
        onRenewalRequest={(documentId, nameAr, nameEn) =>
          addRequest(
            createDriverRequest({
              id: `req-${Date.now()}`,
              driver: me,
              kind: 'document_renewal',
              documentId,
              titleAr: `طلب تجديد: ${nameAr}`,
              titleEn: `Renewal request: ${nameEn}`,
              detail: '',
              createdAt: new Date().toISOString(),
            }),
            `طلب تجديد مستند تجريبي من ${me.code}: ${nameAr}`,
            `Demo document renewal request from ${me.code}: ${nameEn}`,
          )
        }
        onContactRequest={(phone) =>
          addRequest(
            createDriverRequest({
              id: `req-${Date.now()}`,
              driver: me,
              kind: 'contact_update',
              titleAr: 'طلب تحديث رقم الجوال',
              titleEn: 'Mobile number update request',
              detail: phone,
              createdAt: new Date().toISOString(),
            }),
            `طلب تحديث تواصل تجريبي من ${me.code} (محفوظ محلياً فقط)`,
            `Demo contact update request from ${me.code} (stored locally only)`,
          )
        }
        onPrintPayslip={() =>
          audit(
            'driver_payslip_printed',
            'payroll',
            me.id,
            `طباعة قسيمة راتب ذاتية تجريبية ${me.code}`,
            `Demo self-service payslip print ${me.code}`,
          )
        }
        onSignOut={signOut}
      />
    );
  }

  return (
    <div
      dir={t.dir}
      lang={lang}
      data-vn-theme={resolvedTheme}
      className="vn-portal min-h-screen bg-[#F1F5F2] text-[#0C1F18]"
    >
      <div className="flex min-h-screen">
        {/* ── Sidebar (desktop) ─────────────────────────────── */}
        <aside className="vn-sidebar vn-no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col lg:flex">
          <div className="border-b border-[#E8B04B]/25 px-5 py-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vivantia-nova-lockup.png"
              alt="VIVANTIA NOVA"
              className="mx-auto w-40 rounded-xl"
            />
            <p className="mt-3 text-center text-sm font-semibold text-[#F8F6EE]">
              {t.portal}
            </p>
            <p className="mt-1 text-center">
              <span className="rounded-full bg-[#E8B04B] px-2.5 py-0.5 text-xs font-bold text-[#00261A]">
                {t.demo}
              </span>
            </p>
            <p className="mt-2 text-center text-xs text-[#A4B3AB]">
              {p2.signedInAs}: {p2.roles[role]}
            </p>
          </div>
          <nav aria-label={t.modules} className="flex-1 space-y-1 px-3 py-4">
            {t.moduleNames.map((name, i) => {
              const Icon = MODULE_ICONS[i]!;
              const enabled = ENABLED_MODULES.has(i);
              const isActive = activeModule === i && !selected;
              return (
                <button
                  key={name}
                  type="button"
                  disabled={!enabled}
                  data-module={i}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    setActiveModule(i);
                    setSelectedId(null);
                  }}
                  className={
                    isActive
                      ? 'flex w-full items-center gap-3 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-start text-sm font-bold text-[#00261A]'
                      : enabled
                        ? 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-semibold text-[#F8F6EE] hover:bg-white/10'
                        : 'flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm text-[#A4B3AB] opacity-70'
                  }
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="flex-1">{name}</span>
                </button>
              );
            })}
          </nav>
          <p className="px-5 pb-5 text-center text-[11px] tracking-[0.25em] text-[#A4B3AB]">
            VIVANTIA NOVA
          </p>
        </aside>

        {/* ── Main column ───────────────────────────────────── */}
        <div className="min-w-0 flex-1">
          <header className="vn-no-print sticky top-0 z-20 border-b border-[#E1E8E4] bg-white/95 backdrop-blur">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/vivantia-nova-mark.png"
                alt="VIVANTIA NOVA"
                className="h-11 w-12 rounded-lg object-cover max-[480px]:hidden lg:hidden"
              />
              <div className="min-w-0">
                <h1 className="text-base font-bold leading-tight text-[#0B4A36] sm:truncate sm:text-xl">
                  {selected
                    ? lang === 'ar'
                      ? selected.nameAr
                      : selected.nameEn
                    : (t.moduleNames[activeModule] ?? t.portal)}
                </h1>
                <p className="hidden text-xs text-[#6B7C74] sm:block">
                  {t.brand} · {t.demo}
                </p>
              </div>
              <div className="ms-auto flex items-center gap-2">
                <label className="relative hidden md:block">
                  <Search
                    className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
                    aria-hidden
                  />
                  <input
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSelectedId(null);
                      setActiveModule(1);
                    }}
                    placeholder={t.search}
                    className="w-52 rounded-xl border border-[#E1E8E4] bg-[#F1F5F2] py-2 pe-3 ps-9 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50 xl:w-64"
                  />
                </label>
                <NotificationsBell
                  lang={lang}
                  role={role}
                  alerts={roleAlerts}
                  handlers={alertHandlers}
                />
                <div
                  className="flex overflow-hidden rounded-xl border border-[#0B4A36] text-sm font-bold"
                  role="group"
                  aria-label="Language / اللغة"
                >
                  {(['ar', 'en'] as Lang[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLang(l)}
                      aria-pressed={lang === l}
                      className={
                        lang === l
                          ? 'bg-[#0B4A36] px-3 py-2 text-[#F8F6EE]'
                          : 'bg-white px-3 py-2 text-[#0B4A36]'
                      }
                    >
                      {l === 'ar' ? 'عربي' : 'EN'}
                    </button>
                  ))}
                </div>
                <label className="hidden items-center gap-2 text-xs font-semibold text-[#0B4A36] sm:flex">
                  <span className="hidden 2xl:inline">{p2.switchRole}</span>
                  <select
                    data-testid="role-switcher"
                    value={role}
                    onChange={(e) => switchRole(e.target.value as Role)}
                    aria-label={p2.switchRole}
                    className="max-w-40 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-2 py-2 text-sm font-bold text-[#00261A] outline-none"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {p2.roles[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={signOut}
                  className="flex items-center gap-1.5 rounded-xl border border-[#0B4A36] bg-white px-3 py-2 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
                >
                  <LogOut className="size-4" aria-hidden />
                  <span className="hidden whitespace-nowrap sm:inline">
                    {p2.signOut}
                  </span>
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 px-4 pb-2 sm:hidden">
              <span className="text-xs font-semibold text-[#0B4A36]">
                {p2.switchRole}
              </span>
              <select
                value={role}
                onChange={(e) => switchRole(e.target.value as Role)}
                aria-label={p2.switchRole}
                className="rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-2 py-1.5 text-sm font-bold text-[#00261A] outline-none"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {p2.roles[r]}
                  </option>
                ))}
              </select>
            </div>
            {/* Mobile module strip */}
            <nav
              aria-label={t.modules}
              className="flex gap-2 overflow-x-auto px-4 pb-3 lg:hidden"
            >
              {t.moduleNames.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  disabled={!ENABLED_MODULES.has(i)}
                  data-module={i}
                  onClick={() => {
                    setActiveModule(i);
                    setSelectedId(null);
                  }}
                  className={
                    activeModule === i && !selected
                      ? 'shrink-0 rounded-full bg-[#0B4A36] px-3 py-1.5 text-xs font-bold text-[#F8F6EE]'
                      : ENABLED_MODULES.has(i)
                        ? 'shrink-0 rounded-full bg-[#EEF5F1] px-3 py-1.5 text-xs font-bold text-[#0B4A36]'
                        : 'shrink-0 rounded-full bg-[#F1F5F2] px-3 py-1.5 text-xs text-[#6B7C74]'
                  }
                >
                  {name}
                </button>
              ))}
            </nav>
          </header>

          <main className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">
            <div
              role="alert"
              className="vn-no-print mb-5 flex items-start gap-3 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm text-[#5c430f]"
            >
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p className="flex-1">
                <strong>{t.demo}.</strong> {t.demoNote}
              </p>
              <button
                type="button"
                onClick={resetDemo}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#0B4A36] bg-white px-3 py-1.5 text-xs font-bold text-[#0B4A36] hover:bg-[#EEF5F1]"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                {lang === 'ar' ? 'إعادة تعيين التجريبي' : 'Reset demo'}
              </button>
            </div>

            {selected ? (
              <DriverProfile
                key={selected.id}
                driver={selected}
                lang={lang}
                role={role}
                auditLog={auditLog}
                onBack={() => setSelectedId(null)}
                onUpdateDriver={handleUpdateDriver}
                onAudit={audit}
                payrollRuns={runs}
                finance={finance}
                settings={settings}
              />
            ) : activeModule === 12 ? (
              <NotificationsModule
                lang={lang}
                role={role}
                alerts={roleAlerts}
                handlers={alertHandlers}
                driverRequests={requestsForAdmin(driverRequests, role)}
                onResolveDriverRequest={(id) => {
                  setDriverRequests((prev) =>
                    prev.map((r) =>
                      r.id === id ? { ...r, status: 'done' as const } : r,
                    ),
                  );
                  audit(
                    'driver_request_done',
                    'drivers',
                    id,
                    `تعليم طلب سائق تجريبي كمنجز ${id}`,
                    `Marked demo driver request done ${id}`,
                  );
                }}
              />
            ) : activeModule === 13 ? (
              <AuditModule
                lang={lang}
                role={role}
                auditLog={auditLog}
                onAudit={audit}
              />
            ) : activeModule === 14 ? (
              <PrintCenterModule
                lang={lang}
                role={role}
                drivers={drivers}
                vehicles={ops.vehicles}
                runs={runs}
                finance={finance}
                documents={documents}
                attendance={ops.attendance}
                violations={ops.violations}
                settings={settings}
                onAudit={audit}
              />
            ) : activeModule === 15 ? (
              <AnalyticsModule
                lang={lang}
                role={role}
                drivers={drivers}
                vehicles={ops.vehicles}
                runs={runs}
                finance={finance}
                documents={documents}
                attendance={ops.attendance}
                settings={settings}
                onAudit={audit}
              />
            ) : activeModule === 16 ? (
              <RecruitmentModule
                lang={lang}
                role={role}
                candidates={candidates}
                onUpdateCandidate={(candidate, action, detailAr, detailEn) => {
                  setCandidates((prev) =>
                    prev.map((c) => (c.id === candidate.id ? candidate : c)),
                  );
                  audit(
                    action,
                    'recruitment',
                    candidate.id,
                    detailAr,
                    detailEn,
                  );
                }}
                onAddCandidates={(added, detailEn) => {
                  setCandidates((prev) => [...added, ...prev]);
                  audit(
                    'candidate_added',
                    'recruitment',
                    added.map((c) => c.id).join(','),
                    `إضافة ${added.length} مرشح تجريبي`,
                    detailEn,
                  );
                }}
                onDeleteCandidate={(candidate) => {
                  setCandidates((prev) =>
                    prev.filter((c) => c.id !== candidate.id),
                  );
                  audit(
                    'candidate_deleted',
                    'recruitment',
                    candidate.id,
                    `حذف مرشح تجريبي ${candidate.code}`,
                    `Deleted demo candidate ${candidate.code}`,
                  );
                }}
                onConvertCandidate={(candidate) => {
                  const result = convertToDriver(
                    candidate,
                    role,
                    drivers.length,
                    todayIso(),
                  );
                  if (!result.ok || !result.driver || !result.candidate) {
                    return { ok: false, error: result.error };
                  }
                  setDrivers((prev) => [result.driver!, ...prev]);
                  setCandidates((prev) =>
                    prev.map((c) =>
                      c.id === candidate.id ? result.candidate! : c,
                    ),
                  );
                  audit(
                    'candidate_converted_to_driver',
                    'recruitment',
                    candidate.id,
                    `تحويل مرشح تجريبي ${candidate.code} إلى سائق ${result.driver.code} (غير مفعّل، حقول REQUIRED)`,
                    `Converted demo candidate ${candidate.code} to driver ${result.driver.code} (inactive, REQUIRED fields flagged)`,
                  );
                  return { ok: true, driverCode: result.driver.code };
                }}
                onAudit={audit}
              />
            ) : activeModule === 17 ? (
              <ContractsModule
                lang={lang}
                role={role}
                state={billing}
                drivers={drivers}
                onChange={(next, action, entityId, detailAr, detailEn) => {
                  setBilling(next);
                  audit(action, 'contracts', entityId, detailAr, detailEn);
                }}
                onAudit={audit}
              />
            ) : activeModule === 0 ? (
              <DashboardModule
                lang={lang}
                role={role}
                drivers={drivers}
                vehicles={ops.vehicles}
                runs={runs}
                finance={finance}
                documents={documents}
                auditLog={auditLog}
                moduleNames={t.moduleNames}
                onNavigate={(i) => {
                  setActiveModule(i);
                  setSelectedId(null);
                }}
              />
            ) : activeModule === 9 ? (
              <DocumentsModule
                lang={lang}
                role={role}
                documents={documents}
                drivers={drivers}
                vehicles={ops.vehicles}
                companyNameAr={settings.company.nameAr}
                companyNameEn={settings.company.nameEn}
                onAdd={handleAddDocument}
                onVerify={handleVerifyDocument}
                onAudit={audit}
              />
            ) : activeModule === 11 ? (
              <SettingsModule
                lang={lang}
                role={role}
                settings={settings}
                platformSettings={finance.platformSettings}
                onSave={handleSaveSettings}
                onNavigate={(i) => {
                  setActiveModule(i);
                  setSelectedId(null);
                }}
                onResetDemo={resetDemo}
                existingDrivers={drivers}
                existingVehicles={ops.vehicles}
                onExportState={handleExportState}
                onImportState={handleImportState}
                onImportDrivers={handleImportDrivers}
                onImportVehicles={handleImportVehicles}
                onAudit={audit}
                goLive={goLive}
                onSaveGoLive={handleSaveGoLive}
                goLiveData={{
                  driverCount: drivers.length,
                  vehicleCount: ops.vehicles.length,
                  demoDriverCount: DEMO_DRIVERS.length,
                  demoVehicleCount: DEMO_VEHICLES.length,
                  documentsTotal: documents.length,
                  documentsComplete: documents.filter(
                    (d) => d.status === 'valid' || d.status === 'expiring',
                  ).length,
                }}
              />
            ) : activeModule === 4 ? (
              <PayrollModule
                lang={lang}
                role={role}
                runs={runs}
                onAudit={audit}
                {...payrollHandlers}
              />
            ) : activeModule === 6 ? (
              <ExpensesModule {...financeProps} />
            ) : activeModule === 7 ? (
              <MaintenanceModule {...financeProps} />
            ) : activeModule === 8 ? (
              <PlatformsModule {...financeProps} />
            ) : activeModule === 10 ? (
              <ReportsModule
                lang={lang}
                role={role}
                runs={runs}
                drivers={drivers}
                vehicles={ops.vehicles}
                violations={ops.violations}
                finance={finance}
                onAudit={audit}
              />
            ) : activeModule === 2 ? (
              <VehiclesModule {...opsProps} />
            ) : activeModule === 3 ? (
              <AttendanceModule {...opsProps} />
            ) : activeModule === 5 ? (
              <ViolationsModule {...opsProps} />
            ) : (
              <>
                {/* KPI row */}
                <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                  {kpis.map((k) => (
                    <div
                      key={k.label}
                      className="rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm"
                    >
                      <p className="text-xs font-medium text-[#6B7C74]">
                        {k.label}
                      </p>
                      <p
                        className={`mt-1 truncate text-xl font-extrabold sm:text-2xl ${
                          k.danger
                            ? 'text-red-700'
                            : k.gold
                              ? 'text-[#0B4A36]'
                              : 'text-[#0C1F18]'
                        }`}
                      >
                        {k.value}
                      </p>
                      {k.gold && (
                        <span className="mt-1 block h-1 w-10 rounded bg-[#E8B04B]" />
                      )}
                    </div>
                  ))}
                </section>

                {/* Toolbar + filters */}
                <section className="vn-no-print mb-4 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="relative min-w-52 flex-1 md:hidden">
                      <Search
                        className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
                        aria-hidden
                      />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t.search}
                        className="w-full rounded-xl border border-[#E1E8E4] bg-[#F1F5F2] py-2.5 pe-3 ps-9 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
                      />
                    </label>
                    <FilterSelect
                      label={t.category}
                      value={category}
                      onChange={(v) => setCategory(v as typeof category)}
                      options={[
                        ['all', t.all],
                        ['sponsored_t1', t.t1],
                        ['sponsored_t2', t.t2],
                        ['freelancer', t.freelancer],
                      ]}
                    />
                    <FilterSelect
                      label={t.platform}
                      value={platform}
                      onChange={(v) => setPlatform(v as typeof platform)}
                      options={[['all', t.all], ...Object.entries(t.platforms)]}
                    />
                    <FilterSelect
                      label={t.status}
                      value={status}
                      onChange={(v) => setStatus(v as typeof status)}
                      options={[['all', t.all], ...Object.entries(t.statuses)]}
                    />
                    <div className="ms-auto flex gap-2">
                      <button
                        type="button"
                        onClick={exportCsv}
                        disabled={
                          !can(role, 'bulk_export_drivers') &&
                          !isLimited(role, 'bulk_export_drivers')
                        }
                        title={
                          isLimited(role, 'bulk_export_drivers')
                            ? p2.exportLimited
                            : p2.restricted
                        }
                        className="flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Download className="size-4" aria-hidden />
                        {t.exportCsv}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWizardOpen(true)}
                        disabled={!can(role, 'create_driver')}
                        title={p2.restricted}
                        className="flex items-center gap-2 rounded-xl bg-[#E8B04B] px-3 py-2.5 text-sm font-bold text-[#00261A] hover:bg-[#D39C3A] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="size-4" aria-hidden />
                        {t.addDriver}
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[#6B7C74]">
                    {fmt(filtered.length, lang)} {t.results}
                  </p>
                </section>

                {/* Table (desktop) */}
                <section className="hidden overflow-x-auto rounded-2xl border border-[#E1E8E4] bg-white shadow-sm md:block">
                  <table className="w-full min-w-[980px] text-sm">
                    <thead>
                      <tr className="bg-[#0B4A36] text-start text-[#F8F6EE]">
                        {[
                          t.driver,
                          t.code,
                          t.category,
                          t.platform,
                          t.vehicle,
                          t.iqama,
                          t.license,
                          t.orders,
                          t.netEstimate,
                          t.status,
                        ].map((h) => (
                          <th
                            key={h}
                            className="px-4 py-3 text-start font-semibold"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((d) => (
                        <tr
                          key={d.id}
                          onClick={() => setSelectedId(d.id)}
                          className="cursor-pointer border-t border-[#E1E8E4] hover:bg-[#EEF5F1]"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <Avatar driver={d} lang={lang} />
                              <div>
                                <p className="font-bold">
                                  {lang === 'ar' ? d.nameAr : d.nameEn}
                                </p>
                                <p className="text-xs text-[#6B7C74]" dir="ltr">
                                  {d.phone}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                            {d.code}
                          </td>
                          <td className="px-4 py-3">
                            <CategoryBadge driver={d} lang={lang} />
                          </td>
                          <td className="px-4 py-3">
                            {t.platforms[d.platform]}
                          </td>
                          <td className="px-4 py-3">
                            {d.vehiclePlate ?? '—'}
                            {d.vehicleModel && (
                              <span className="block text-xs text-[#6B7C74]">
                                {d.vehicleModel}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <ExpiryBadge
                              days={d.iqamaExpiryInDays}
                              lang={lang}
                            />
                            <span className="block text-xs text-[#6B7C74]">
                              {d.iqamaMasked}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <ExpiryBadge
                              days={d.licenseExpiryInDays}
                              lang={lang}
                            />
                          </td>
                          <td className="px-4 py-3 font-semibold">
                            {fmt(d.ordersThisMonth, lang)}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#0B4A36]">
                            {seeSalary
                              ? `${fmt(payrollFor(d).netPayroll, lang)} ${t.sar}`
                              : '••••••'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge driver={d} lang={lang} />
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

                {/* Cards (mobile) */}
                <section className="space-y-3 md:hidden">
                  {filtered.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedId(d.id)}
                      className="w-full rounded-2xl border border-[#E1E8E4] bg-white p-4 text-start shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar driver={d} lang={lang} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">
                            {lang === 'ar' ? d.nameAr : d.nameEn}
                          </p>
                          <p className="text-xs text-[#6B7C74]">
                            {d.code} · {t.platforms[d.platform]} ·{' '}
                            {d.vehiclePlate ?? '—'}
                          </p>
                        </div>
                        <StatusBadge driver={d} lang={lang} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <CategoryBadge driver={d} lang={lang} />
                        <ExpiryBadge days={d.iqamaExpiryInDays} lang={lang} />
                        <span className="ms-auto font-bold text-[#0B4A36]">
                          {fmt(d.ordersThisMonth, lang)}
                          {seeSalary
                            ? ` · ${fmt(payrollFor(d).netPayroll, lang)} ${t.sar}`
                            : ' · ••••••'}
                        </span>
                      </div>
                    </button>
                  ))}
                  {filtered.length === 0 && (
                    <p className="rounded-2xl bg-white p-8 text-center text-sm text-[#6B7C74]">
                      {t.noResults}
                    </p>
                  )}
                </section>
              </>
            )}
          </main>

          <footer className="vn-no-print mt-4 bg-[#00261A] px-6 py-5 text-center text-xs text-[#A4B3AB]">
            <span className="font-bold tracking-[0.25em] text-[#E8B04B]">
              VIVANTIA NOVA
            </span>{' '}
            · {t.portal} · {t.demo}
          </footer>
        </div>
      </div>

      {wizardOpen && (
        <CreateDriverWizard
          lang={lang}
          existingCount={drivers.length}
          onClose={() => setWizardOpen(false)}
          onCreate={(driver) => {
            audit(
              'driver_created',
              'drivers',
              driver.id,
              `إنشاء سائق تجريبي ${driver.code}`,
              `Created demo driver ${driver.code}`,
            );
            setDrivers((prev) => [driver, ...prev]);
            setWizardOpen(false);
            setSelectedId(driver.id);
          }}
        />
      )}
    </div>
  );
}

function FilterSelect({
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

export function initials(driver: DemoDriver, lang: Lang) {
  const name = (lang === 'ar' ? driver.nameAr : driver.nameEn)
    .replace(/\(.*?\)/g, '')
    .trim();
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
}

export function Avatar({
  driver,
  lang,
  large = false,
}: {
  driver: DemoDriver;
  lang: Lang;
  large?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`vn-gold-ring flex shrink-0 items-center justify-center rounded-full bg-[#0B4A36] font-bold text-[#F8F6EE] ${
        large ? 'size-24 text-3xl' : 'size-11 text-sm'
      }`}
    >
      {initials(driver, lang)}
    </span>
  );
}

export function CategoryBadge({
  driver,
  lang,
}: {
  driver: DemoDriver;
  lang: Lang;
}) {
  const t = L[lang];
  const label =
    driver.category === 'sponsored_t1'
      ? t.t1
      : driver.category === 'sponsored_t2'
        ? t.t2
        : t.freelancer;
  return (
    <span className="inline-block rounded-full bg-[#EEF5F1] px-2.5 py-1 text-xs font-bold text-[#0B4A36] ring-1 ring-[#0B4A36]/20">
      {label}
    </span>
  );
}

export function StatusBadge({
  driver,
  lang,
}: {
  driver: DemoDriver;
  lang: Lang;
}) {
  const t = L[lang];
  const cls =
    driver.status === 'active'
      ? 'bg-emerald-100 text-emerald-900'
      : driver.status === 'suspended'
        ? 'bg-red-100 text-red-900'
        : driver.status === 'on_leave'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-gray-200 text-gray-700';
  return (
    <span
      className={`inline-block shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}
    >
      {t.statuses[driver.status]}
    </span>
  );
}

export function ExpiryBadge({ days, lang }: { days: number; lang: Lang }) {
  const t = L[lang];
  const risk = expiryRisk(days);
  const cls =
    risk === 'ok'
      ? 'bg-emerald-100 text-emerald-900'
      : risk === 'warning'
        ? 'bg-amber-100 text-amber-900'
        : 'bg-red-100 text-red-900';
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}
      title={expiryDate(days)}
    >
      {days < 0
        ? `${t.expired} ${fmt(-days, lang)}`
        : `${fmt(days, lang)} ${t.daysLeft}`}
    </span>
  );
}

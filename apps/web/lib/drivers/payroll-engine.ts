/**
 * VIVANTIA NOVA — Drivers payroll engine (master prompt v3.0, Parts 5 + 9).
 *
 * Pure TypeScript, no imports, no I/O: the same module runs in the browser
 * (live recalculation in the profile) and under `node --test`.
 *
 * Rules (exact, do not "improve"):
 * - Sponsored T1: base 2000 SAR, target 450 orders, +9 SAR per extra order,
 *   -7 SAR per missing order.
 * - Sponsored T2: package 3200 SAR, threshold 400 orders; below threshold a
 *   single 1700 SAR car-rent deduction ONLY — never a per-order deduction.
 * - Freelancer: fully admin-configurable (fixed | per_order | hybrid, rates,
 *   bonus/deduction caps, floor, apply-flags per deduction source).
 * - Only approved/applied deductions count toward net. Pending deductions are
 *   advisory (reported, never subtracted). Rejected never count.
 * - Net never falls below the minimum floor.
 */

export type DriverCategory = 'sponsored_t1' | 'sponsored_t2' | 'freelancer';

export type DeductionSource =
  | 'violations'
  | 'penalties'
  | 'vehicle_damage'
  | 'maintenance'
  | 'advance'
  | 'absence'
  | 'misc';

export type DeductionStatus = 'pending' | 'approved' | 'rejected' | 'applied';

export interface PayrollDeduction {
  id: string;
  source: DeductionSource;
  /** SAR, positive number. */
  amount: number;
  reason: string;
  status: DeductionStatus;
  sourceRecordId?: string;
  approvedBy?: string;
  appliedDate?: string;
}

export type FreelancerPayType = 'fixed' | 'per_order' | 'hybrid';

export interface FreelancerRule {
  payType: FreelancerPayType;
  /** Fixed base (fixed/hybrid) in SAR. */
  baseAmount: number;
  /** SAR per order (per_order/hybrid). */
  perOrderRate: number;
  /** Optional target; bonus/under-target rates apply around it. */
  targetOrders?: number;
  extraOrderRate?: number;
  underTargetRate?: number;
  /** Optional caps (SAR). */
  bonusCap?: number;
  deductionCap?: number;
  /** Fixed package deduction (e.g. vehicle) in SAR, if applicable. */
  fixedPackageDeduction?: number;
  minimumNetFloor: number;
  /** Which deduction sources are applied for this driver. */
  apply: Record<DeductionSource, boolean>;
  petrolResponsibility: 'company' | 'driver';
  accommodationIncluded: boolean;
  vehicleProvided: boolean;
  notes?: string;
}

export interface PayrollRule {
  /** T1 base / T2 package overrides; defaults are the spec values. */
  baseAmount?: number;
  targetOrders?: number;
  extraOrderRate?: number;
  underTargetRate?: number;
  thresholdOrders?: number;
  carRentDeduction?: number;
  minimumNetFloor?: number;
  freelancer?: FreelancerRule;
}

export interface PayrollInput {
  category: DriverCategory;
  ordersAchieved: number;
  deductions: PayrollDeduction[];
  rule?: PayrollRule;
}

export interface PayrollLine {
  key: string;
  amount: number; // signed SAR
  detail: string;
}

export interface PayrollResult {
  category: DriverCategory;
  ordersAchieved: number;
  baseAmount: number;
  ordersBonus: number;
  ordersDeduction: number;
  packageDeduction: number;
  appliedDeductions: PayrollDeduction[];
  /** Pending deductions: advisory only, NOT subtracted. */
  advisoryDeductions: PayrollDeduction[];
  otherDeductionsTotal: number;
  totalDeductions: number;
  grossEarnings: number;
  netBeforeFloor: number;
  minimumNetFloor: number;
  minimumFloorApplied: boolean;
  netPayroll: number;
  lines: PayrollLine[];
  calculationSteps: string[];
}

export const T1_DEFAULTS = {
  baseAmount: 2000,
  targetOrders: 450,
  extraOrderRate: 9,
  underTargetRate: 7,
} as const;

export const T2_DEFAULTS = {
  packageAmount: 3200,
  thresholdOrders: 400,
  carRentDeduction: 1700,
} as const;

export const DEFAULT_FREELANCER_RULE: FreelancerRule = {
  payType: 'hybrid',
  baseAmount: 1200,
  perOrderRate: 4,
  targetOrders: 350,
  extraOrderRate: 6,
  underTargetRate: 0,
  bonusCap: 900,
  deductionCap: 600,
  fixedPackageDeduction: 0,
  minimumNetFloor: 500,
  apply: {
    violations: true,
    penalties: true,
    vehicle_damage: true,
    maintenance: false,
    advance: true,
    absence: true,
    misc: true,
  },
  petrolResponsibility: 'driver',
  accommodationIncluded: false,
  vehicleProvided: false,
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function calculateDriverPayroll(input: PayrollInput): PayrollResult {
  const { category, deductions } = input;
  const rule = input.rule ?? {};
  const orders = Math.max(0, Math.floor(input.ordersAchieved || 0));
  const steps: string[] = [];
  const lines: PayrollLine[] = [];

  let baseAmount = 0;
  let ordersBonus = 0;
  let ordersDeduction = 0;
  let packageDeduction = 0;
  let floor = rule.minimumNetFloor ?? 0;

  if (category === 'sponsored_t1') {
    baseAmount = rule.baseAmount ?? T1_DEFAULTS.baseAmount;
    const target = rule.targetOrders ?? T1_DEFAULTS.targetOrders;
    const bonusRate = rule.extraOrderRate ?? T1_DEFAULTS.extraOrderRate;
    const deductRate = rule.underTargetRate ?? T1_DEFAULTS.underTargetRate;
    steps.push(
      `T1 base ${baseAmount} SAR · target ${target} · achieved ${orders}`,
    );
    lines.push({ key: 'base', amount: baseAmount, detail: `Base salary` });
    if (orders > target) {
      ordersBonus = (orders - target) * bonusRate;
      steps.push(
        `Bonus (${orders} - ${target}) × ${bonusRate} = +${ordersBonus} SAR`,
      );
      lines.push({
        key: 'orders_bonus',
        amount: ordersBonus,
        detail: `(${orders} - ${target}) × ${bonusRate} SAR`,
      });
    } else if (orders < target) {
      ordersDeduction = (target - orders) * deductRate;
      steps.push(
        `Under-target (${target} - ${orders}) × ${deductRate} = -${ordersDeduction} SAR`,
      );
      lines.push({
        key: 'orders_deduction',
        amount: -ordersDeduction,
        detail: `(${target} - ${orders}) × ${deductRate} SAR`,
      });
    } else {
      steps.push('Orders exactly at target — no adjustment');
    }
  } else if (category === 'sponsored_t2') {
    baseAmount = rule.baseAmount ?? T2_DEFAULTS.packageAmount;
    const threshold = rule.thresholdOrders ?? T2_DEFAULTS.thresholdOrders;
    const carRent = rule.carRentDeduction ?? T2_DEFAULTS.carRentDeduction;
    steps.push(
      `T2 package ${baseAmount} SAR · threshold ${threshold} · achieved ${orders}`,
    );
    lines.push({ key: 'base', amount: baseAmount, detail: 'Full package' });
    if (orders < threshold) {
      // Car-rent deduction ONLY. There is deliberately no per-order term.
      packageDeduction = carRent;
      steps.push(
        `Below threshold → car-rent deduction -${carRent} SAR (no per-order deduction for T2)`,
      );
      lines.push({
        key: 'package_deduction',
        amount: -packageDeduction,
        detail: `Below ${threshold} orders — car rent`,
      });
    } else {
      steps.push('At/above threshold — no package deduction');
    }
  } else {
    const fr = rule.freelancer ?? DEFAULT_FREELANCER_RULE;
    floor = rule.minimumNetFloor ?? fr.minimumNetFloor;
    const fixedPart = fr.payType === 'per_order' ? 0 : fr.baseAmount;
    const perOrderPart = fr.payType === 'fixed' ? 0 : orders * fr.perOrderRate;
    baseAmount = fixedPart + perOrderPart;
    steps.push(
      `Freelancer ${fr.payType}: fixed ${fixedPart} + ${orders} × ${fr.perOrderRate} = ${baseAmount} SAR`,
    );
    if (fixedPart > 0)
      lines.push({ key: 'base', amount: fixedPart, detail: 'Fixed base' });
    if (perOrderPart > 0)
      lines.push({
        key: 'per_order',
        amount: perOrderPart,
        detail: `${orders} × ${fr.perOrderRate} SAR`,
      });

    const target = fr.targetOrders ?? 0;
    if (target > 0 && orders > target && (fr.extraOrderRate ?? 0) > 0) {
      ordersBonus = (orders - target) * (fr.extraOrderRate ?? 0);
      if (fr.bonusCap !== undefined && ordersBonus > fr.bonusCap) {
        steps.push(`Bonus capped at ${fr.bonusCap} SAR (was ${ordersBonus})`);
        ordersBonus = fr.bonusCap;
      }
      steps.push(
        `Bonus (${orders} - ${target}) × ${fr.extraOrderRate} = +${ordersBonus} SAR`,
      );
      lines.push({
        key: 'orders_bonus',
        amount: ordersBonus,
        detail: `(${orders} - ${target}) × ${fr.extraOrderRate} SAR`,
      });
    }
    if (target > 0 && orders < target && (fr.underTargetRate ?? 0) > 0) {
      ordersDeduction = (target - orders) * (fr.underTargetRate ?? 0);
      if (fr.deductionCap !== undefined && ordersDeduction > fr.deductionCap) {
        steps.push(
          `Under-target deduction capped at ${fr.deductionCap} SAR (was ${ordersDeduction})`,
        );
        ordersDeduction = fr.deductionCap;
      }
      steps.push(
        `Under-target (${target} - ${orders}) × ${fr.underTargetRate} = -${ordersDeduction} SAR`,
      );
      lines.push({
        key: 'orders_deduction',
        amount: -ordersDeduction,
        detail: `(${target} - ${orders}) × ${fr.underTargetRate} SAR`,
      });
    }
    packageDeduction = fr.fixedPackageDeduction ?? 0;
    if (packageDeduction > 0) {
      steps.push(`Fixed package deduction -${packageDeduction} SAR`);
      lines.push({
        key: 'package_deduction',
        amount: -packageDeduction,
        detail: 'Fixed package deduction',
      });
    }
  }

  // Approved/applied only. For freelancers, per-source apply flags gate too.
  const frApply =
    category === 'freelancer'
      ? (rule.freelancer ?? DEFAULT_FREELANCER_RULE).apply
      : null;
  const appliedDeductions = deductions.filter(
    (d) =>
      (d.status === 'approved' || d.status === 'applied') &&
      (frApply ? frApply[d.source] : true),
  );
  const advisoryDeductions = deductions.filter((d) => d.status === 'pending');
  const otherDeductionsTotal = round2(
    appliedDeductions.reduce((s, d) => s + Math.max(0, d.amount), 0),
  );
  for (const d of appliedDeductions) {
    steps.push(`${d.source}: -${d.amount} SAR — ${d.reason}`);
    lines.push({
      key: `deduction_${d.id}`,
      amount: -Math.max(0, d.amount),
      detail: d.reason,
    });
  }
  if (advisoryDeductions.length > 0) {
    steps.push(
      `${advisoryDeductions.length} pending deduction(s) shown as advisory only — not subtracted`,
    );
  }

  const grossEarnings = round2(baseAmount + ordersBonus);
  const totalDeductions = round2(
    packageDeduction + ordersDeduction + otherDeductionsTotal,
  );
  const netBeforeFloor = round2(grossEarnings - totalDeductions);
  const minimumFloorApplied = netBeforeFloor < floor;
  const netPayroll = minimumFloorApplied ? floor : netBeforeFloor;
  if (minimumFloorApplied)
    steps.push(
      `Net ${netBeforeFloor} below floor ${floor} SAR — floor applied`,
    );
  steps.push(`NET PAYROLL: ${netPayroll} SAR`);

  return {
    category,
    ordersAchieved: orders,
    baseAmount: round2(baseAmount),
    ordersBonus: round2(ordersBonus),
    ordersDeduction: round2(ordersDeduction),
    packageDeduction: round2(packageDeduction),
    appliedDeductions,
    advisoryDeductions,
    otherDeductionsTotal,
    totalDeductions,
    grossEarnings,
    netBeforeFloor,
    minimumNetFloor: floor,
    minimumFloorApplied,
    netPayroll,
    lines,
    calculationSteps: steps,
  };
}

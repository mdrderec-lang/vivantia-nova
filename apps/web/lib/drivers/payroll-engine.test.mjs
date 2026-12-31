/**
 * Payroll engine tests — zero new dependencies.
 * Run: node --test apps/web/lib/drivers/payroll-engine.test.mjs
 * (Node >= 22 strips types from the imported .ts module.)
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calculateDriverPayroll } from './payroll-engine.ts';

const ded = (over) => ({
  id: 'd1',
  source: 'violations',
  amount: 100,
  reason: 'test',
  status: 'approved',
  ...over,
});

test('T1 above target: 2000 + 50×9 = 2450', () => {
  const r = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 500,
    deductions: [],
  });
  assert.equal(r.ordersBonus, 450);
  assert.equal(r.netPayroll, 2450);
});

test('T1 below target: 2000 - 50×7 = 1650', () => {
  const r = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 400,
    deductions: [],
  });
  assert.equal(r.ordersDeduction, 350);
  assert.equal(r.netPayroll, 1650);
});

test('T1 exactly at target: 2000', () => {
  const r = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 450,
    deductions: [],
  });
  assert.equal(r.netPayroll, 2000);
});

test('T2 at/above threshold: full 3200, no deduction', () => {
  for (const orders of [400, 401, 600]) {
    const r = calculateDriverPayroll({
      category: 'sponsored_t2',
      ordersAchieved: orders,
      deductions: [],
    });
    assert.equal(r.packageDeduction, 0);
    assert.equal(r.netPayroll, 3200);
  }
});

test('T2 below threshold: 3200 - 1700 car rent ONLY, never per-order', () => {
  for (const orders of [0, 200, 399]) {
    const r = calculateDriverPayroll({
      category: 'sponsored_t2',
      ordersAchieved: orders,
      deductions: [],
    });
    assert.equal(r.packageDeduction, 1700, `orders=${orders}`);
    assert.equal(r.ordersDeduction, 0, `orders=${orders}`);
    assert.equal(r.netPayroll, 1500, `orders=${orders}`);
  }
});

test('Freelancer hybrid with caps and apply-flags', () => {
  const rule = {
    freelancer: {
      payType: 'hybrid',
      baseAmount: 1000,
      perOrderRate: 5,
      targetOrders: 300,
      extraOrderRate: 10,
      underTargetRate: 0,
      bonusCap: 500,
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
    },
  };
  // 1000 + 400×5 = 3000 base; bonus (400-300)×10=1000 capped to 500;
  // approved violations 200 counts, approved maintenance 300 does NOT (flag off).
  const r = calculateDriverPayroll({
    category: 'freelancer',
    ordersAchieved: 400,
    rule,
    deductions: [
      ded({ id: 'a', source: 'violations', amount: 200 }),
      ded({ id: 'b', source: 'maintenance', amount: 300 }),
    ],
  });
  assert.equal(r.baseAmount, 3000);
  assert.equal(r.ordersBonus, 500);
  assert.equal(r.otherDeductionsTotal, 200);
  assert.equal(r.netPayroll, 3300);
});

test('Freelancer per_order and fixed modes', () => {
  const base = {
    targetOrders: 0,
    minimumNetFloor: 0,
    apply: {
      violations: true,
      penalties: true,
      vehicle_damage: true,
      maintenance: true,
      advance: true,
      absence: true,
      misc: true,
    },
    petrolResponsibility: 'company',
    accommodationIncluded: true,
    vehicleProvided: true,
  };
  const perOrder = calculateDriverPayroll({
    category: 'freelancer',
    ordersAchieved: 250,
    deductions: [],
    rule: {
      freelancer: {
        ...base,
        payType: 'per_order',
        baseAmount: 9999,
        perOrderRate: 8,
      },
    },
  });
  assert.equal(perOrder.netPayroll, 2000);
  const fixed = calculateDriverPayroll({
    category: 'freelancer',
    ordersAchieved: 250,
    deductions: [],
    rule: {
      freelancer: {
        ...base,
        payType: 'fixed',
        baseAmount: 2800,
        perOrderRate: 8,
      },
    },
  });
  assert.equal(fixed.netPayroll, 2800);
});

test('Minimum floor applies', () => {
  const r = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 100, // 2000 - 350×7 = -450 before floor
    deductions: [],
    rule: { minimumNetFloor: 500 },
  });
  assert.equal(r.netBeforeFloor, -450);
  assert.equal(r.minimumFloorApplied, true);
  assert.equal(r.netPayroll, 500);
});

test('Pending deductions are advisory; rejected never count; approved count', () => {
  const r = calculateDriverPayroll({
    category: 'sponsored_t1',
    ordersAchieved: 450,
    deductions: [
      ded({ id: 'p', amount: 300, status: 'pending' }),
      ded({ id: 'r', amount: 400, status: 'rejected' }),
      ded({ id: 'a', amount: 150, status: 'approved' }),
      ded({ id: 'ap', amount: 50, status: 'applied' }),
    ],
  });
  assert.equal(r.otherDeductionsTotal, 200);
  assert.equal(r.advisoryDeductions.length, 1);
  assert.equal(r.netPayroll, 1800);
});

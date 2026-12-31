/**
 * Scoring engine tests (Part 15) — zero new dependencies.
 * Run: node --test apps/web/lib/drivers/scoring.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  COMPLETENESS_WEIGHTS,
  completenessScore,
  healthIndex,
  riskScore,
} from './scoring.ts';

const cleanRisk = {
  hasExpiredDocument: false,
  hasDocumentExpiring30d: false,
  hasMissingMandatoryDocument: false,
  violationsThisMonth: 0,
  attendanceAnomaly: false,
  payrollDiscrepancy: false,
  hasVehicle: true,
  hasPlatform: true,
  completeness: 100,
  suspended: false,
  maintenanceIncidents: 0,
};

test('completeness weights sum to 100 (20/25/10/20/10/10/5)', () => {
  assert.equal(
    Object.values(COMPLETENESS_WEIGHTS).reduce((a, b) => a + b, 0),
    100,
  );
  assert.equal(COMPLETENESS_WEIGHTS.legal_docs, 25);
  assert.equal(COMPLETENESS_WEIGHTS.emergency_contact, 5);
});

test('completeness: full = 100, partial sections earn proportionally', () => {
  assert.equal(completenessScore({}).score, 100);
  const r = completenessScore({
    identity: [true, true, false], // 20 × 2/3 ≈ 13.33
    legal_docs: [true, false, false, false], // 25 × 1/4 = 6.25
    emergency_contact: [false], // 0
  });
  // 13.33 + 6.25 + 10 + 20 + 10 + 10 + 0 = 69.58 → 70
  assert.equal(r.score, 70);
  assert.deepEqual(r.missing, ['emergency_contact', 'legal_docs', 'identity']);
});

test('risk: clean driver is low with no factors', () => {
  const r = riskScore(cleanRisk);
  assert.equal(r.level, 'low');
  assert.equal(r.points, 0);
  assert.deepEqual(r.factors, []);
});

test('risk: single high factor (expired doc) = high band', () => {
  const r = riskScore({ ...cleanRisk, hasExpiredDocument: true });
  assert.equal(r.level, 'high');
  assert.equal(r.points, 35);
  assert.equal(r.factors[0].key, 'expired_document');
});

test('risk: expired + missing + suspended = critical, sorted by impact', () => {
  const r = riskScore({
    ...cleanRisk,
    hasExpiredDocument: true,
    hasMissingMandatoryDocument: true,
    suspended: true,
    hasVehicle: false,
  });
  assert.equal(r.level, 'critical');
  assert.equal(r.points, 35 * 3 + 5);
  assert.equal(r.factors.at(-1).key, 'no_vehicle'); // low impact last
});

test('risk: medium triggers and thresholds (≥3 violations, ≤60% profile)', () => {
  const r = riskScore({
    ...cleanRisk,
    violationsThisMonth: 3,
    completeness: 60,
    maintenanceIncidents: 2,
  });
  assert.equal(r.points, 45);
  assert.equal(r.level, 'high');
  // Just below thresholds: no factors.
  const below = riskScore({
    ...cleanRisk,
    violationsThisMonth: 2,
    completeness: 61,
    maintenanceIncidents: 1,
  });
  assert.equal(below.points, 0);
});

test('health index clamps to 0–100', () => {
  assert.equal(healthIndex(100, 0), 100);
  assert.equal(healthIndex(40, 110), 0);
  assert.equal(healthIndex(90, 20), 80);
});

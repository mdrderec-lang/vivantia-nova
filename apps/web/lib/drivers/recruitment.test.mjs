/**
 * Phase 13 recruitment tests: stage transition rules, duplicate
 * detection, convert-to-driver, RBAC masking, KPI math, CSV
 * import/export safety.
 * Run: node --test apps/web/lib/drivers/recruitment.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEMO_CANDIDATES,
  candidateForRole,
  candidatesCsv,
  canConvertCandidate,
  canDeleteCandidate,
  canMoveToStage,
  canViewRecruitment,
  convertToDriver,
  findDuplicates,
  iqamaHashOf,
  maskCandidatePhone,
  normalizePhone,
  parseCandidatesCsv,
  recruitmentKpis,
  requiredDriverFields,
  transitionCandidate,
} from './recruitment.ts';

const byId = (id) => DEMO_CANDIDATES.find((c) => c.id === id);
const TODAY = '2027-01-01';

test('seed pipeline covers every stage and is labelled demo', () => {
  const stages = new Set(DEMO_CANDIDATES.map((c) => c.stage));
  for (const stage of [
    'new',
    'screening',
    'interview',
    'documents',
    'checks',
    'offer',
    'hired',
    'rejected',
    'on_hold',
  ]) {
    assert.ok(stages.has(stage), stage);
  }
  assert.ok(DEMO_CANDIDATES.every((c) => c.nameEn.includes('Demo')));
});

test('forward transition appends history and updates stage date', () => {
  const result = transitionCandidate(
    byId('cand-001'),
    'screening',
    'admin',
    TODAY,
  );
  assert.equal(result.ok, true);
  assert.equal(result.candidate.stage, 'screening');
  assert.equal(result.candidate.stageEnteredDate, TODAY);
  assert.equal(result.candidate.history.at(-1).stage, 'screening');
  // Original is untouched (pure function).
  assert.equal(byId('cand-001').stage, 'new');
});

test('skipping stages and leaving hired are rejected', () => {
  assert.equal(
    transitionCandidate(byId('cand-001'), 'interview', 'admin', TODAY).error,
    'invalid_transition',
  );
  assert.equal(
    transitionCandidate(byId('cand-007'), 'rejected', 'general_manager', TODAY)
      .error,
    'terminal_stage',
  );
  assert.equal(
    transitionCandidate(byId('cand-003'), 'hired', 'admin', TODAY).ok,
    false,
  );
});

test('documents gate: checks requires iqama + licence received', () => {
  const ready = byId('cand-004'); // documents stage, iqama+licence received
  assert.equal(transitionCandidate(ready, 'checks', 'admin', TODAY).ok, true);
  const notReady = {
    ...ready,
    documents: { ...ready.documents, licence: 'missing' },
  };
  assert.equal(
    transitionCandidate(notReady, 'checks', 'admin', TODAY).error,
    'documents_incomplete',
  );
});

test('checks gate: offer/hired require medical + licence checks passed', () => {
  const inChecks = byId('cand-005'); // licence check still pending
  assert.equal(
    transitionCandidate(inChecks, 'offer', 'admin', TODAY).error,
    'checks_incomplete',
  );
  const passed = {
    ...inChecks,
    checks: { medical: 'passed', licence: 'passed' },
  };
  assert.equal(transitionCandidate(passed, 'offer', 'admin', TODAY).ok, true);
  const offer = byId('cand-006');
  assert.equal(transitionCandidate(offer, 'hired', 'admin', TODAY).ok, true);
});

test('on_hold remembers heldFrom and resumes; rejected can reopen', () => {
  const held = byId('cand-008');
  assert.equal(held.heldFrom, 'interview');
  const resumed = transitionCandidate(held, 'interview', 'supervisor', TODAY);
  assert.equal(resumed.ok, true);
  assert.equal(
    transitionCandidate(held, 'documents', 'admin', TODAY).error,
    'invalid_transition',
  );
  const reopened = transitionCandidate(byId('cand-009'), 'new', 'admin', TODAY);
  assert.equal(reopened.ok, true);
});

test('RBAC: supervisor operational only, accountant restricted', () => {
  assert.equal(canViewRecruitment('supervisor'), true);
  assert.equal(canViewRecruitment('accountant'), false);
  assert.equal(canMoveToStage('supervisor', 'interview'), true);
  assert.equal(canMoveToStage('supervisor', 'checks'), true);
  assert.equal(canMoveToStage('supervisor', 'offer'), false);
  assert.equal(canMoveToStage('supervisor', 'hired'), false);
  assert.equal(canMoveToStage('supervisor', 'rejected'), false);
  assert.equal(canMoveToStage('accountant', 'screening'), false);
  assert.equal(canDeleteCandidate('supervisor'), false);
  assert.equal(canDeleteCandidate('admin'), true);
  assert.equal(canConvertCandidate('supervisor'), false);
  assert.equal(canConvertCandidate('general_manager'), true);
  // Supervisor cannot hire even from offer; accountant cannot move at all.
  assert.equal(
    transitionCandidate(byId('cand-006'), 'hired', 'supervisor', TODAY).error,
    'restricted_role',
  );
  assert.equal(
    transitionCandidate(byId('cand-001'), 'screening', 'accountant', TODAY)
      .error,
    'restricted_role',
  );
});

test('RBAC masking: phone/IBAN by role, accountant gets null', () => {
  const candidate = byId('cand-006');
  assert.equal(maskCandidatePhone(candidate.phone, 'admin'), '0500000006');
  assert.equal(
    maskCandidatePhone(candidate.phone, 'supervisor'),
    '0500 •••• 06',
  );
  const supervisorView = candidateForRole(candidate, 'supervisor');
  assert.equal(supervisorView.phone, '0500 •••• 06');
  assert.equal(supervisorView.ibanMasked, 'SA•• •••• ••••');
  assert.equal(candidateForRole(candidate, 'accountant'), null);
  assert.equal(
    candidateForRole(candidate, 'general_manager').phone,
    '0500000006',
  );
});

test('duplicate detection by normalised phone and iqama hash', () => {
  assert.equal(normalizePhone('+966 50 000 0001'), '0500000001');
  const byPhone = findDuplicates(DEMO_CANDIDATES, {
    phone: '+966500000001',
    iqamaHash: '',
  });
  assert.deepEqual(
    byPhone.map((m) => [m.code, m.byPhone, m.byIqama]),
    [['VN-CAND-001', true, false]],
  );
  const target = byId('cand-003');
  const byIqama = findDuplicates(DEMO_CANDIDATES, {
    id: 'someone-else',
    phone: '0599999999',
    iqamaHash: target.iqamaHash,
  });
  assert.equal(byIqama.length, 1);
  assert.equal(byIqama[0].byIqama, true);
  // Self is excluded; hash is deterministic and digit-normalised.
  assert.equal(
    findDuplicates(DEMO_CANDIDATES, {
      id: target.id,
      phone: target.phone,
      iqamaHash: target.iqamaHash,
    }).length,
    0,
  );
  assert.equal(iqamaHashOf('2123 456-789'), iqamaHashOf('2123456789'));
});

test('convert hired candidate creates inactive driver with REQUIRED flags', () => {
  const hired = byId('cand-007');
  const result = convertToDriver(hired, 'admin', 12, TODAY);
  assert.equal(result.ok, true);
  assert.equal(result.driver.code, 'VN-DRV-013');
  assert.equal(result.driver.status, 'inactive');
  assert.equal(result.driver.cityEn, 'REQUIRED');
  assert.equal(result.driver.supervisorEn, 'REQUIRED');
  assert.equal(result.driver.vehiclePlate, null);
  assert.equal(result.driver.ordersThisMonth, 0);
  assert.match(result.driver.timeline[0].detailEn, /REQUIRED/);
  assert.equal(result.candidate.hiredDriverId, result.driver.id);
  assert.ok(requiredDriverFields(hired).includes('contract'));
  // Guards: role, stage, double conversion.
  assert.equal(
    convertToDriver(hired, 'supervisor', 12, TODAY).error,
    'restricted_role',
  );
  assert.equal(
    convertToDriver(byId('cand-006'), 'admin', 12, TODAY).error,
    'not_hired',
  );
  assert.equal(
    convertToDriver(result.candidate, 'admin', 13, TODAY).error,
    'already_converted',
  );
});

test('KPI math on the seed pipeline', () => {
  const kpis = recruitmentKpis(DEMO_CANDIDATES, TODAY);
  assert.equal(kpis.total, 10);
  assert.equal(kpis.byStage.new, 2);
  assert.equal(kpis.byStage.hired, 1);
  assert.equal(kpis.byStage.rejected, 1);
  assert.equal(kpis.active, 8);
  assert.equal(kpis.conversionPercent, 10);
  assert.equal(kpis.decisionConversionPercent, 50);
  // cand-007 applied 2026-12-02, hired 2026-12-20 → 18 days.
  assert.equal(kpis.avgDaysToHire, 18);
  assert.ok(kpis.avgDaysInStage > 0);
  assert.ok(kpis.documentsCompletePercent > 0);
  const empty = recruitmentKpis([], TODAY);
  assert.equal(empty.conversionPercent, 0);
  assert.equal(empty.avgDaysToHire, null);
});

test('CSV export is masked by role and restricted for accountant', () => {
  const adminCsv = candidatesCsv(DEMO_CANDIDATES, 'admin');
  assert.match(adminCsv, /DEMO DATA/);
  assert.match(adminCsv, /0500000006/);
  const supervisorCsv = candidatesCsv(DEMO_CANDIDATES, 'supervisor');
  assert.doesNotMatch(supervisorCsv, /0500000006/);
  assert.match(supervisorCsv, /0500 •••• 06/);
  const accountantCsv = candidatesCsv(DEMO_CANDIDATES, 'accountant');
  assert.match(accountantCsv, /restricted/);
  assert.doesNotMatch(accountantCsv, /VN-CAND-001/);
});

test('CSV import validates rows, skips duplicates, rejects full iqama', () => {
  const csv = [
    'name_en,name_ar,phone,nationality_en,licence_type,licence_expiry,experience_years,platform_experience,source',
    'Imported One,,0511111111,Demo,Private,2027-09-01,2,hungerstation jahez,referral',
    'Duplicate Phone,,0500000001,,,,,,',
    ',,0522222222,,,,,,',
  ].join('\n');
  const result = parseCandidatesCsv(csv, DEMO_CANDIDATES, TODAY);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].stage, 'new');
  assert.deepEqual(result.candidates[0].platformExperience, [
    'hungerstation',
    'jahez',
  ]);
  assert.equal(result.duplicatesSkipped, 1);
  assert.equal(result.errors.length, 1);

  const withIqama = parseCandidatesCsv(
    'name_en,phone,iqama\nX,0511111111,2123456789',
    DEMO_CANDIDATES,
    TODAY,
  );
  assert.equal(withIqama.candidates.length, 0);
  assert.match(withIqama.errors[0], /masked only/);
});

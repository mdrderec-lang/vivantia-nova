/**
 * Phase 11 go-live wizard logic tests: weighted readiness, validation
 * hints, RBAC gating, secret non-storage/sanitizer, masked CSV export,
 * contact-channel serialization.
 * Run: node --test apps/web/lib/drivers/go-live.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildReadiness,
  canEditGoLive,
  containsSecretField,
  DEFAULT_GO_LIVE,
  isPlausibleCr,
  isPlausibleVat,
  isValidEmail,
  isValidPhone,
  isValidSiteUrl,
  isValidSupabaseUrl,
  parseContactChannel,
  readinessCsv,
  sanitizeGoLive,
  saveGoLive,
  serializeContactChannel,
  validateGoLiveInput,
} from './go-live.ts';

const emptyCompany = {
  nameAr: 'فيفانتيا نوفا',
  nameEn: 'Vivantia Nova',
  crNumber: '',
  vatNumber: '',
  addressAr: '',
  addressEn: '',
  phone: '',
  email: '',
};

const fullCompany = {
  ...emptyCompany,
  crNumber: '1010123456',
  vatNumber: '310122393500003',
  addressAr: 'بريدة',
  addressEn: 'Buraydah',
  phone: '+966500000000',
  email: 'ops@example.com',
};

const noRates = ['hungerstation', 'jahez', 'keeta', 'ninja'].map((code) => ({
  code,
  ratePerDriverSar: null,
  commissionPercent: null,
  billingCycle: null,
}));
const allRates = noRates.map((p) => ({
  ...p,
  ratePerDriverSar: 100,
  commissionPercent: 5,
  billingCycle: 'monthly',
}));

const data = {
  driverCount: 12,
  vehicleCount: 10,
  demoDriverCount: 12,
  demoVehicleCount: 10,
  documentsTotal: 66,
  documentsComplete: 33,
};

const fullGoLive = {
  ...DEFAULT_GO_LIVE,
  siteUrl: 'https://example.com',
  supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co',
  supabaseAnonKeyPresent: true,
  supabaseServiceRoleKeyPresent: true,
  legalPrivacyStatus: 'final',
  legalTermsStatus: 'final',
  arabicReviewStatus: 'signed_off',
  realDriversConfirmed: true,
  realVehiclesConfirmed: true,
  branchPushedStatus: 'pushed',
  mergeDecision: 'merge_to_main',
  hostingTarget: 'Vercel',
};

test('required weights sum to exactly 100, optional items weigh 0', () => {
  const r = buildReadiness({
    company: emptyCompany,
    goLive: DEFAULT_GO_LIVE,
    platformSettings: noRates,
    data,
  });
  assert.equal(r.totalWeight, 100);
  const optional = r.groups
    .flatMap((g) => g.items)
    .filter((i) => i.status === 'optional');
  assert.ok(optional.length >= 2);
  assert.ok(optional.every((i) => i.weight === 0 && i.earned === 0));
  const byGroup = Object.fromEntries(r.groups.map((g) => [g.id, g.weight]));
  assert.deepEqual(byGroup, {
    company: 20,
    domain_env: 25,
    platforms: 12,
    legal: 10,
    arabic: 5,
    data: 16,
    deploy: 12,
  });
});

test('empty founder inputs score only name + partial documents', () => {
  const r = buildReadiness({
    company: emptyCompany,
    goLive: DEFAULT_GO_LIVE,
    platformSettings: noRates,
    data,
  });
  // name 2 + documents 6 * 33/66 = 3 → 5%
  assert.equal(r.earned, 5);
  assert.equal(r.percent, 5);
  assert.ok(r.blockers.length > 15);
});

test('fully configured inputs reach 100% with no blockers', () => {
  const r = buildReadiness({
    company: fullCompany,
    goLive: fullGoLive,
    platformSettings: allRates,
    data: { ...data, documentsComplete: 66 },
  });
  assert.equal(r.percent, 100);
  assert.equal(r.blockers.length, 0);
  assert.ok(r.unlocksEn.length >= 4 && r.unlocksAr.length >= 4);
});

test('documents completeness earns proportionally, capped at weight', () => {
  const r = buildReadiness({
    company: emptyCompany,
    goLive: DEFAULT_GO_LIVE,
    platformSettings: noRates,
    data: { ...data, documentsTotal: 10, documentsComplete: 25 },
  });
  const docs = r.groups
    .find((g) => g.id === 'data')
    .items.find((i) => i.id === 'data_documents');
  assert.equal(docs.earned, 6);
  assert.equal(docs.status, 'done');
});

test('blockers are severity-ordered, then weight descending', () => {
  const r = buildReadiness({
    company: emptyCompany,
    goLive: DEFAULT_GO_LIVE,
    platformSettings: noRates,
    data,
  });
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  for (let i = 1; i < r.blockers.length; i++) {
    const a = r.blockers[i - 1];
    const b = r.blockers[i];
    assert.ok(
      order[a.severity] < order[b.severity] ||
        (order[a.severity] === order[b.severity] && a.weight >= b.weight),
      `${a.id} before ${b.id}`,
    );
  }
  assert.equal(r.blockers[0].severity, 'critical');
});

test('platform item needs rate + commission + cycle, shows no amount', () => {
  const partial = noRates.map((p, i) =>
    i === 0 ? { ...p, ratePerDriverSar: 999 } : p,
  );
  const r = buildReadiness({
    company: fullCompany,
    goLive: fullGoLive,
    platformSettings: partial,
    data,
  });
  const hs = r.groups
    .find((g) => g.id === 'platforms')
    .items.find((i) => i.id === 'platform_hungerstation');
  assert.equal(hs.status, 'missing');
  assert.equal(hs.valueMasked, 'REQUIRED');
  assert.ok(!JSON.stringify(r).includes('999'));
});

test('validators: email / Saudi phone / URLs / CR / VAT hints', () => {
  assert.ok(isValidEmail('ops@example.com'));
  assert.ok(!isValidEmail('ops@'));
  assert.ok(isValidPhone('+966500000000'));
  assert.ok(isValidPhone('0500000000'));
  assert.ok(!isValidPhone('12345'));
  assert.ok(isValidSiteUrl('https://example.com'));
  assert.ok(!isValidSiteUrl('http://example.com'));
  assert.ok(!isValidSiteUrl('https://localhost:3000'));
  assert.ok(isValidSupabaseUrl('https://abcdefghijklmnopqrst.supabase.co'));
  assert.ok(!isValidSupabaseUrl('https://example.com'));
  assert.ok(isPlausibleCr('1010123456'));
  assert.ok(!isPlausibleCr('1010'));
  assert.ok(isPlausibleVat('310122393500003'));
  assert.ok(!isPlausibleVat('110122393500003'));
});

test('validateGoLiveInput: empty is allowed, malformed blocks', () => {
  assert.deepEqual(
    validateGoLiveInput({ company: emptyCompany, goLive: DEFAULT_GO_LIVE }),
    [],
  );
  const errors = validateGoLiveInput({
    company: { ...emptyCompany, email: 'nope', crNumber: '12' },
    goLive: { ...DEFAULT_GO_LIVE, siteUrl: 'http://x.com' },
  });
  assert.deepEqual(errors.sort(), [
    'cr_format',
    'email_invalid',
    'site_url_invalid',
  ]);
});

test('RBAC: Admin/GM edit, Supervisor/Accountant read-only', () => {
  assert.ok(canEditGoLive('admin'));
  assert.ok(canEditGoLive('general_manager'));
  assert.ok(!canEditGoLive('supervisor'));
  assert.ok(!canEditGoLive('accountant'));
  const denied = saveGoLive(
    DEFAULT_GO_LIVE,
    emptyCompany,
    'supervisor',
    'Supervisor (demo)',
    '2027-01-01T00:00:00Z',
  );
  assert.deepEqual(denied, { ok: false, errors: ['forbidden'] });
});

test('saveGoLive bumps version and stamps actor', () => {
  const saved = saveGoLive(
    { ...DEFAULT_GO_LIVE, hostingTarget: 'VPS' },
    emptyCompany,
    'admin',
    'Admin (demo)',
    '2027-01-01T00:00:00Z',
  );
  assert.ok(saved.ok);
  assert.equal(saved.state.version, DEFAULT_GO_LIVE.version + 1);
  assert.equal(saved.state.updatedBy, 'Admin (demo)');
});

test('sanitizer strips secret and unknown keys, coerces bad types', () => {
  const dirty = {
    siteUrl: 'https://example.com',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secret',
    serviceRoleKey: 'super-secret-value',
    password: 'hunter2',
    token: 'abc',
    somethingUnknown: { nested: true },
    supabaseAnonKeyPresent: 'yes-please',
    legalPrivacyStatus: 'approved-ish',
    version: 'three',
  };
  const clean = sanitizeGoLive(dirty);
  const json = JSON.stringify(clean);
  assert.ok(!json.includes('secret'));
  assert.ok(!json.includes('hunter2'));
  assert.ok(!containsSecretField(clean));
  assert.equal(clean.siteUrl, 'https://example.com');
  assert.equal(clean.supabaseAnonKeyPresent, false);
  assert.equal(clean.legalPrivacyStatus, 'missing');
  assert.equal(clean.version, 1);
  assert.deepEqual(
    Object.keys(clean).sort(),
    Object.keys(DEFAULT_GO_LIVE).sort(),
  );
});

test('default state shape has no secret value fields', () => {
  assert.ok(!containsSecretField(DEFAULT_GO_LIVE));
  for (const key of Object.keys(DEFAULT_GO_LIVE)) {
    assert.ok(
      !/key$/i.test(key) || key.endsWith('Present'),
      `${key} must be presence-only`,
    );
  }
});

test('CSV export is masked: no full CR/VAT/phone/email, no secrets', () => {
  const r = buildReadiness({
    company: fullCompany,
    goLive: fullGoLive,
    platformSettings: allRates,
    data,
  });
  const csv = readinessCsv(r, 'en');
  assert.ok(!csv.includes(fullCompany.crNumber));
  assert.ok(!csv.includes(fullCompany.vatNumber));
  assert.ok(!csv.includes(fullCompany.phone));
  assert.ok(!csv.includes('ops@example.com'));
  assert.ok(csv.includes('•••@example.com'));
  assert.ok(csv.includes('TOTAL'));
  assert.ok(readinessCsv(r, 'ar').includes('الإجمالي'));
});

test('contact channel round-trips email only, rejects invalid', () => {
  const raw = serializeContactChannel('ops@example.com');
  assert.deepEqual(JSON.parse(raw), { email: 'ops@example.com' });
  assert.deepEqual(parseContactChannel(raw), {
    configured: true,
    email: 'ops@example.com',
  });
  assert.equal(serializeContactChannel('not-an-email'), null);
  assert.deepEqual(parseContactChannel(null), {
    configured: false,
    email: null,
  });
  assert.deepEqual(parseContactChannel('{"email":"x","token":"y"}'), {
    configured: false,
    email: null,
  });
});

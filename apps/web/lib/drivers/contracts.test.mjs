/**
 * Phase 14 contracts & invoicing tests: REQUIRED blocking, invoice math
 * with entered demo rate/VAT, lifecycle, aging, RBAC, partial/overpay
 * guard, credit notes, alerts, CSV safety.
 * Run: node --test apps/web/lib/drivers/contracts.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  agingBuckets,
  billableQuantity,
  billingAlerts,
  canCreateDraftInvoice,
  canCreditNote,
  canEditRates,
  canIssueInvoice,
  canRecordPayment,
  canSeeAmounts,
  canVoidInvoice,
  createCreditNote,
  effectiveInvoiceStatus,
  generateDraftInvoice,
  invoiceBalanceSar,
  invoiceBlockers,
  invoicesCsv,
  issueInvoice,
  maskClientEmail,
  maskClientPhone,
  maskReference,
  receivablesKpis,
  recordPayment,
  refreshDraftInvoice,
  seedBilling,
  voidInvoice,
} from './contracts.ts';

const TODAY = '2027-01-02';
// Minimal demo-driver fixtures (demo-data.ts has runtime imports Node's
// test loader cannot resolve extensionless; quantity logic only needs
// platform/status/orders/history).
const DEMO_DRIVERS = [
  {
    id: 'd1',
    platform: 'hungerstation',
    status: 'active',
    ordersThisMonth: 500,
    payrollHistory: [],
  },
  {
    id: 'd2',
    platform: 'hungerstation',
    status: 'active',
    ordersThisMonth: 430,
    payrollHistory: [],
  },
  {
    id: 'd3',
    platform: 'jahez',
    status: 'active',
    ordersThisMonth: 398,
    payrollHistory: [],
  },
  {
    id: 'd4',
    platform: 'keeta',
    status: 'inactive',
    ordersThisMonth: 0,
    payrollHistory: [],
  },
];
const GM = 'general_manager';
const ADMIN = 'admin';
const SUP = 'supervisor';
const ACC = 'accountant';

/** Seed with GM-entered DEMO rate/VAT/terms (test-entered, not invented). */
function enteredState() {
  const state = seedBilling(TODAY);
  state.vatRatePercent = 10; // entered demo value for math test only
  const contract = state.contracts[0];
  contract.rateSar = 5;
  contract.paymentTermsDays = 30;
  return state;
}

function draftOf(state, role = GM) {
  const result = generateDraftInvoice({
    id: 'inv-1',
    number: 'INV-DEMO-0001',
    client: state.clients[0],
    contract: state.contracts[0],
    drivers: DEMO_DRIVERS,
    period: '2027-01',
    vatRatePercent: state.vatRatePercent,
    today: TODAY,
    role,
  });
  assert.equal(result.ok, true);
  return result.value;
}

test('seed clients/contracts are DEMO with REQUIRED rate/VAT/terms', () => {
  const state = seedBilling(TODAY);
  assert.equal(state.vatRatePercent, null);
  assert.ok(state.clients.every((c) => c.nameEn.includes('DEMO')));
  assert.ok(state.contracts.every((c) => c.rateSar === null));
  assert.ok(state.contracts.every((c) => c.paymentTermsDays === null));
  assert.equal(state.invoices.length, 0);
});

test('REQUIRED rate/VAT: draft amounts null, issue blocked with reason', () => {
  const state = seedBilling(TODAY);
  const draft = draftOf(state);
  assert.equal(draft.subtotalSar, null);
  assert.equal(draft.vatAmountSar, null);
  assert.equal(draft.totalSar, null);
  assert.ok(draft.lines[0].quantity > 0);
  const blockers = invoiceBlockers(draft, state.contracts[0]);
  assert.ok(blockers.includes('rate_required'));
  assert.ok(blockers.includes('vat_required'));
  assert.ok(blockers.includes('terms_required'));
  const issued = issueInvoice(draft, state.contracts[0], GM, TODAY);
  assert.equal(issued.ok, false);
});

test('invoice math with entered demo rate and VAT', () => {
  const state = enteredState();
  const qty = billableQuantity(
    state.contracts[0],
    state.clients[0],
    DEMO_DRIVERS,
    '2027-01',
  );
  const draft = draftOf(state);
  assert.equal(draft.lines[0].quantity, qty);
  assert.equal(draft.subtotalSar, Math.round(qty * 5 * 100) / 100);
  assert.equal(
    draft.vatAmountSar,
    Math.round(draft.subtotalSar * 0.1 * 100) / 100,
  );
  assert.equal(
    draft.totalSar,
    Math.round((draft.subtotalSar + draft.vatAmountSar) * 100) / 100,
  );
  assert.deepEqual(invoiceBlockers(draft, state.contracts[0]), []);
});

test('per-driver and monthly quantity models', () => {
  const state = seedBilling(TODAY);
  const perDriver = billableQuantity(
    state.contracts[1],
    state.clients[1],
    DEMO_DRIVERS,
    '2027-01',
  );
  assert.equal(
    perDriver,
    DEMO_DRIVERS.filter((d) => d.status === 'active').length,
  );
  assert.equal(
    billableQuantity(
      state.contracts[2],
      state.clients[2],
      DEMO_DRIVERS,
      '2027-01',
    ),
    1,
  );
});

test('refresh draft after rate entry; issued invoice locked', () => {
  const state = seedBilling(TODAY);
  const draft = draftOf(state);
  state.contracts[0].rateSar = 4;
  state.contracts[0].paymentTermsDays = 15;
  const refreshed = refreshDraftInvoice(draft, state.contracts[0], 10);
  assert.equal(refreshed.ok, true);
  assert.ok(refreshed.value.totalSar > 0);
  const issued = issueInvoice(
    refreshed.value,
    state.contracts[0],
    ADMIN,
    TODAY,
  );
  assert.equal(issued.ok, true);
  assert.equal(issued.value.dueDate, '2027-01-17');
  assert.equal(
    refreshDraftInvoice(issued.value, state.contracts[0], 10).error,
    'locked',
  );
});

test('lifecycle: issue → partial → paid; overpay guarded', () => {
  const state = enteredState();
  const issued = issueInvoice(
    draftOf(state),
    state.contracts[0],
    GM,
    TODAY,
  ).value;
  const total = issued.totalSar;
  const over = recordPayment({
    id: 'pay-x',
    invoice: issued,
    payments: [],
    creditNotes: [],
    amountSar: total + 1,
    date: TODAY,
    method: 'bank_transfer',
    reference: 'REF123456',
    role: ACC,
  });
  assert.equal(over.error, 'overpayment');
  const part = recordPayment({
    id: 'pay-1',
    invoice: issued,
    payments: [],
    creditNotes: [],
    amountSar: 100,
    date: TODAY,
    method: 'bank_transfer',
    reference: 'REF123456',
    role: ACC,
  });
  assert.equal(part.ok, true);
  assert.equal(part.value.referenceMasked, '•••• 3456');
  assert.equal(
    effectiveInvoiceStatus(issued, [part.value], [], TODAY),
    'partially_paid',
  );
  const rest = recordPayment({
    id: 'pay-2',
    invoice: issued,
    payments: [part.value],
    creditNotes: [],
    amountSar: total - 100,
    date: TODAY,
    method: 'cash',
    reference: '',
    role: GM,
  });
  assert.equal(rest.ok, true);
  assert.equal(
    effectiveInvoiceStatus(issued, [part.value, rest.value], [], TODAY),
    'paid',
  );
  assert.equal(invoiceBalanceSar(issued, [part.value, rest.value], []), 0);
});

test('overdue derived from due date; aging buckets', () => {
  const state = enteredState();
  state.contracts[0].paymentTermsDays = 0;
  const issued = issueInvoice(
    draftOf(state),
    state.contracts[0],
    GM,
    '2026-11-01',
  ).value;
  assert.equal(effectiveInvoiceStatus(issued, [], [], TODAY), 'overdue');
  state.invoices = [issued];
  const aging = agingBuckets(state, TODAY); // 62 days overdue
  assert.equal(aging.d61_90, issued.totalSar);
  assert.equal(aging.current, 0);
  const kpis = receivablesKpis(state, TODAY);
  assert.equal(kpis.overdueSar, issued.totalSar);
  assert.equal(kpis.outstandingSar, issued.totalSar);
});

test('void GM/Admin only; paid cannot void; credit note reduces balance', () => {
  const state = enteredState();
  const issued = issueInvoice(
    draftOf(state),
    state.contracts[0],
    GM,
    TODAY,
  ).value;
  assert.equal(voidInvoice(issued, ACC, 'x').error, 'forbidden');
  assert.equal(voidInvoice(issued, SUP, 'x').error, 'forbidden');
  const cn = createCreditNote({
    id: 'cn-1',
    number: 'CN-DEMO-0001',
    invoice: issued,
    payments: [],
    creditNotes: [],
    amountSar: 50,
    date: TODAY,
    reasonAr: 'تصحيح تجريبي',
    reasonEn: 'Demo correction',
    role: ADMIN,
  });
  assert.equal(cn.ok, true);
  assert.equal(
    invoiceBalanceSar(issued, [], [cn.value]),
    Math.round((issued.totalSar - 50) * 100) / 100,
  );
  assert.equal(
    createCreditNote({
      id: 'cn-2',
      number: 'CN-DEMO-0002',
      invoice: issued,
      payments: [],
      creditNotes: [],
      amountSar: 10,
      date: TODAY,
      reasonAr: 'x',
      reasonEn: 'x',
      role: ACC,
    }).error,
    'forbidden',
  );
  const voided = voidInvoice(issued, GM, 'demo void');
  assert.equal(voided.ok, true);
  assert.equal(invoiceBalanceSar(voided.value, [], []), 0);
});

test('RBAC matrix: accountant drafts/pays, supervisor no amounts', () => {
  assert.equal(canEditRates(GM), true);
  assert.equal(canEditRates(ADMIN), true);
  assert.equal(canEditRates(ACC), false);
  assert.equal(canEditRates(SUP), false);
  assert.equal(canIssueInvoice(ACC), false);
  assert.equal(canVoidInvoice(ACC), false);
  assert.equal(canCreditNote(SUP), false);
  assert.equal(canCreateDraftInvoice(ACC), true);
  assert.equal(canCreateDraftInvoice(SUP), false);
  assert.equal(canRecordPayment(ACC), true);
  assert.equal(canRecordPayment(SUP), false);
  assert.equal(canSeeAmounts(SUP), false);
  assert.equal(canSeeAmounts(ACC), true);
  const state = enteredState();
  assert.equal(
    generateDraftInvoice({
      id: 'i',
      number: 'n',
      client: state.clients[0],
      contract: state.contracts[0],
      drivers: DEMO_DRIVERS,
      period: '2027-01',
      vatRatePercent: 10,
      today: TODAY,
      role: SUP,
    }).error,
    'forbidden',
  );
});

test('contact masking by role; reference masked at rest', () => {
  assert.equal(maskClientPhone('0500000101', GM), '0500000101');
  assert.equal(maskClientPhone('0500000101', ACC), '0500 •••• 01');
  assert.ok(!maskClientPhone('0500000101', SUP).includes('0101'));
  assert.ok(maskClientEmail('demo-a@example.invalid', ACC).startsWith('d•••@'));
  assert.equal(maskReference('TRX-987654'), '•••• 7654');
});

test('alerts: contract expiring + overdue + payment received', () => {
  const state = enteredState();
  state.contracts[0].paymentTermsDays = 0;
  const issued = issueInvoice(
    draftOf(state),
    state.contracts[0],
    GM,
    '2026-12-20',
  ).value;
  const payment = recordPayment({
    id: 'pay-1',
    invoice: issued,
    payments: [],
    creditNotes: [],
    amountSar: 10,
    date: TODAY,
    method: 'bank_transfer',
    reference: 'REF9999',
    role: ACC,
  }).value;
  state.invoices = [issued];
  state.payments = [payment];
  const kinds = billingAlerts(state, TODAY).map((a) => a.kind);
  assert.ok(kinds.includes('contract_expiring'));
  assert.ok(kinds.includes('invoice_overdue'));
  assert.ok(kinds.includes('payment_received'));
});

test('CSV: supervisor restricted without amounts; finance REQUIRED-safe', () => {
  const state = seedBilling(TODAY);
  state.invoices = [draftOf(state)];
  const supCsv = invoicesCsv(state, SUP, TODAY);
  assert.ok(supCsv.includes('RESTRICTED'));
  assert.ok(!supCsv.includes('INV-DEMO-0001'));
  const gmCsv = invoicesCsv(state, GM, TODAY);
  assert.ok(gmCsv.includes('INV-DEMO-0001'));
  assert.ok(gmCsv.includes('REQUIRED'));
  assert.ok(gmCsv.includes('DEMO'));
});

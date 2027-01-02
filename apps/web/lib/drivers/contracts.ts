/**
 * VIVANTIA NOVA Drivers Portal — Phase 14: client contracts & invoicing.
 *
 * Pure TypeScript, no I/O. Closes the money loop (orders → payroll →
 * invoice → payment) on demo state only.
 *
 * Honesty rules (founder specification):
 * - Seed clients are fictional and labelled DEMO; no real client name,
 *   affiliation, contractual rate, tax rate, CR/VAT/address, or payment
 *   term is invented. Contract rates and the VAT percentage are REQUIRED
 *   configurable fields, unset by default. An invoice whose rate or VAT
 *   is unset stays draft-blocked with amounts shown as REQUIRED — never
 *   a fabricated figure. Demo calculation happens only after a GM/Admin
 *   enters a rate / VAT % in this module.
 * - Issued invoices are locked; corrections go through void (GM/Admin)
 *   or a credit note, never silent edits.
 *
 * RBAC (enforced here and in the UI; production must also enforce
 * server-side via Supabase RLS):
 * - GM / Admin: full, incl. edit rates/VAT, issue, void, credit note.
 * - Accountant: create draft invoices, record payments; cannot void,
 *   issue, edit rates/VAT, or credit-note.
 * - Supervisor: operational view only — client/contract status and
 *   dates, NO amounts anywhere (stricter reading, consistent with
 *   view_salary = no in Part 10; documented in the Phase 14 report).
 * - Driver sessions: no access (module lives outside driver view).
 */
import type { DemoDriver, Platform } from './demo-data';
import type { Role } from './permissions';

export type ClientType = 'platform' | 'direct';
export type ClientStatus = 'active' | 'inactive';
export type ContractStatus = 'draft' | 'active' | 'expired' | 'terminated';
export type RateModel = 'per_order' | 'per_driver' | 'monthly';
export type BillingCycle = 'monthly' | 'weekly';
export type InvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'void';
export type PaymentMethod = 'bank_transfer' | 'cash' | 'cheque' | 'other';
export type DocCheckStatus = 'missing' | 'received' | 'verified';

export interface Client {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  type: ClientType;
  /** Platform link for platform-type demo clients; not an affiliation. */
  platform?: Platform;
  contactNameAr: string;
  contactNameEn: string;
  /** Fictional demo contact; masked by role. */
  contactPhone: string;
  contactEmail: string;
  cityAr: string;
  cityEn: string;
  status: ClientStatus;
}

export interface ContractDocuments {
  signedContract: DocCheckStatus;
  crCopy: DocCheckStatus;
  vatCertificate: DocCheckStatus;
  bankLetter: DocCheckStatus;
}

export interface ClientContract {
  id: string;
  code: string;
  clientId: string;
  startDate: string;
  endDate: string;
  billingCycle: BillingCycle;
  rateModel: RateModel;
  /** SAR per unit; null = REQUIRED (contractual value not supplied). */
  rateSar: number | null;
  /** Configurable; null = REQUIRED (not supplied). */
  paymentTermsDays: number | null;
  status: ContractStatus;
  documents: ContractDocuments;
}

export interface InvoiceLine {
  descriptionAr: string;
  descriptionEn: string;
  quantity: number;
  /** null while the contract rate is REQUIRED. */
  unitRateSar: number | null;
  amountSar: number | null;
}

export interface Invoice {
  id: string;
  number: string;
  clientId: string;
  contractId: string;
  period: string; // YYYY-MM
  lines: InvoiceLine[];
  subtotalSar: number | null;
  /** Snapshot at generation; null = REQUIRED (VAT % not configured). */
  vatRatePercent: number | null;
  vatAmountSar: number | null;
  totalSar: number | null;
  status: Exclude<InvoiceStatus, 'overdue'>;
  issueDate: string | null;
  dueDate: string | null;
  createdDate: string;
  voidReason?: string;
}

export interface InvoicePayment {
  id: string;
  invoiceId: string;
  amountSar: number;
  date: string;
  method: PaymentMethod;
  /** Stored masked only (tail). */
  referenceMasked: string;
  recordedByRole: Role;
}

export interface CreditNote {
  id: string;
  number: string;
  invoiceId: string;
  amountSar: number;
  date: string;
  reasonAr: string;
  reasonEn: string;
}

export interface BillingState {
  clients: Client[];
  contracts: ClientContract[];
  invoices: Invoice[];
  payments: InvoicePayment[];
  creditNotes: CreditNote[];
  /** REQUIRED configurable; null until GM/Admin enters a demo value. */
  vatRatePercent: number | null;
}

/* ── RBAC ───────────────────────────────────────────────────────────── */

const MANAGEMENT: Role[] = ['general_manager', 'admin'];

export const canManageContracts = (role: Role) => MANAGEMENT.includes(role);
export const canEditRates = canManageContracts;
export const canIssueInvoice = canManageContracts;
export const canVoidInvoice = canManageContracts;
export const canCreditNote = canManageContracts;
export const canCreateDraftInvoice = (role: Role) =>
  MANAGEMENT.includes(role) || role === 'accountant';
export const canRecordPayment = canCreateDraftInvoice;
/** Supervisor never sees an amount (stricter; view_salary = no). */
export const canSeeAmounts = (role: Role) => role !== 'supervisor';

export function maskClientPhone(phone: string, role: Role): string {
  if (MANAGEMENT.includes(role)) return phone;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '••••••';
  return role === 'accountant'
    ? `${digits.slice(0, 4)} •••• ${digits.slice(-2)}`
    : `${digits.slice(0, 3)} •••• ••`;
}

export function maskClientEmail(email: string, role: Role): string {
  if (MANAGEMENT.includes(role)) return email;
  const [local, domain] = email.split('@');
  if (!local || !domain) return '••••••';
  return `${local.slice(0, 1)}•••@${domain}`;
}

export function maskReference(reference: string): string {
  const compact = reference.replace(/\s/g, '');
  if (compact.length <= 4) return '••••';
  return `•••• ${compact.slice(-4)}`;
}

/* ── Dates ──────────────────────────────────────────────────────────── */

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const ms =
    new Date(`${toIso}T00:00:00Z`).getTime() -
    new Date(`${fromIso}T00:00:00Z`).getTime();
  return Math.round(ms / 86400000);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/* ── Seed (fictional DEMO; rates/VAT/terms REQUIRED = null) ─────────── */

export function seedBilling(today: string): BillingState {
  const clients: Client[] = [
    {
      id: 'client-demo-a',
      code: 'CL-DEMO-A',
      nameAr: 'عميل تجريبي أ — منصة توصيل (DEMO)',
      nameEn: 'DEMO Client A — delivery platform (fictional)',
      type: 'platform',
      platform: 'hungerstation',
      contactNameAr: 'جهة اتصال تجريبية',
      contactNameEn: 'Demo contact',
      contactPhone: '0500000101',
      contactEmail: 'demo-a@example.invalid',
      cityAr: 'بريدة (تجريبي)',
      cityEn: 'Buraydah (demo)',
      status: 'active',
    },
    {
      id: 'client-demo-b',
      code: 'CL-DEMO-B',
      nameAr: 'عميل تجريبي ب — مباشر (DEMO)',
      nameEn: 'DEMO Client B — direct (fictional)',
      type: 'direct',
      contactNameAr: 'جهة اتصال تجريبية',
      contactNameEn: 'Demo contact',
      contactPhone: '0500000102',
      contactEmail: 'demo-b@example.invalid',
      cityAr: 'عنيزة (تجريبي)',
      cityEn: 'Unaizah (demo)',
      status: 'active',
    },
    {
      id: 'client-demo-c',
      code: 'CL-DEMO-C',
      nameAr: 'عميل تجريبي ج — منصة توصيل (DEMO)',
      nameEn: 'DEMO Client C — delivery platform (fictional)',
      type: 'platform',
      platform: 'jahez',
      contactNameAr: 'جهة اتصال تجريبية',
      contactNameEn: 'Demo contact',
      contactPhone: '0500000103',
      contactEmail: 'demo-c@example.invalid',
      cityAr: 'الرس (تجريبي)',
      cityEn: 'Ar Rass (demo)',
      status: 'inactive',
    },
  ];
  const docs = (signedContract: DocCheckStatus): ContractDocuments => ({
    signedContract,
    crCopy: 'missing',
    vatCertificate: 'missing',
    bankLetter: 'missing',
  });
  const contracts: ClientContract[] = [
    {
      id: 'contract-demo-a',
      code: 'CT-DEMO-A',
      clientId: 'client-demo-a',
      startDate: addDays(today, -180),
      endDate: addDays(today, 21), // inside renewal-alert window
      billingCycle: 'monthly',
      rateModel: 'per_order',
      rateSar: null,
      paymentTermsDays: null,
      status: 'active',
      documents: docs('received'),
    },
    {
      id: 'contract-demo-b',
      code: 'CT-DEMO-B',
      clientId: 'client-demo-b',
      startDate: addDays(today, -90),
      endDate: addDays(today, 275),
      billingCycle: 'monthly',
      rateModel: 'per_driver',
      rateSar: null,
      paymentTermsDays: null,
      status: 'active',
      documents: docs('missing'),
    },
    {
      id: 'contract-demo-c',
      code: 'CT-DEMO-C',
      clientId: 'client-demo-c',
      startDate: addDays(today, -365),
      endDate: addDays(today, -10),
      billingCycle: 'monthly',
      rateModel: 'monthly',
      rateSar: null,
      paymentTermsDays: null,
      status: 'expired',
      documents: docs('missing'),
    },
  ];
  return {
    clients,
    contracts,
    invoices: [],
    payments: [],
    creditNotes: [],
    vatRatePercent: null,
  };
}

/* ── Usage from demo driver state ───────────────────────────────────── */

/**
 * Billable quantity for a contract/period from shared demo state:
 * per_order → orders of drivers on the client's platform (direct: all);
 * per_driver → active driver count; monthly → 1. Historical periods use
 * the demo payroll-history orders when present.
 */
export function billableQuantity(
  contract: ClientContract,
  client: Client,
  drivers: DemoDriver[],
  period: string,
): number {
  const pool =
    client.type === 'platform' && client.platform
      ? drivers.filter((d) => d.platform === client.platform)
      : drivers;
  if (contract.rateModel === 'monthly') return 1;
  if (contract.rateModel === 'per_driver') {
    return pool.filter((d) => d.status === 'active').length;
  }
  return pool.reduce((sum, d) => {
    const hist = d.payrollHistory.find((h) => h.period === period);
    return sum + (hist ? hist.orders : d.ordersThisMonth);
  }, 0);
}

const UNIT_LABEL: Record<RateModel, { ar: string; en: string }> = {
  per_order: { ar: 'طلبات منجزة', en: 'Completed orders' },
  per_driver: { ar: 'سائقون نشطون', en: 'Active drivers' },
  monthly: { ar: 'رسوم شهرية', en: 'Monthly fee' },
};

/* ── Invoice generation / math ──────────────────────────────────────── */

export type BillingError =
  | 'forbidden'
  | 'rate_required'
  | 'vat_required'
  | 'terms_required'
  | 'contract_not_active'
  | 'invalid_transition'
  | 'invalid_amount'
  | 'overpayment'
  | 'locked';

export interface BillingResult<T> {
  ok: boolean;
  error?: BillingError;
  value?: T;
}

const fail = <T>(error: BillingError): BillingResult<T> => ({
  ok: false,
  error,
});

/** Why an invoice cannot be issued yet (empty = issuable). */
export function invoiceBlockers(
  invoice: Invoice,
  contract: ClientContract | undefined,
): BillingError[] {
  const blockers: BillingError[] = [];
  if (!contract || contract.status !== 'active') {
    blockers.push('contract_not_active');
  }
  if (invoice.lines.some((l) => l.unitRateSar === null)) {
    blockers.push('rate_required');
  }
  if (invoice.vatRatePercent === null) blockers.push('vat_required');
  if (!contract || contract.paymentTermsDays === null) {
    blockers.push('terms_required');
  }
  return blockers;
}

/**
 * Generate a draft invoice. Amounts are computed ONLY from entered
 * demo values (contract rate + VAT %); otherwise they stay null and
 * render as REQUIRED. Draft creation never invents a figure.
 */
export function generateDraftInvoice(input: {
  id: string;
  number: string;
  client: Client;
  contract: ClientContract;
  drivers: DemoDriver[];
  period: string;
  vatRatePercent: number | null;
  today: string;
  role: Role;
}): BillingResult<Invoice> {
  if (!canCreateDraftInvoice(input.role)) return fail('forbidden');
  const quantity = billableQuantity(
    input.contract,
    input.client,
    input.drivers,
    input.period,
  );
  const rate = input.contract.rateSar;
  const amount = rate === null ? null : round2(quantity * rate);
  const subtotal = amount;
  const vatAmount =
    subtotal === null || input.vatRatePercent === null
      ? null
      : round2((subtotal * input.vatRatePercent) / 100);
  const total =
    subtotal === null || vatAmount === null
      ? null
      : round2(subtotal + vatAmount);
  const unit = UNIT_LABEL[input.contract.rateModel];
  return {
    ok: true,
    value: {
      id: input.id,
      number: input.number,
      clientId: input.client.id,
      contractId: input.contract.id,
      period: input.period,
      lines: [
        {
          descriptionAr: `${unit.ar} — ${input.period} (تجريبي)`,
          descriptionEn: `${unit.en} — ${input.period} (demo)`,
          quantity,
          unitRateSar: rate,
          amountSar: amount,
        },
      ],
      subtotalSar: subtotal,
      vatRatePercent: input.vatRatePercent,
      vatAmountSar: vatAmount,
      totalSar: total,
      status: 'draft',
      issueDate: null,
      dueDate: null,
      createdDate: input.today,
    },
  };
}

/** Recompute a DRAFT after rate/VAT entry; issued invoices are locked. */
export function refreshDraftInvoice(
  invoice: Invoice,
  contract: ClientContract,
  vatRatePercent: number | null,
): BillingResult<Invoice> {
  if (invoice.status !== 'draft') return fail('locked');
  const lines = invoice.lines.map((l) => ({
    ...l,
    unitRateSar: contract.rateSar,
    amountSar:
      contract.rateSar === null ? null : round2(l.quantity * contract.rateSar),
  }));
  const subtotal = lines.some((l) => l.amountSar === null)
    ? null
    : round2(lines.reduce((s, l) => s + (l.amountSar ?? 0), 0));
  const vatAmount =
    subtotal === null || vatRatePercent === null
      ? null
      : round2((subtotal * vatRatePercent) / 100);
  return {
    ok: true,
    value: {
      ...invoice,
      lines,
      subtotalSar: subtotal,
      vatRatePercent,
      vatAmountSar: vatAmount,
      totalSar:
        subtotal === null || vatAmount === null
          ? null
          : round2(subtotal + vatAmount),
    },
  };
}

export function issueInvoice(
  invoice: Invoice,
  contract: ClientContract | undefined,
  role: Role,
  today: string,
): BillingResult<Invoice> {
  if (!canIssueInvoice(role)) return fail('forbidden');
  if (invoice.status !== 'draft') return fail('invalid_transition');
  const blockers = invoiceBlockers(invoice, contract);
  if (blockers.length > 0) return fail(blockers[0]!);
  return {
    ok: true,
    value: {
      ...invoice,
      status: 'issued',
      issueDate: today,
      dueDate: addDays(today, contract!.paymentTermsDays ?? 0),
    },
  };
}

export function voidInvoice(
  invoice: Invoice,
  role: Role,
  reason: string,
): BillingResult<Invoice> {
  if (!canVoidInvoice(role)) return fail('forbidden');
  if (invoice.status === 'void' || invoice.status === 'paid') {
    return fail('invalid_transition');
  }
  return {
    ok: true,
    value: { ...invoice, status: 'void', voidReason: reason },
  };
}

/* ── Payments / credit notes / balance ──────────────────────────────── */

export function invoicePaidSar(
  invoiceId: string,
  payments: InvoicePayment[],
): number {
  return round2(
    payments
      .filter((p) => p.invoiceId === invoiceId)
      .reduce((s, p) => s + p.amountSar, 0),
  );
}

export function invoiceCreditedSar(
  invoiceId: string,
  creditNotes: CreditNote[],
): number {
  return round2(
    creditNotes
      .filter((c) => c.invoiceId === invoiceId)
      .reduce((s, c) => s + c.amountSar, 0),
  );
}

/** Outstanding balance; null while the total is REQUIRED. */
export function invoiceBalanceSar(
  invoice: Invoice,
  payments: InvoicePayment[],
  creditNotes: CreditNote[],
): number | null {
  if (invoice.totalSar === null) return null;
  if (invoice.status === 'void') return 0;
  return round2(
    invoice.totalSar -
      invoicePaidSar(invoice.id, payments) -
      invoiceCreditedSar(invoice.id, creditNotes),
  );
}

/** Effective status incl. derived overdue / partially-paid / paid. */
export function effectiveInvoiceStatus(
  invoice: Invoice,
  payments: InvoicePayment[],
  creditNotes: CreditNote[],
  today: string,
): InvoiceStatus {
  if (invoice.status === 'draft' || invoice.status === 'void') {
    return invoice.status;
  }
  const balance = invoiceBalanceSar(invoice, payments, creditNotes);
  if (balance !== null && balance <= 0) return 'paid';
  if (invoice.dueDate && daysBetween(invoice.dueDate, today) > 0) {
    return 'overdue';
  }
  const settled =
    invoicePaidSar(invoice.id, payments) +
    invoiceCreditedSar(invoice.id, creditNotes);
  return settled > 0 ? 'partially_paid' : 'issued';
}

export function recordPayment(input: {
  id: string;
  invoice: Invoice;
  payments: InvoicePayment[];
  creditNotes: CreditNote[];
  amountSar: number;
  date: string;
  method: PaymentMethod;
  reference: string;
  role: Role;
}): BillingResult<InvoicePayment> {
  if (!canRecordPayment(input.role)) return fail('forbidden');
  const status = effectiveInvoiceStatus(
    input.invoice,
    input.payments,
    input.creditNotes,
    input.date,
  );
  if (!['issued', 'partially_paid', 'overdue'].includes(status)) {
    return fail('invalid_transition');
  }
  if (!Number.isFinite(input.amountSar) || input.amountSar <= 0) {
    return fail('invalid_amount');
  }
  const balance = invoiceBalanceSar(
    input.invoice,
    input.payments,
    input.creditNotes,
  );
  if (balance === null) return fail('rate_required');
  if (round2(input.amountSar) > balance) return fail('overpayment');
  return {
    ok: true,
    value: {
      id: input.id,
      invoiceId: input.invoice.id,
      amountSar: round2(input.amountSar),
      date: input.date,
      method: input.method,
      referenceMasked: maskReference(input.reference),
      recordedByRole: input.role,
    },
  };
}

export function createCreditNote(input: {
  id: string;
  number: string;
  invoice: Invoice;
  payments: InvoicePayment[];
  creditNotes: CreditNote[];
  amountSar: number;
  date: string;
  reasonAr: string;
  reasonEn: string;
  role: Role;
}): BillingResult<CreditNote> {
  if (!canCreditNote(input.role)) return fail('forbidden');
  const status = effectiveInvoiceStatus(
    input.invoice,
    input.payments,
    input.creditNotes,
    input.date,
  );
  if (!['issued', 'partially_paid', 'overdue'].includes(status)) {
    return fail('invalid_transition');
  }
  if (!Number.isFinite(input.amountSar) || input.amountSar <= 0) {
    return fail('invalid_amount');
  }
  const balance = invoiceBalanceSar(
    input.invoice,
    input.payments,
    input.creditNotes,
  );
  if (balance === null || round2(input.amountSar) > balance) {
    return fail('overpayment');
  }
  return {
    ok: true,
    value: {
      id: input.id,
      number: input.number,
      invoiceId: input.invoice.id,
      amountSar: round2(input.amountSar),
      date: input.date,
      reasonAr: input.reasonAr,
      reasonEn: input.reasonEn,
    },
  };
}

/* ── Aging / KPIs ───────────────────────────────────────────────────── */

export interface AgingBuckets {
  current: number;
  d1_30: number;
  d31_60: number;
  d61_90: number;
  d90plus: number;
  /** Invoices excluded because amounts are REQUIRED. */
  requiredCount: number;
}

export function agingBuckets(state: BillingState, today: string): AgingBuckets {
  const buckets: AgingBuckets = {
    current: 0,
    d1_30: 0,
    d31_60: 0,
    d61_90: 0,
    d90plus: 0,
    requiredCount: 0,
  };
  for (const invoice of state.invoices) {
    const status = effectiveInvoiceStatus(
      invoice,
      state.payments,
      state.creditNotes,
      today,
    );
    if (status === 'draft') {
      if (invoice.totalSar === null) buckets.requiredCount += 1;
      continue;
    }
    if (status === 'paid' || status === 'void') continue;
    const balance = invoiceBalanceSar(
      invoice,
      state.payments,
      state.creditNotes,
    );
    if (balance === null || balance <= 0) continue;
    const overdueDays = invoice.dueDate
      ? daysBetween(invoice.dueDate, today)
      : 0;
    if (overdueDays <= 0) buckets.current += balance;
    else if (overdueDays <= 30) buckets.d1_30 += balance;
    else if (overdueDays <= 60) buckets.d31_60 += balance;
    else if (overdueDays <= 90) buckets.d61_90 += balance;
    else buckets.d90plus += balance;
  }
  for (const key of [
    'current',
    'd1_30',
    'd31_60',
    'd61_90',
    'd90plus',
  ] as const) {
    buckets[key] = round2(buckets[key]);
  }
  return buckets;
}

export interface ReceivablesKpis {
  outstandingSar: number;
  overdueSar: number;
  collectedSar: number;
  draftBlockedCount: number;
  activeContracts: number;
  expiringContracts: number;
}

export function receivablesKpis(
  state: BillingState,
  today: string,
): ReceivablesKpis {
  const aging = agingBuckets(state, today);
  return {
    outstandingSar: round2(
      aging.current + aging.d1_30 + aging.d31_60 + aging.d61_90 + aging.d90plus,
    ),
    overdueSar: round2(
      aging.d1_30 + aging.d31_60 + aging.d61_90 + aging.d90plus,
    ),
    collectedSar: round2(state.payments.reduce((s, p) => s + p.amountSar, 0)),
    draftBlockedCount: state.invoices.filter(
      (inv) =>
        inv.status === 'draft' &&
        invoiceBlockers(
          inv,
          state.contracts.find((c) => c.id === inv.contractId),
        ).length > 0,
    ).length,
    activeContracts: state.contracts.filter((c) => c.status === 'active')
      .length,
    expiringContracts: state.contracts.filter(
      (c) =>
        c.status === 'active' &&
        daysBetween(today, c.endDate) >= 0 &&
        daysBetween(today, c.endDate) <= 30,
    ).length,
  };
}

/* ── Notifications (finance roles only) ─────────────────────────────── */

export interface BillingAlert {
  id: string;
  kind: 'contract_expiring' | 'invoice_overdue' | 'payment_received';
  severity: 'critical' | 'warning' | 'info';
  entityId: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  amountSar: number | null;
  date: string | null;
  daysLeft: number | null;
}

/**
 * Contract-expiry / overdue-invoice / payment-received alerts. All are
 * finance alerts: Supervisor must never receive them (alertsForRole
 * filters finance=true out for Supervisor; driver sessions never see
 * portal alerts for billing).
 */
export function billingAlerts(
  state: BillingState,
  today: string,
): BillingAlert[] {
  const alerts: BillingAlert[] = [];
  for (const contract of state.contracts) {
    if (contract.status !== 'active') continue;
    const daysLeft = daysBetween(today, contract.endDate);
    if (daysLeft < 0 || daysLeft > 30) continue;
    const client = state.clients.find((c) => c.id === contract.clientId);
    alerts.push({
      id: `alert:contract:${contract.id}:expiring`,
      kind: 'contract_expiring',
      severity: daysLeft <= 7 ? 'critical' : 'warning',
      entityId: contract.id,
      titleAr: `عقد يقترب من الانتهاء: ${contract.code}`,
      titleEn: `Contract expiring: ${contract.code}`,
      detailAr: `${client?.nameAr ?? contract.clientId} — ينتهي ${contract.endDate} (تجريبي)`,
      detailEn: `${client?.nameEn ?? contract.clientId} — ends ${contract.endDate} (demo)`,
      amountSar: null,
      date: contract.endDate,
      daysLeft,
    });
  }
  for (const invoice of state.invoices) {
    const status = effectiveInvoiceStatus(
      invoice,
      state.payments,
      state.creditNotes,
      today,
    );
    if (status !== 'overdue') continue;
    const balance = invoiceBalanceSar(
      invoice,
      state.payments,
      state.creditNotes,
    );
    alerts.push({
      id: `alert:invoice:${invoice.id}:overdue`,
      kind: 'invoice_overdue',
      severity: 'critical',
      entityId: invoice.id,
      titleAr: `فاتورة متأخرة: ${invoice.number}`,
      titleEn: `Invoice overdue: ${invoice.number}`,
      detailAr: `الاستحقاق ${invoice.dueDate} — المتبقي ${balance ?? 'REQUIRED'} ر.س (تجريبي)`,
      detailEn: `Due ${invoice.dueDate} — balance ${balance ?? 'REQUIRED'} SAR (demo)`,
      amountSar: balance,
      date: invoice.dueDate,
      daysLeft: invoice.dueDate ? daysBetween(today, invoice.dueDate) : null,
    });
  }
  for (const payment of state.payments) {
    if (
      daysBetween(payment.date, today) < 0 ||
      daysBetween(payment.date, today) > 7
    ) {
      continue;
    }
    const invoice = state.invoices.find((i) => i.id === payment.invoiceId);
    alerts.push({
      id: `alert:payment:${payment.id}:received`,
      kind: 'payment_received',
      severity: 'info',
      entityId: payment.invoiceId,
      titleAr: `دفعة مستلمة: ${invoice?.number ?? payment.invoiceId}`,
      titleEn: `Payment received: ${invoice?.number ?? payment.invoiceId}`,
      detailAr: `${payment.amountSar} ر.س — مرجع ${payment.referenceMasked} (تجريبي)`,
      detailEn: `${payment.amountSar} SAR — ref ${payment.referenceMasked} (demo)`,
      amountSar: payment.amountSar,
      date: payment.date,
      daysLeft: null,
    });
  }
  return alerts;
}

/* ── CSV export (RBAC-safe) ─────────────────────────────────────────── */

const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/**
 * Supervisor export carries NO amounts (blank columns + restricted
 * note row); finance roles get amounts with REQUIRED where unset.
 */
export function invoicesCsv(
  state: BillingState,
  role: Role,
  today: string,
): string {
  const header = [
    'invoice_number',
    'client_code',
    'period',
    'status',
    'subtotal_sar',
    'vat_percent',
    'vat_sar',
    'total_sar',
    'paid_sar',
    'balance_sar',
    'due_date',
    'demo',
  ];
  const rows = [header.map(csvCell).join(',')];
  if (!canSeeAmounts(role)) {
    rows.push(csvCell('RESTRICTED: amounts hidden for supervisor role'));
    return rows.join('\n');
  }
  for (const invoice of state.invoices) {
    const client = state.clients.find((c) => c.id === invoice.clientId);
    const balance = invoiceBalanceSar(
      invoice,
      state.payments,
      state.creditNotes,
    );
    rows.push(
      [
        invoice.number,
        client?.code ?? invoice.clientId,
        invoice.period,
        effectiveInvoiceStatus(
          invoice,
          state.payments,
          state.creditNotes,
          today,
        ),
        invoice.subtotalSar ?? 'REQUIRED',
        invoice.vatRatePercent ?? 'REQUIRED',
        invoice.vatAmountSar ?? 'REQUIRED',
        invoice.totalSar ?? 'REQUIRED',
        invoicePaidSar(invoice.id, state.payments),
        balance ?? 'REQUIRED',
        invoice.dueDate ?? '',
        'DEMO',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return rows.join('\n');
}

export function nextInvoiceNumber(state: BillingState): string {
  return `INV-DEMO-${String(state.invoices.length + 1).padStart(4, '0')}`;
}

export function nextCreditNoteNumber(state: BillingState): string {
  return `CN-DEMO-${String(state.creditNotes.length + 1).padStart(4, '0')}`;
}

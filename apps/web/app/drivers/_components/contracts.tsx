'use client';

/**
 * VIVANTIA NOVA Drivers Portal — Phase 14: client contracts & invoicing.
 *
 * Demo clients only, labelled DEMO. Contract rates, payment terms, and
 * the VAT percentage are REQUIRED configurable fields (unset by
 * default): invoices stay draft-blocked with REQUIRED amounts until a
 * GM/Admin enters demo values — nothing is invented.
 * RBAC (lib/drivers/contracts.ts): GM/Admin full incl. rates/issue/
 * void/credit note; Accountant draft + record payment only;
 * Supervisor operational view with NO amounts (stricter reading).
 */
import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  Download,
  FileText,
  Plus,
  Printer,
  Receipt,
  Scale,
  Users,
} from 'lucide-react';

import type { DemoDriver } from '~/lib/drivers/demo-data';
import { todayIso } from '~/lib/drivers/operations';
import type { Role } from '~/lib/drivers/permissions';
import {
  agingBuckets,
  billingAlerts,
  canCreateDraftInvoice,
  canCreditNote,
  canEditRates,
  canIssueInvoice,
  canManageContracts,
  canRecordPayment,
  canSeeAmounts,
  canVoidInvoice,
  createCreditNote,
  effectiveInvoiceStatus,
  generateDraftInvoice,
  invoiceBalanceSar,
  invoiceBlockers,
  invoiceCreditedSar,
  invoicePaidSar,
  invoicesCsv,
  issueInvoice,
  maskClientEmail,
  maskClientPhone,
  nextCreditNoteNumber,
  nextInvoiceNumber,
  receivablesKpis,
  recordPayment,
  refreshDraftInvoice,
  voidInvoice,
  type BillingState,
  type ClientContract,
  type ContractStatus,
  type DocCheckStatus,
  type Invoice,
  type PaymentMethod,
  type RateModel,
} from '~/lib/drivers/contracts';

import { fmt, type Lang } from './labels';

const card =
  'min-w-0 rounded-2xl border border-[#E1E8E4] bg-white p-4 shadow-sm sm:p-5';
const btnSolid =
  'flex items-center gap-2 rounded-xl bg-[#0B4A36] px-3 py-2.5 text-sm font-bold text-[#F8F6EE] hover:bg-[#083A2B] disabled:cursor-not-allowed disabled:opacity-50';
const btnOutline =
  'flex items-center gap-2 rounded-xl border border-[#0B4A36] bg-white px-3 py-2.5 text-sm font-bold text-[#0B4A36] hover:bg-[#EEF5F1] disabled:cursor-not-allowed disabled:opacity-50';
const inputCls =
  'w-full min-w-0 rounded-xl border border-[#E1E8E4] px-3 py-2.5 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50';

const T = {
  ar: {
    title: 'العقود والفوترة',
    demoNote:
      'بيانات تجريبية: العملاء وهميون وموسومون DEMO. أسعار العقود وشروط الدفع ونسبة ضريبة القيمة المضافة حقول REQUIRED غير مضبوطة — تبقى الفواتير مسودة محظورة بمبالغ REQUIRED حتى يُدخل المدير العام/المشرف قيماً تجريبية. لا تُخترع أي أسعار أو ضرائب.',
    supervisorNote:
      'عرض تشغيلي للمشرف: حالات العملاء والعقود وتواريخها فقط — لا مبالغ ولا أسعار إطلاقاً (قراءة أكثر صرامة).',
    accountantNote:
      'المحاسب: إنشاء مسودات فواتير وتسجيل دفعات فقط — لا إصدار ولا إلغاء ولا تعديل أسعار.',
    tabs: {
      clients: 'العملاء والعقود',
      invoices: 'الفواتير',
      aging: 'أعمار الذمم',
    },
    kpis: {
      outstanding: 'ذمم مستحقة',
      overdue: 'متأخرة',
      collected: 'محصّلة',
      blocked: 'مسودات محظورة',
      active: 'عقود نشطة',
      expiring: 'تنتهي ≤ ٣٠ يوماً',
    },
    sar: 'ر.س',
    required: 'REQUIRED',
    vatTitle: 'نسبة ضريبة القيمة المضافة (قابلة للضبط)',
    vatUnset:
      'غير مضبوطة (REQUIRED) — إصدار الفواتير النهائية محظور حتى إدخال النسبة التعاقدية/التجريبية.',
    vatSet: 'النسبة المدخلة تجريبياً',
    save: 'حفظ',
    clients: 'العملاء (DEMO)',
    platform: 'منصة',
    direct: 'مباشر',
    active: 'نشط',
    inactive: 'غير نشط',
    contact: 'جهة الاتصال',
    city: 'المدينة',
    addClient: 'إضافة عميل تجريبي',
    clientNameEn: 'اسم العميل (EN)',
    clientNameAr: 'اسم العميل (AR)',
    contracts: 'العقود',
    addContract: 'إضافة عقد تجريبي',
    contractStatus: {
      draft: 'مسودة',
      active: 'نشط',
      expired: 'منتهٍ',
      terminated: 'منهى',
    } as Record<ContractStatus, string>,
    rateModel: {
      per_order: 'لكل طلب',
      per_driver: 'لكل سائق',
      monthly: 'شهري ثابت',
    } as Record<RateModel, string>,
    rate: 'السعر التعاقدي (ر.س)',
    terms: 'شروط الدفع (أيام)',
    cycle: 'دورة الفوترة',
    monthly: 'شهرية',
    weekly: 'أسبوعية',
    start: 'البداية',
    end: 'النهاية',
    docs: 'قائمة مستندات العقد (عناوين فقط)',
    docNames: {
      signedContract: 'العقد الموقّع',
      crCopy: 'نسخة السجل التجاري',
      vatCertificate: 'شهادة ضريبة القيمة المضافة',
      bankLetter: 'خطاب البنك',
    },
    docStatus: {
      missing: 'مفقود',
      received: 'مستلم',
      verified: 'موثّق',
    } as Record<DocCheckStatus, string>,
    generate: 'توليد مسودة فاتورة',
    period: 'الفترة (YYYY-MM)',
    contract: 'العقد',
    invoices: 'الفواتير',
    noInvoices: 'لا فواتير بعد — ولّد مسودة من عقد نشط.',
    status: {
      draft: 'مسودة',
      issued: 'مصدرة',
      partially_paid: 'مدفوعة جزئياً',
      paid: 'مدفوعة',
      overdue: 'متأخرة',
      void: 'ملغاة',
    },
    blockers: {
      rate_required: 'سعر العقد REQUIRED',
      vat_required: 'نسبة الضريبة REQUIRED',
      terms_required: 'شروط الدفع REQUIRED',
      contract_not_active: 'العقد غير نشط',
    } as Record<string, string>,
    blockedTitle: 'مسودة محظورة — لا يمكن الإصدار:',
    line: 'البند',
    qty: 'الكمية',
    unitRate: 'سعر الوحدة',
    amount: 'المبلغ',
    subtotal: 'المجموع قبل الضريبة',
    vat: 'ضريبة القيمة المضافة',
    total: 'الإجمالي',
    paidAmt: 'المدفوع',
    credited: 'إشعارات دائنة',
    balance: 'المتبقي',
    issue: 'إصدار الفاتورة',
    refresh: 'تحديث المسودة بالأسعار المدخلة',
    voidBtn: 'إلغاء (Void)',
    print: 'طباعة الفاتورة',
    due: 'الاستحقاق',
    issuedOn: 'تاريخ الإصدار',
    recordPayment: 'تسجيل دفعة',
    payAmount: 'المبلغ (ر.س)',
    payDate: 'التاريخ',
    payMethod: 'الطريقة',
    payRef: 'المرجع (يُخزّن مقنّعاً)',
    methods: {
      bank_transfer: 'تحويل بنكي',
      cash: 'نقداً',
      cheque: 'شيك',
      other: 'أخرى',
    } as Record<PaymentMethod, string>,
    payments: 'الدفعات',
    creditNote: 'إشعار دائن',
    creditReason: 'سبب الإشعار الدائن',
    exportCsv: 'تصدير CSV',
    agingTitle: 'أعمار الذمم المدينة (تجريبي)',
    buckets: {
      current: 'جارية (غير مستحقة)',
      d1_30: '١–٣٠ يوماً تأخير',
      d31_60: '٣١–٦٠ يوماً',
      d61_90: '٦١–٩٠ يوماً',
      d90plus: '+٩٠ يوماً',
    },
    agingRequired: 'فواتير مستبعدة لأن مبالغها REQUIRED',
    alertsTitle: 'تنبيهات الفوترة (أدوار مالية فقط)',
    errors: {
      forbidden: 'غير مسموح لدورك.',
      rate_required: 'سعر العقد REQUIRED — أدخله أولاً (مدير عام/مشرف).',
      vat_required: 'نسبة الضريبة REQUIRED — اضبطها أولاً.',
      terms_required: 'شروط الدفع REQUIRED — أدخلها في العقد.',
      contract_not_active: 'العقد غير نشط.',
      invalid_transition: 'انتقال حالة غير صالح.',
      invalid_amount: 'مبلغ غير صالح.',
      overpayment: 'المبلغ يتجاوز المتبقي — الدفع الزائد محظور.',
      locked: 'الفاتورة المصدرة مقفلة — استخدم إشعاراً دائناً أو الإلغاء.',
    } as Record<string, string>,
    done: 'تم (تجريبي).',
    printTitle: 'فاتورة ضريبية — VIVANTIA NOVA (DEMO)',
    cr: 'السجل التجاري',
    vatNo: 'الرقم الضريبي',
    address: 'العنوان',
    qr: 'رمز QR',
    buyer: 'المشتري',
  },
  en: {
    title: 'Contracts & Invoicing',
    demoNote:
      'Demo data: clients are fictional and labelled DEMO. Contract rates, payment terms, and the VAT percentage are REQUIRED configurable fields, unset by default — invoices stay draft-blocked with REQUIRED amounts until a GM/Admin enters demo values. No rate or tax is invented.',
    supervisorNote:
      'Supervisor operational view: client/contract status and dates only — no amounts or rates anywhere (stricter reading).',
    accountantNote:
      'Accountant: create draft invoices and record payments only — no issue, void, or rate edits.',
    tabs: {
      clients: 'Clients & contracts',
      invoices: 'Invoices',
      aging: 'Aging',
    },
    kpis: {
      outstanding: 'Receivables outstanding',
      overdue: 'Overdue',
      collected: 'Collected',
      blocked: 'Draft-blocked',
      active: 'Active contracts',
      expiring: 'Expiring ≤30d',
    },
    sar: 'SAR',
    required: 'REQUIRED',
    vatTitle: 'VAT percentage (configurable)',
    vatUnset:
      'Not configured (REQUIRED) — final invoice issue is blocked until the contractual/demo rate is entered.',
    vatSet: 'Entered demo rate',
    save: 'Save',
    clients: 'Clients (DEMO)',
    platform: 'Platform',
    direct: 'Direct',
    active: 'Active',
    inactive: 'Inactive',
    contact: 'Contact',
    city: 'City',
    addClient: 'Add demo client',
    clientNameEn: 'Client name (EN)',
    clientNameAr: 'Client name (AR)',
    contracts: 'Contracts',
    addContract: 'Add demo contract',
    contractStatus: {
      draft: 'Draft',
      active: 'Active',
      expired: 'Expired',
      terminated: 'Terminated',
    } as Record<ContractStatus, string>,
    rateModel: {
      per_order: 'Per order',
      per_driver: 'Per driver',
      monthly: 'Monthly flat',
    } as Record<RateModel, string>,
    rate: 'Contract rate (SAR)',
    terms: 'Payment terms (days)',
    cycle: 'Billing cycle',
    monthly: 'Monthly',
    weekly: 'Weekly',
    start: 'Start',
    end: 'End',
    docs: 'Contract document checklist (placeholders)',
    docNames: {
      signedContract: 'Signed contract',
      crCopy: 'CR copy',
      vatCertificate: 'VAT certificate',
      bankLetter: 'Bank letter',
    },
    docStatus: {
      missing: 'Missing',
      received: 'Received',
      verified: 'Verified',
    } as Record<DocCheckStatus, string>,
    generate: 'Generate draft invoice',
    period: 'Period (YYYY-MM)',
    contract: 'Contract',
    invoices: 'Invoices',
    noInvoices: 'No invoices yet — generate a draft from an active contract.',
    status: {
      draft: 'Draft',
      issued: 'Issued',
      partially_paid: 'Partially paid',
      paid: 'Paid',
      overdue: 'Overdue',
      void: 'Void',
    },
    blockers: {
      rate_required: 'Contract rate REQUIRED',
      vat_required: 'VAT % REQUIRED',
      terms_required: 'Payment terms REQUIRED',
      contract_not_active: 'Contract not active',
    } as Record<string, string>,
    blockedTitle: 'Draft-blocked — cannot issue:',
    line: 'Line item',
    qty: 'Qty',
    unitRate: 'Unit rate',
    amount: 'Amount',
    subtotal: 'Subtotal',
    vat: 'VAT',
    total: 'Total',
    paidAmt: 'Paid',
    credited: 'Credit notes',
    balance: 'Balance',
    issue: 'Issue invoice',
    refresh: 'Refresh draft with entered rates',
    voidBtn: 'Void',
    print: 'Print invoice',
    due: 'Due',
    issuedOn: 'Issued',
    recordPayment: 'Record payment',
    payAmount: 'Amount (SAR)',
    payDate: 'Date',
    payMethod: 'Method',
    payRef: 'Reference (stored masked)',
    methods: {
      bank_transfer: 'Bank transfer',
      cash: 'Cash',
      cheque: 'Cheque',
      other: 'Other',
    } as Record<PaymentMethod, string>,
    payments: 'Payments',
    creditNote: 'Credit note',
    creditReason: 'Credit note reason',
    exportCsv: 'Export CSV',
    agingTitle: 'Receivables aging (demo)',
    buckets: {
      current: 'Current (not due)',
      d1_30: '1–30 days overdue',
      d31_60: '31–60 days',
      d61_90: '61–90 days',
      d90plus: '90+ days',
    },
    agingRequired: 'Invoices excluded because amounts are REQUIRED',
    alertsTitle: 'Billing alerts (finance roles only)',
    errors: {
      forbidden: 'Not permitted for your role.',
      rate_required: 'Contract rate REQUIRED — enter it first (GM/Admin).',
      vat_required: 'VAT % REQUIRED — configure it first.',
      terms_required: 'Payment terms REQUIRED — enter them on the contract.',
      contract_not_active: 'Contract is not active.',
      invalid_transition: 'Invalid status transition.',
      invalid_amount: 'Invalid amount.',
      overpayment: 'Amount exceeds balance — overpayment blocked.',
      locked: 'Issued invoice is locked — use a credit note or void.',
    } as Record<string, string>,
    done: 'Done (demo).',
    printTitle: 'Tax Invoice — VIVANTIA NOVA (DEMO)',
    cr: 'CR',
    vatNo: 'VAT number',
    address: 'Address',
    qr: 'QR code',
    buyer: 'Buyer',
  },
};

export interface ContractsProps {
  lang: Lang;
  role: Role;
  state: BillingState;
  drivers: DemoDriver[];
  onChange: (
    next: BillingState,
    action: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
  onAudit: (
    action: string,
    module: string,
    entityId: string,
    detailAr: string,
    detailEn: string,
  ) => void;
}

export function ContractsModule(props: ContractsProps) {
  const { lang, role, state, drivers } = props;
  const t = T[lang];
  const today = todayIso();
  const seeAmounts = canSeeAmounts(role);
  const manage = canManageContracts(role);
  const [tab, setTab] = useState<'clients' | 'invoices' | 'aging'>('clients');
  const [clientId, setClientId] = useState(state.clients[0]?.id ?? '');
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [vatInput, setVatInput] = useState('');
  const [genContractId, setGenContractId] = useState('');
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [cnAmount, setCnAmount] = useState('');
  const [cnReason, setCnReason] = useState('');
  const [newClientEn, setNewClientEn] = useState('');
  const [newClientAr, setNewClientAr] = useState('');

  const kpis = useMemo(() => receivablesKpis(state, today), [state, today]);
  const aging = useMemo(() => agingBuckets(state, today), [state, today]);
  const alerts = useMemo(
    () => (seeAmounts ? billingAlerts(state, today) : []),
    [state, today, seeAmounts],
  );
  const client =
    state.clients.find((c) => c.id === clientId) ?? state.clients[0];
  const invoice =
    state.invoices.find((i) => i.id === invoiceId) ?? state.invoices[0];

  const money = (v: number | null) =>
    !seeAmounts
      ? '••••••'
      : v === null
        ? t.required
        : `${fmt(v, lang)} ${t.sar}`;

  const fail = (error?: string) =>
    setMessage(t.errors[error ?? 'invalid_transition'] ?? error ?? '');

  const saveVat = () => {
    if (!canEditRates(role)) return fail('forbidden');
    const value = vatInput.trim() === '' ? null : Number(vatInput);
    if (
      value !== null &&
      (!Number.isFinite(value) || value < 0 || value > 100)
    ) {
      return fail('invalid_amount');
    }
    props.onChange(
      { ...state, vatRatePercent: value },
      'vat_rate_configured',
      'billing',
      `ضبط نسبة ضريبة تجريبية: ${value ?? 'REQUIRED'}`,
      `Configured demo VAT %: ${value ?? 'REQUIRED'}`,
    );
    setMessage(t.done);
  };

  const updateContract = (
    contract: ClientContract,
    patch: Partial<ClientContract>,
    detailEn: string,
  ) => {
    if (!manage) return fail('forbidden');
    props.onChange(
      {
        ...state,
        contracts: state.contracts.map((c) =>
          c.id === contract.id ? { ...c, ...patch } : c,
        ),
      },
      'contract_updated',
      contract.id,
      `تحديث عقد تجريبي ${contract.code}`,
      detailEn,
    );
    setMessage(t.done);
  };

  const addClient = () => {
    if (!manage || !newClientEn.trim()) return;
    const n = state.clients.length + 1;
    const added = {
      id: `client-demo-${Date.now()}`,
      code: `CL-DEMO-${n}`,
      nameAr: `${newClientAr.trim() || newClientEn.trim()} (DEMO)`,
      nameEn: `DEMO ${newClientEn.trim()} (fictional)`,
      type: 'direct' as const,
      contactNameAr: 'جهة اتصال تجريبية',
      contactNameEn: 'Demo contact',
      contactPhone: '0500000199',
      contactEmail: 'demo-new@example.invalid',
      cityAr: 'REQUIRED',
      cityEn: 'REQUIRED',
      status: 'active' as const,
    };
    props.onChange(
      { ...state, clients: [...state.clients, added] },
      'client_added',
      added.id,
      `إضافة عميل تجريبي ${added.code}`,
      `Added demo client ${added.code}`,
    );
    setClientId(added.id);
    setNewClientEn('');
    setNewClientAr('');
  };

  const addContract = () => {
    if (!manage || !client) return;
    const n = state.contracts.length + 1;
    const contract: ClientContract = {
      id: `contract-demo-${Date.now()}`,
      code: `CT-DEMO-${n}`,
      clientId: client.id,
      startDate: today,
      endDate: today,
      billingCycle: 'monthly',
      rateModel: 'per_order',
      rateSar: null,
      paymentTermsDays: null,
      status: 'draft',
      documents: {
        signedContract: 'missing',
        crCopy: 'missing',
        vatCertificate: 'missing',
        bankLetter: 'missing',
      },
    };
    props.onChange(
      { ...state, contracts: [...state.contracts, contract] },
      'contract_added',
      contract.id,
      `إضافة عقد تجريبي ${contract.code} (سعر REQUIRED)`,
      `Added demo contract ${contract.code} (rate REQUIRED)`,
    );
  };

  const generate = () => {
    const contract =
      state.contracts.find((c) => c.id === genContractId) ??
      state.contracts.find((c) => c.status === 'active') ??
      state.contracts[0];
    if (!contract) return;
    const owner = state.clients.find((c) => c.id === contract.clientId);
    if (!owner) return;
    const result = generateDraftInvoice({
      id: `inv-${Date.now()}`,
      number: nextInvoiceNumber(state),
      client: owner,
      contract,
      drivers,
      period,
      vatRatePercent: state.vatRatePercent,
      today,
      role,
    });
    if (!result.ok || !result.value) return fail(result.error);
    props.onChange(
      { ...state, invoices: [result.value, ...state.invoices] },
      'invoice_draft_generated',
      result.value.id,
      `توليد مسودة فاتورة تجريبية ${result.value.number} لفترة ${period}`,
      `Generated demo draft invoice ${result.value.number} for ${period}`,
    );
    setInvoiceId(result.value.id);
    setTab('invoices');
    setMessage(t.done);
  };

  const replaceInvoice = (
    next: Invoice,
    action: string,
    detailAr: string,
    detailEn: string,
  ) => {
    props.onChange(
      {
        ...state,
        invoices: state.invoices.map((i) => (i.id === next.id ? next : i)),
      },
      action,
      next.id,
      detailAr,
      detailEn,
    );
    setMessage(t.done);
  };

  const doIssue = (inv: Invoice) => {
    const contract = state.contracts.find((c) => c.id === inv.contractId);
    const result = issueInvoice(inv, contract, role, today);
    if (!result.ok || !result.value) return fail(result.error);
    replaceInvoice(
      result.value,
      'invoice_issued',
      `إصدار فاتورة تجريبية ${inv.number}`,
      `Issued demo invoice ${inv.number}`,
    );
  };

  const doRefresh = (inv: Invoice) => {
    const contract = state.contracts.find((c) => c.id === inv.contractId);
    if (!contract) return;
    const result = refreshDraftInvoice(inv, contract, state.vatRatePercent);
    if (!result.ok || !result.value) return fail(result.error);
    replaceInvoice(
      result.value,
      'invoice_draft_refreshed',
      `تحديث مسودة فاتورة ${inv.number} بالأسعار المدخلة`,
      `Refreshed draft invoice ${inv.number} with entered rates`,
    );
  };

  const doVoid = (inv: Invoice) => {
    const result = voidInvoice(inv, role, 'Demo void');
    if (!result.ok || !result.value) return fail(result.error);
    replaceInvoice(
      result.value,
      'invoice_voided',
      `إلغاء فاتورة تجريبية ${inv.number}`,
      `Voided demo invoice ${inv.number}`,
    );
  };

  const doPayment = (inv: Invoice) => {
    const result = recordPayment({
      id: `pay-${Date.now()}`,
      invoice: inv,
      payments: state.payments,
      creditNotes: state.creditNotes,
      amountSar: Number(payAmount),
      date: payDate,
      method: payMethod,
      reference: payRef,
      role,
    });
    if (!result.ok || !result.value) return fail(result.error);
    props.onChange(
      { ...state, payments: [result.value, ...state.payments] },
      'invoice_payment_recorded',
      inv.id,
      `تسجيل دفعة تجريبية على ${inv.number} (مرجع مقنّع)`,
      `Recorded demo payment on ${inv.number} (masked reference)`,
    );
    setPayAmount('');
    setPayRef('');
    setMessage(t.done);
  };

  const doCreditNote = (inv: Invoice) => {
    const result = createCreditNote({
      id: `cn-${Date.now()}`,
      number: nextCreditNoteNumber(state),
      invoice: inv,
      payments: state.payments,
      creditNotes: state.creditNotes,
      amountSar: Number(cnAmount),
      date: today,
      reasonAr: cnReason || 'تصحيح تجريبي',
      reasonEn: cnReason || 'Demo correction',
      role,
    });
    if (!result.ok || !result.value) return fail(result.error);
    props.onChange(
      { ...state, creditNotes: [result.value, ...state.creditNotes] },
      'credit_note_created',
      inv.id,
      `إشعار دائن تجريبي ${result.value.number} على ${inv.number}`,
      `Demo credit note ${result.value.number} on ${inv.number}`,
    );
    setCnAmount('');
    setCnReason('');
    setMessage(t.done);
  };

  const exportCsv = () => {
    const csv = invoicesCsv(state, role, today);
    const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vivantia-nova-invoices-demo.csv';
    link.click();
    URL.revokeObjectURL(url);
    props.onAudit(
      'invoices_exported',
      'contracts',
      'invoices',
      'تصدير CSV للفواتير (آمن حسب الدور)',
      'Exported invoices CSV (RBAC-safe)',
    );
  };

  const printInvoice = (inv: Invoice) => {
    props.onAudit(
      'invoice_printed',
      'contracts',
      inv.id,
      `طباعة فاتورة تجريبية ${inv.number} (عناوين REQUIRED)`,
      `Printed demo invoice ${inv.number} (REQUIRED placeholders)`,
    );
    document.body.classList.add('vn-printing-payslip');
    window.print();
    document.body.classList.remove('vn-printing-payslip');
  };

  const kpiCards: [string, string][] = [
    [t.kpis.outstanding, money(kpis.outstandingSar)],
    [t.kpis.overdue, money(kpis.overdueSar)],
    [t.kpis.collected, money(kpis.collectedSar)],
    [t.kpis.blocked, fmt(kpis.draftBlockedCount, lang)],
    [t.kpis.active, fmt(kpis.activeContracts, lang)],
    [t.kpis.expiring, fmt(kpis.expiringContracts, lang)],
  ];

  return (
    <div className="space-y-4" data-testid="contracts-module">
      <div className="rounded-2xl bg-[#00261A] p-5 text-[#F8F6EE]">
        <h2 className="flex items-center gap-2 text-xl font-extrabold">
          <Receipt className="size-6 text-[#E8B04B]" aria-hidden />
          {t.title}
          <span className="rounded-full bg-[#E8B04B] px-2 py-0.5 text-xs font-bold text-[#00261A]">
            DEMO
          </span>
        </h2>
        <p className="mt-2 text-sm text-[#F8F6EE]/85">{t.demoNote}</p>
        {role === 'supervisor' && (
          <p className="mt-2 text-sm font-semibold text-[#E8B04B]">
            {t.supervisorNote}
          </p>
        )}
        {role === 'accountant' && (
          <p className="mt-2 text-sm font-semibold text-[#E8B04B]">
            {t.accountantNote}
          </p>
        )}
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-xs font-medium text-[#6B7C74]">{label}</p>
            <p className="mt-1 truncate text-lg font-extrabold text-[#0C1F18]">
              {value}
            </p>
            <span className="mt-1 block h-1 w-10 rounded bg-[#E8B04B]" />
          </div>
        ))}
      </section>

      {message && (
        <p
          role="status"
          className="rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm font-semibold text-[#5c430f]"
        >
          {message}
        </p>
      )}

      {/* VAT configuration */}
      <section className={card} data-testid="vat-settings">
        <h3 className="font-extrabold text-[#0B4A36]">{t.vatTitle}</h3>
        <p className="mt-1 text-sm text-[#3d5249]">
          {state.vatRatePercent === null || !seeAmounts
            ? t.vatUnset
            : `${t.vatSet}: ${fmt(state.vatRatePercent, lang)}%`}
        </p>
        {canEditRates(role) && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="min-w-40 flex-1 text-xs font-bold text-[#3d5249]">
              VAT %
              <input
                data-testid="vat-input"
                className={inputCls}
                inputMode="decimal"
                placeholder={t.required}
                value={vatInput}
                onChange={(e) => setVatInput(e.target.value)}
              />
            </label>
            <button type="button" className={btnSolid} onClick={saveVat}>
              {t.save}
            </button>
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {(
          [
            ['clients', Users, t.tabs.clients],
            ['invoices', FileText, t.tabs.invoices],
            ['aging', Scale, t.tabs.aging],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            data-billing-tab={key}
            onClick={() => setTab(key)}
            className={
              tab === key
                ? 'flex items-center gap-2 rounded-full bg-[#0B4A36] px-4 py-2 text-sm font-bold text-[#F8F6EE]'
                : 'flex items-center gap-2 rounded-full bg-[#EEF5F1] px-4 py-2 text-sm font-bold text-[#0B4A36]'
            }
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
        <button type="button" className={btnOutline} onClick={exportCsv}>
          <Download className="size-4" aria-hidden />
          {t.exportCsv}
        </button>
      </div>

      {tab === 'clients' && client && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className={card}>
            <h3 className="font-extrabold text-[#0B4A36]">{t.clients}</h3>
            <div className="mt-3 space-y-2">
              {state.clients.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-client={c.id}
                  onClick={() => setClientId(c.id)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-start text-sm ${
                    c.id === client.id
                      ? 'border-[#E8B04B] bg-[#FEF8E6] font-bold'
                      : 'border-[#E1E8E4] bg-white'
                  }`}
                >
                  <span className="block truncate">
                    {lang === 'ar' ? c.nameAr : c.nameEn}
                  </span>
                  <span className="text-xs text-[#6B7C74]">
                    {c.code} · {c.type === 'platform' ? t.platform : t.direct} ·{' '}
                    {c.status === 'active' ? t.active : t.inactive}
                  </span>
                </button>
              ))}
            </div>
            {manage && (
              <div className="mt-4 space-y-2">
                <input
                  className={inputCls}
                  placeholder={t.clientNameEn}
                  value={newClientEn}
                  onChange={(e) => setNewClientEn(e.target.value)}
                />
                <input
                  className={inputCls}
                  placeholder={t.clientNameAr}
                  value={newClientAr}
                  onChange={(e) => setNewClientAr(e.target.value)}
                />
                <button
                  type="button"
                  className={btnOutline}
                  onClick={addClient}
                >
                  <Plus className="size-4" aria-hidden />
                  {t.addClient}
                </button>
              </div>
            )}
          </section>

          <section className={card} data-testid="client-profile">
            <h3 className="truncate text-lg font-extrabold text-[#0C1F18]">
              {lang === 'ar' ? client.nameAr : client.nameEn}
            </h3>
            <dl className="mt-2 grid gap-1 text-sm text-[#3d5249] sm:grid-cols-2">
              <div>
                {t.contact}:{' '}
                {lang === 'ar' ? client.contactNameAr : client.contactNameEn}
              </div>
              <div dir="ltr" className="text-start">
                {maskClientPhone(client.contactPhone, role)}
              </div>
              <div dir="ltr" className="truncate text-start">
                {maskClientEmail(client.contactEmail, role)}
              </div>
              <div>
                {t.city}: {lang === 'ar' ? client.cityAr : client.cityEn}
              </div>
            </dl>

            <h4 className="mt-5 font-extrabold text-[#0B4A36]">
              {t.contracts}
            </h4>
            <div className="mt-2 space-y-3">
              {state.contracts
                .filter((c) => c.clientId === client.id)
                .map((contract) => (
                  <ContractCard
                    key={contract.id}
                    contract={contract}
                    lang={lang}
                    t={t}
                    seeAmounts={seeAmounts}
                    manage={manage}
                    money={money}
                    onUpdate={updateContract}
                  />
                ))}
            </div>
            {manage && (
              <button
                type="button"
                className={`${btnOutline} mt-3`}
                onClick={addContract}
              >
                <Plus className="size-4" aria-hidden />
                {t.addContract}
              </button>
            )}

            {canCreateDraftInvoice(role) && (
              <div className="mt-5 rounded-xl bg-[#EEF5F1] p-3">
                <h4 className="font-extrabold text-[#0B4A36]">{t.generate}</h4>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="min-w-44 flex-1 text-xs font-bold text-[#3d5249]">
                    {t.contract}
                    <select
                      data-testid="gen-contract"
                      className={inputCls}
                      value={genContractId}
                      onChange={(e) => setGenContractId(e.target.value)}
                    >
                      <option value="">—</option>
                      {state.contracts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {t.contractStatus[c.status]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-32 text-xs font-bold text-[#3d5249]">
                    {t.period}
                    <input
                      data-testid="gen-period"
                      className={inputCls}
                      value={period}
                      onChange={(e) => setPeriod(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    data-testid="generate-invoice"
                    className={btnSolid}
                    onClick={generate}
                  >
                    {t.generate}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className={card}>
            <h3 className="font-extrabold text-[#0B4A36]">{t.invoices}</h3>
            {state.invoices.length === 0 && (
              <p className="mt-2 text-sm text-[#6B7C74]">{t.noInvoices}</p>
            )}
            <div className="mt-3 space-y-2">
              {state.invoices.map((inv) => {
                const status = effectiveInvoiceStatus(
                  inv,
                  state.payments,
                  state.creditNotes,
                  today,
                );
                return (
                  <button
                    key={inv.id}
                    type="button"
                    data-invoice={inv.id}
                    onClick={() => setInvoiceId(inv.id)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-start text-sm ${
                      invoice?.id === inv.id
                        ? 'border-[#E8B04B] bg-[#FEF8E6] font-bold'
                        : 'border-[#E1E8E4] bg-white'
                    }`}
                  >
                    <span className="flex flex-wrap justify-between gap-2">
                      <span>{inv.number}</span>
                      <span>{money(inv.totalSar)}</span>
                    </span>
                    <span className="text-xs text-[#6B7C74]">
                      {inv.period} · {t.status[status]}
                      {inv.dueDate ? ` · ${t.due} ${inv.dueDate}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {invoice ? (
            <InvoiceDetail
              invoice={invoice}
              state={state}
              lang={lang}
              role={role}
              t={t}
              today={today}
              money={money}
              pay={{
                payAmount,
                setPayAmount,
                payDate,
                setPayDate,
                payMethod,
                setPayMethod,
                payRef,
                setPayRef,
              }}
              cn={{ cnAmount, setCnAmount, cnReason, setCnReason }}
              onIssue={() => doIssue(invoice)}
              onRefresh={() => doRefresh(invoice)}
              onVoid={() => doVoid(invoice)}
              onPayment={() => doPayment(invoice)}
              onCreditNote={() => doCreditNote(invoice)}
              onPrint={() => printInvoice(invoice)}
            />
          ) : (
            <section className={card}>
              <p className="text-sm text-[#6B7C74]">{t.noInvoices}</p>
            </section>
          )}
        </div>
      )}

      {tab === 'aging' && (
        <section className={card} data-testid="aging">
          <h3 className="font-extrabold text-[#0B4A36]">{t.agingTitle}</h3>
          <div className="mt-4 space-y-3">
            {(
              [
                ['current', aging.current],
                ['d1_30', aging.d1_30],
                ['d31_60', aging.d31_60],
                ['d61_90', aging.d61_90],
                ['d90plus', aging.d90plus],
              ] as const
            ).map(([key, value]) => {
              const max = Math.max(
                aging.current,
                aging.d1_30,
                aging.d31_60,
                aging.d61_90,
                aging.d90plus,
                1,
              );
              return (
                <div key={key} data-aging-bucket={key}>
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="font-semibold text-[#3d5249]">
                      {t.buckets[key]}
                    </span>
                    <span className="font-extrabold">{money(value)}</span>
                  </div>
                  <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#EEF5F1]">
                    <div
                      className={`h-full rounded-full ${key === 'current' ? 'bg-[#0B4A36]' : 'bg-[#E8B04B]'}`}
                      style={{
                        width: `${seeAmounts ? Math.round((value / max) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 flex items-center gap-2 text-sm text-[#5c430f]">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {t.agingRequired}: {fmt(aging.requiredCount, lang)}
          </p>
          {alerts.length > 0 && (
            <div className="mt-5">
              <h4 className="font-extrabold text-[#0B4A36]">{t.alertsTitle}</h4>
              <ul className="mt-2 space-y-1 text-sm text-[#3d5249]">
                {alerts.map((a) => (
                  <li key={a.id} data-billing-alert={a.kind}>
                    {lang === 'ar' ? a.titleAr : a.titleEn} —{' '}
                    {lang === 'ar' ? a.detailAr : a.detailEn}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ContractCard(props: {
  contract: ClientContract;
  lang: Lang;
  t: (typeof T)['en'];
  seeAmounts: boolean;
  manage: boolean;
  money: (v: number | null) => string;
  onUpdate: (
    c: ClientContract,
    patch: Partial<ClientContract>,
    detailEn: string,
  ) => void;
}) {
  const { contract, t, lang } = props;
  const [rate, setRate] = useState(
    contract.rateSar === null ? '' : String(contract.rateSar),
  );
  const [terms, setTerms] = useState(
    contract.paymentTermsDays === null ? '' : String(contract.paymentTermsDays),
  );
  return (
    <div
      className="rounded-xl border border-[#E1E8E4] p-3"
      data-contract={contract.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-[#0C1F18]">{contract.code}</strong>
        <span className="rounded-full bg-[#EEF5F1] px-2 py-0.5 text-xs font-bold text-[#0B4A36]">
          {t.contractStatus[contract.status]}
        </span>
      </div>
      <p className="mt-1 text-sm text-[#3d5249]">
        {t.rateModel[contract.rateModel]} ·{' '}
        {contract.billingCycle === 'monthly' ? t.monthly : t.weekly} · {t.start}{' '}
        {contract.startDate} · {t.end} {contract.endDate}
      </p>
      <p className="mt-1 text-sm text-[#3d5249]">
        {t.rate}: <strong>{props.money(contract.rateSar)}</strong> · {t.terms}:{' '}
        <strong>
          {contract.paymentTermsDays === null
            ? t.required
            : fmt(contract.paymentTermsDays, lang)}
        </strong>
      </p>
      {props.manage && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-bold text-[#3d5249]">
            {t.rate}
            <input
              data-testid={`rate-${contract.id}`}
              className={inputCls}
              inputMode="decimal"
              placeholder={t.required}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
          <label className="text-xs font-bold text-[#3d5249]">
            {t.terms}
            <input
              data-testid={`terms-${contract.id}`}
              className={inputCls}
              inputMode="numeric"
              placeholder={t.required}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
            />
          </label>
          <label className="text-xs font-bold text-[#3d5249]">
            {t.contract}
            <select
              className={inputCls}
              value={contract.status}
              onChange={(e) =>
                props.onUpdate(
                  contract,
                  { status: e.target.value as ContractStatus },
                  `Updated demo contract ${contract.code} status`,
                )
              }
            >
              {(Object.keys(t.contractStatus) as ContractStatus[]).map((s) => (
                <option key={s} value={s}>
                  {t.contractStatus[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-[#3d5249]">
            {t.rate}
            <select
              className={inputCls}
              value={contract.rateModel}
              onChange={(e) =>
                props.onUpdate(
                  contract,
                  { rateModel: e.target.value as RateModel },
                  `Updated demo contract ${contract.code} rate model`,
                )
              }
            >
              {(Object.keys(t.rateModel) as RateModel[]).map((m) => (
                <option key={m} value={m}>
                  {t.rateModel[m]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            data-testid={`save-contract-${contract.id}`}
            className={btnSolid}
            onClick={() =>
              props.onUpdate(
                contract,
                {
                  rateSar: rate.trim() === '' ? null : Number(rate),
                  paymentTermsDays: terms.trim() === '' ? null : Number(terms),
                },
                `Entered demo rate/terms for contract ${contract.code}`,
              )
            }
          >
            {t.save}
          </button>
        </div>
      )}
      <div className="mt-3">
        <p className="text-xs font-bold text-[#3d5249]">{t.docs}</p>
        <ul className="mt-1 grid gap-1 text-sm sm:grid-cols-2">
          {(Object.keys(t.docNames) as (keyof typeof t.docNames)[]).map(
            (key) => (
              <li
                key={key}
                data-contract-doc={key}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#F1F5F2] px-2 py-1.5"
              >
                <span>{t.docNames[key]}</span>
                {props.manage ? (
                  <select
                    aria-label={t.docNames[key]}
                    className="rounded-lg border border-[#E1E8E4] bg-white px-1 py-1 text-xs"
                    value={contract.documents[key]}
                    onChange={(e) =>
                      props.onUpdate(
                        contract,
                        {
                          documents: {
                            ...contract.documents,
                            [key]: e.target.value as DocCheckStatus,
                          },
                        },
                        `Updated demo contract document ${key}`,
                      )
                    }
                  >
                    {(Object.keys(t.docStatus) as DocCheckStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {t.docStatus[s]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <strong>{t.docStatus[contract.documents[key]]}</strong>
                )}
              </li>
            ),
          )}
        </ul>
      </div>
    </div>
  );
}

function InvoiceDetail(props: {
  invoice: Invoice;
  state: BillingState;
  lang: Lang;
  role: Role;
  t: (typeof T)['en'];
  today: string;
  money: (v: number | null) => string;
  pay: {
    payAmount: string;
    setPayAmount: (v: string) => void;
    payDate: string;
    setPayDate: (v: string) => void;
    payMethod: PaymentMethod;
    setPayMethod: (v: PaymentMethod) => void;
    payRef: string;
    setPayRef: (v: string) => void;
  };
  cn: {
    cnAmount: string;
    setCnAmount: (v: string) => void;
    cnReason: string;
    setCnReason: (v: string) => void;
  };
  onIssue: () => void;
  onRefresh: () => void;
  onVoid: () => void;
  onPayment: () => void;
  onCreditNote: () => void;
  onPrint: () => void;
}) {
  const { invoice, state, t, lang, role } = props;
  const contract = state.contracts.find((c) => c.id === invoice.contractId);
  const buyer = state.clients.find((c) => c.id === invoice.clientId);
  const status = effectiveInvoiceStatus(
    invoice,
    state.payments,
    state.creditNotes,
    props.today,
  );
  const blockers =
    invoice.status === 'draft' ? invoiceBlockers(invoice, contract) : [];
  const balance = invoiceBalanceSar(invoice, state.payments, state.creditNotes);
  const payments = state.payments.filter((p) => p.invoiceId === invoice.id);
  const creditNotes = state.creditNotes.filter(
    (c) => c.invoiceId === invoice.id,
  );

  return (
    <section className={card} data-testid="invoice-detail">
      {/* Printable bilingual invoice (REQUIRED placeholders) */}
      <div className="vn-payslip-overlay">
        <div className="vn-print-area rounded-2xl border border-[#E1E8E4] bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#E8B04B] pb-3">
            <div>
              <p className="text-lg font-extrabold text-[#00261A]">
                VIVANTIA NOVA
              </p>
              <p className="text-sm font-bold text-[#0B4A36]">{t.printTitle}</p>
              <p className="text-xs text-[#6B7C74]">
                {t.cr}: REQUIRED · {t.vatNo}: REQUIRED · {t.address}: REQUIRED
              </p>
            </div>
            <div className="rounded-xl border border-dashed border-[#6B7C74] px-3 py-2 text-center text-xs font-bold text-[#6B7C74]">
              {t.qr}
              <br />
              REQUIRED
            </div>
          </div>
          <p className="mt-3 text-sm">
            <strong>{invoice.number}</strong> · {invoice.period} ·{' '}
            {t.status[status]}
            {invoice.issueDate ? ` · ${t.issuedOn} ${invoice.issueDate}` : ''}
            {invoice.dueDate ? ` · ${t.due} ${invoice.dueDate}` : ''}
          </p>
          <p className="text-sm text-[#3d5249]">
            {t.buyer}:{' '}
            {buyer
              ? lang === 'ar'
                ? buyer.nameAr
                : buyer.nameEn
              : invoice.clientId}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="bg-[#EEF5F1] text-start">
                  <th className="px-2 py-2 text-start">{t.line}</th>
                  <th className="px-2 py-2 text-start">{t.qty}</th>
                  <th className="px-2 py-2 text-start">{t.unitRate}</th>
                  <th className="px-2 py-2 text-start">{t.amount}</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((line, i) => (
                  <tr key={i} className="border-b border-[#E1E8E4]">
                    <td className="px-2 py-2">
                      {lang === 'ar' ? line.descriptionAr : line.descriptionEn}
                    </td>
                    <td className="px-2 py-2">{fmt(line.quantity, lang)}</td>
                    <td className="px-2 py-2">
                      {props.money(line.unitRateSar)}
                    </td>
                    <td className="px-2 py-2">{props.money(line.amountSar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-2">
              <dt>{t.subtotal}</dt>
              <dd className="font-bold">{props.money(invoice.subtotalSar)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>
                {t.vat}
                {invoice.vatRatePercent !== null && canSeeAmounts(role)
                  ? ` (${fmt(invoice.vatRatePercent, lang)}%)`
                  : ' (REQUIRED)'}
              </dt>
              <dd className="font-bold">{props.money(invoice.vatAmountSar)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-[#E8B04B] pt-1 text-base">
              <dt className="font-extrabold">{t.total}</dt>
              <dd className="font-extrabold">
                {props.money(invoice.totalSar)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>{t.paidAmt}</dt>
              <dd>{props.money(invoicePaidSar(invoice.id, state.payments))}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>{t.credited}</dt>
              <dd>
                {props.money(invoiceCreditedSar(invoice.id, state.creditNotes))}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="font-bold">{t.balance}</dt>
              <dd className="font-extrabold">{props.money(balance)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {blockers.length > 0 && (
        <div
          className="mt-3 rounded-xl border border-[#E8B04B] bg-[#FEF8E6] px-3 py-2 text-sm font-semibold text-[#5c430f]"
          data-testid="invoice-blockers"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4" aria-hidden />
            {t.blockedTitle}
          </span>
          <ul className="mt-1 list-inside list-disc">
            {blockers.map((b) => (
              <li key={b}>{t.blockers[b] ?? b}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {invoice.status === 'draft' && canIssueInvoice(role) && (
          <button
            type="button"
            data-testid="issue-invoice"
            className={btnSolid}
            onClick={props.onIssue}
          >
            {t.issue}
          </button>
        )}
        {invoice.status === 'draft' && canCreateDraftInvoice(role) && (
          <button
            type="button"
            className={btnOutline}
            onClick={props.onRefresh}
          >
            {t.refresh}
          </button>
        )}
        {invoice.status !== 'void' &&
          invoice.status !== 'paid' &&
          canVoidInvoice(role) && (
            <button type="button" className={btnOutline} onClick={props.onVoid}>
              {t.voidBtn}
            </button>
          )}
        <button type="button" className={btnOutline} onClick={props.onPrint}>
          <Printer className="size-4" aria-hidden />
          {t.print}
        </button>
      </div>

      {canRecordPayment(role) &&
        ['issued', 'partially_paid', 'overdue'].includes(status) && (
          <div className="mt-5 rounded-xl bg-[#EEF5F1] p-3">
            <h4 className="font-extrabold text-[#0B4A36]">{t.recordPayment}</h4>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-bold text-[#3d5249]">
                {t.payAmount}
                <input
                  data-testid="pay-amount"
                  className={inputCls}
                  inputMode="decimal"
                  value={props.pay.payAmount}
                  onChange={(e) => props.pay.setPayAmount(e.target.value)}
                />
              </label>
              <label className="text-xs font-bold text-[#3d5249]">
                {t.payDate}
                <input
                  type="date"
                  className={inputCls}
                  value={props.pay.payDate}
                  onChange={(e) => props.pay.setPayDate(e.target.value)}
                />
              </label>
              <label className="text-xs font-bold text-[#3d5249]">
                {t.payMethod}
                <select
                  className={inputCls}
                  value={props.pay.payMethod}
                  onChange={(e) =>
                    props.pay.setPayMethod(e.target.value as PaymentMethod)
                  }
                >
                  {(Object.keys(t.methods) as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {t.methods[m]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold text-[#3d5249]">
                {t.payRef}
                <input
                  className={inputCls}
                  value={props.pay.payRef}
                  onChange={(e) => props.pay.setPayRef(e.target.value)}
                />
              </label>
            </div>
            <button
              type="button"
              data-testid="record-payment"
              className={`${btnSolid} mt-2`}
              onClick={props.onPayment}
            >
              {t.recordPayment}
            </button>
          </div>
        )}

      {canCreditNote(role) &&
        ['issued', 'partially_paid', 'overdue'].includes(status) && (
          <div className="mt-4 rounded-xl bg-[#F1F5F2] p-3">
            <h4 className="font-extrabold text-[#0B4A36]">{t.creditNote}</h4>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-bold text-[#3d5249]">
                {t.payAmount}
                <input
                  className={inputCls}
                  inputMode="decimal"
                  value={props.cn.cnAmount}
                  onChange={(e) => props.cn.setCnAmount(e.target.value)}
                />
              </label>
              <label className="text-xs font-bold text-[#3d5249]">
                {t.creditReason}
                <input
                  className={inputCls}
                  value={props.cn.cnReason}
                  onChange={(e) => props.cn.setCnReason(e.target.value)}
                />
              </label>
            </div>
            <button
              type="button"
              className={`${btnOutline} mt-2`}
              onClick={props.onCreditNote}
            >
              {t.creditNote}
            </button>
          </div>
        )}

      {(payments.length > 0 || creditNotes.length > 0) && (
        <div className="mt-4 text-sm text-[#3d5249]">
          <h4 className="font-extrabold text-[#0B4A36]">{t.payments}</h4>
          <ul className="mt-1 space-y-1">
            {payments.map((p) => (
              <li key={p.id} data-payment={p.id}>
                {p.date} · {t.methods[p.method]} · {props.money(p.amountSar)} ·{' '}
                {p.referenceMasked}
              </li>
            ))}
            {creditNotes.map((c) => (
              <li key={c.id}>
                {c.number} · {c.date} · −{props.money(c.amountSar)} ·{' '}
                {lang === 'ar' ? c.reasonAr : c.reasonEn}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

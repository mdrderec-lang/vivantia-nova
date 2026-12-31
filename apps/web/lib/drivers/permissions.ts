/**
 * VIVANTIA NOVA Drivers Portal — RBAC permission map (master prompt v3.0,
 * Part 10). Pure TypeScript, no imports, no I/O.
 *
 * The matrix below is transcribed EXACTLY from Part 10. Do not "improve" it
 * without updating the spec. 'limited' is a real third state in the spec
 * (Supervisor payroll period, Supervisor edit, Accountant bulk export):
 * `can()` returns false for it, `access()` exposes it so the UI can render
 * the limited variant instead of full access or a hard block.
 *
 * Payroll approval (approve_payroll): GM + Admin, confirmed by founder
 * decision 2026-12-31.
 *
 * Phase 2 note: this map is enforced in the demo UI only. In production the
 * same matrix must ALSO be enforced server-side (Supabase RLS + API checks);
 * client-side gating is never a security boundary.
 */

export type Role = 'general_manager' | 'admin' | 'supervisor' | 'accountant';

export const ROLES: Role[] = [
  'general_manager',
  'admin',
  'supervisor',
  'accountant',
];

export type Permission =
  | 'view_driver_list'
  | 'view_basic_profile'
  | 'view_full_iqama'
  | 'view_iban'
  | 'view_salary'
  | 'view_payroll_period'
  | 'create_driver'
  | 'edit_driver'
  | 'edit_salary_rule'
  | 'approve_deductions'
  | 'calculate_payroll'
  | 'approve_payroll'
  | 'export_payroll'
  | 'upload_documents'
  | 'verify_documents'
  | 'download_documents'
  | 'assign_vehicle'
  | 'add_violations'
  | 'suspend_driver'
  | 'terminate_driver'
  | 'archive_driver'
  | 'restore_archived_driver'
  | 'view_audit_log'
  | 'bulk_export_drivers'
  | 'manage_payroll_rules';

export type Access = 'yes' | 'limited' | 'no';

const Y = 'yes' as const;
const L = 'limited' as const;
const N = 'no' as const;

/** Part 10 matrix: rows = permissions, columns in spec order. */
export const PERMISSION_MATRIX: Record<Permission, Record<Role, Access>> = {
  //                                    Accountant Supervisor Admin GM
  view_driver_list: {
    accountant: Y,
    supervisor: Y,
    admin: Y,
    general_manager: Y,
  },
  view_basic_profile: {
    accountant: Y,
    supervisor: Y,
    admin: Y,
    general_manager: Y,
  },
  view_full_iqama: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  view_iban: { accountant: Y, supervisor: N, admin: Y, general_manager: Y },
  view_salary: { accountant: Y, supervisor: N, admin: Y, general_manager: Y },
  view_payroll_period: {
    accountant: Y,
    supervisor: L,
    admin: Y,
    general_manager: Y,
  },
  create_driver: { accountant: N, supervisor: N, admin: Y, general_manager: Y },
  edit_driver: { accountant: N, supervisor: L, admin: Y, general_manager: Y },
  edit_salary_rule: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  approve_deductions: {
    accountant: Y,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  calculate_payroll: {
    accountant: Y,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  approve_payroll: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  export_payroll: {
    accountant: Y,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  upload_documents: {
    accountant: N,
    supervisor: Y,
    admin: Y,
    general_manager: Y,
  },
  verify_documents: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  download_documents: {
    accountant: N,
    supervisor: Y,
    admin: Y,
    general_manager: Y,
  },
  assign_vehicle: {
    accountant: N,
    supervisor: Y,
    admin: Y,
    general_manager: Y,
  },
  add_violations: {
    accountant: N,
    supervisor: Y,
    admin: Y,
    general_manager: Y,
  },
  suspend_driver: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  terminate_driver: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  archive_driver: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  restore_archived_driver: {
    accountant: N,
    supervisor: N,
    admin: N,
    general_manager: Y,
  },
  view_audit_log: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  bulk_export_drivers: {
    accountant: L,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
  manage_payroll_rules: {
    accountant: N,
    supervisor: N,
    admin: Y,
    general_manager: Y,
  },
};

export function access(role: Role, permission: Permission): Access {
  return PERMISSION_MATRIX[permission][role];
}

/** Full access only; 'limited' deliberately returns false. */
export function can(role: Role, permission: Permission): boolean {
  return access(role, permission) === 'yes';
}

export function isLimited(role: Role, permission: Permission): boolean {
  return access(role, permission) === 'limited';
}

/* ── Field masking helpers (PDPL-aware, Part 10/12) ─────────────────── */

export const MASK = '••••••';

/** Full iqama only for Admin/GM; everyone else sees first+last digits. */
export function maskIqama(fullIqama: string, role: Role): string {
  if (can(role, 'view_full_iqama')) return fullIqama;
  const digits = fullIqama.replace(/\D/g, '');
  if (digits.length < 5) return MASK;
  return `${digits[0]}${MASK}${digits.slice(-3)}`;
}

/** IBAN visible to Accountant/Admin/GM; masked for Supervisor. */
export function maskIban(iban: string, role: Role): string {
  if (can(role, 'view_iban')) return iban;
  const compact = iban.replace(/\s/g, '');
  return `${compact.slice(0, 4)} ${MASK} ${MASK} ${compact.slice(-4)}`;
}

/** Salary/net amounts: Supervisor never sees a figure. */
export function maskMoney(
  amount: number,
  role: Role,
  format: (n: number) => string,
): string {
  return can(role, 'view_salary') ? format(amount) : MASK;
}

export function canSeeSalary(role: Role): boolean {
  return can(role, 'view_salary');
}

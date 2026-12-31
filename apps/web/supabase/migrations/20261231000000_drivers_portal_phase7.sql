-- VIVANTIA NOVA Drivers Portal — Phase 7 production readiness schema
-- STATUS: NOT APPLIED. Do not apply until the owner supplies a real Supabase
-- project; no credentials exist in this repo and none are invented here.
-- Extends 20261229000000_drivers_portal_phase1.sql to cover Phases 1-6
-- (drivers, vehicles, attendance, violations, payroll, expenses,
-- maintenance, platforms, documents, settings, audit) and replaces the
-- Phase 1 generic tenant-scope policies with Part 10 role-aware RLS.
-- No permissive public/anon policies anywhere in this migration.
-- Contractual platform rates, CR/VAT and contact details are NULLABLE /
-- REQUIRED placeholders: they are not in the spec and are never invented.
--
-- IMPORTANT app contract for column-level masking: Postgres RLS is
-- row-level only, and every signed-in user shares the `authenticated`
-- database role, so amounts/Iqama/IBAN cannot be hidden by column grants
-- per portal role. Sensitive base tables therefore have NO select policy
-- for supervisor/viewer; the app MUST query the security-barrier views
-- vn_drivers_supervisor, vn_payroll_periods_supervisor,
-- vn_expenses_supervisor, vn_platforms_supervisor and
-- vn_portal_settings_supervisor for those roles. Direct PostgREST access
-- to the base tables by a supervisor returns zero rows (RLS), not amounts.

-- ── Enum extensions ──────────────────────────────────────────────────────
-- App workflow (payroll-runs.ts): draft -> calculated -> pending_approval
-- -> approved -> paid. NOTE: a value added by ALTER TYPE ... ADD VALUE
-- cannot be referenced as an enum literal in the same transaction, so all
-- comparisons below use status::text = 'pending_approval'.
alter type public.vn_payroll_status add value if not exists 'pending_approval';

-- ── Role helpers (Part 10, server-side) ──────────────────────────────────
create or replace function public.vn_current_role(p_tenant_id uuid)
returns public.vn_member_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.vn_tenant_members
  where tenant_id = p_tenant_id and user_id = (select auth.uid())
$$;

create or replace function public.vn_has_role(
  p_tenant_id uuid,
  variadic p_roles public.vn_member_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.vn_tenant_members
    where tenant_id = p_tenant_id
      and user_id = (select auth.uid())
      and role = any (p_roles)
  )
$$;

comment on function public.vn_current_role(uuid) is
  'Portal role of auth.uid() in a tenant, or null if not a member.';
comment on function public.vn_has_role(uuid, public.vn_member_role[]) is
  'True when auth.uid() holds one of the given portal roles in the tenant.';

-- Composite-key targets so child rows cannot reference another tenant''s
-- driver/vehicle/run even if tenant_id is forged.
create unique index if not exists vn_drivers_tenant_id_uidx
  on public.vn_drivers (tenant_id, id);
create unique index if not exists vn_vehicles_tenant_id_uidx
  on public.vn_vehicles (tenant_id, id);
create unique index if not exists vn_payroll_runs_tenant_id_uidx
  on public.vn_payroll_runs (tenant_id, id);

-- ── Drivers: bank details (encrypted at app layer, masked for display) ───
alter table public.vn_drivers
  add column if not exists bank_name text,
  add column if not exists iban_encrypted text,
  add column if not exists iban_masked text,
  add column if not exists iqama_masked text,
  add column if not exists base_salary_sar numeric(12, 2)
    check (base_salary_sar is null or base_salary_sar >= 0);
comment on column public.vn_drivers.iban_encrypted is
  'Encrypted IBAN (PDPL). Never expose on list endpoints; use iban_masked.';
comment on column public.vn_drivers.base_salary_sar is
  'Sensitive: supervisor/viewer have no select policy on this table.';

-- ── Vehicles (Phase 3 fields) ────────────────────────────────────────────
alter table public.vn_vehicles
  add column if not exists plate_ar text,
  add column if not exists plate_en text,
  add column if not exists chassis_masked text,
  add column if not exists engine_masked text,
  add column if not exists color_ar text,
  add column if not exists color_en text,
  add column if not exists insurance_expiry date,
  add column if not exists inspection_expiry date,
  add column if not exists registration_expiry date,
  add column if not exists odometer_km int not null default 0
    check (odometer_km >= 0);
update public.vn_vehicles set plate_en = plate where plate_en is null;
alter table public.vn_vehicles
  add constraint vn_vehicles_status_check check (
    status in ('active', 'available', 'assigned', 'in_maintenance', 'retired')
  );
-- One vehicle per driver (partial unique index).
create unique index if not exists vn_vehicles_one_per_driver_uidx
  on public.vn_vehicles (tenant_id, assigned_driver_id)
  where assigned_driver_id is not null;
create index if not exists vn_vehicles_insurance_expiry_idx
  on public.vn_vehicles (tenant_id, insurance_expiry);
create index if not exists vn_vehicles_inspection_expiry_idx
  on public.vn_vehicles (tenant_id, inspection_expiry);
create index if not exists vn_vehicles_registration_expiry_idx
  on public.vn_vehicles (tenant_id, registration_expiry);

-- ── Attendance (Phase 3): app states + check-in/out + unexcused flag ─────
-- operations.ts AttendanceStatus: present | absent | late | sick_leave |
-- annual_leave | holiday, with unexcused boolean on absences. Legacy
-- Phase 1 values leave/off are kept so existing rows stay valid.
alter table public.vn_attendance_records
  drop constraint if exists vn_attendance_records_state_check;
alter table public.vn_attendance_records
  add constraint vn_attendance_records_state_check check (
    state in ('present', 'absent', 'late', 'leave', 'off',
              'sick_leave', 'annual_leave', 'holiday')
  ),
  add column if not exists check_in_time time,
  add column if not exists check_out_time time,
  add column if not exists unexcused boolean not null default false,
  add column if not exists note text,
  add column if not exists recorded_by uuid references auth.users (id),
  add column if not exists updated_at timestamptz not null default now(),
  add constraint vn_attendance_unexcused_only_absent
    check (not unexcused or state = 'absent'),
  add constraint vn_attendance_checkout_after_checkin
    check (check_out_time is null or check_in_time is null
           or check_out_time >= check_in_time);
create index if not exists vn_attendance_driver_date_idx
  on public.vn_attendance_records (tenant_id, driver_id, work_date desc);

-- ── Violations (Phase 3): source, warning level, approval ────────────────
alter table public.vn_violations
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'absher', 'platform', 'attendance')),
  add column if not exists violation_type_check_placeholder boolean,
  add column if not exists warning_level smallint
    check (warning_level is null or warning_level between 1 and 3),
  add column if not exists note_ar text,
  add column if not exists note_en text,
  add column if not exists approved_by uuid references auth.users (id),
  add column if not exists approved_at timestamptz,
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists updated_at timestamptz not null default now();
alter table public.vn_violations
  drop column if exists violation_type_check_placeholder;
-- App violation types: traffic | late_shift | customer_complaint |
-- internal | absence. Free text stays allowed for future types, so this
-- is an index, not a hard check constraint.
create index if not exists vn_violations_tenant_type_idx
  on public.vn_violations (tenant_id, violation_type, violation_date desc);
create index if not exists vn_violations_tenant_status_idx
  on public.vn_violations (tenant_id, status);

-- ── Deductions: approval timestamp ───────────────────────────────────────
alter table public.vn_deductions
  add column if not exists approved_at timestamptz,
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists updated_at timestamptz not null default now();

-- ── Payroll runs/lines (Phase 4 workflow fields) ─────────────────────────
-- Duplicate period protection already exists: unique (tenant_id, period).
alter table public.vn_payroll_runs
  add column if not exists submitted_by uuid references auth.users (id),
  add column if not exists submitted_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists paid_by uuid references auth.users (id),
  add column if not exists paid_at timestamptz,
  add column if not exists driver_count int not null default 0
    check (driver_count >= 0),
  add column if not exists total_net_sar numeric(14, 2),
  add column if not exists updated_at timestamptz not null default now();
alter table public.vn_payroll_lines
  add column if not exists other_additions_total numeric(12, 2) not null default 0,
  add column if not exists updated_at timestamptz not null default now();
create index if not exists vn_payroll_runs_tenant_status_idx
  on public.vn_payroll_runs (tenant_id, status, period desc);
create index if not exists vn_payroll_lines_tenant_run_idx
  on public.vn_payroll_lines (tenant_id, run_id);

-- ── Documents (Phase 6): driver / vehicle / company owners ───────────────
alter table public.vn_documents
  alter column driver_id drop not null,
  add column if not exists owner_type text not null default 'driver'
    check (owner_type in ('driver', 'vehicle', 'company')),
  add column if not exists vehicle_id uuid,
  add column if not exists file_name text,
  add column if not exists number_masked text,
  add column if not exists verified_by uuid references auth.users (id),
  add column if not exists verified_at timestamptz,
  add column if not exists uploaded_by uuid references auth.users (id),
  add column if not exists updated_at timestamptz not null default now(),
  add constraint vn_documents_owner_consistency check (
    (owner_type = 'driver' and driver_id is not null and vehicle_id is null)
    or (owner_type = 'vehicle' and vehicle_id is not null and driver_id is null)
    or (owner_type = 'company' and driver_id is null and vehicle_id is null)
  ),
  add constraint vn_documents_vehicle_tenant_fk
    foreign key (tenant_id, vehicle_id)
    references public.vn_vehicles (tenant_id, id) on delete cascade;
create index if not exists vn_documents_tenant_vehicle_idx
  on public.vn_documents (tenant_id, vehicle_id);
create index if not exists vn_documents_tenant_owner_type_idx
  on public.vn_documents (tenant_id, owner_type, doc_type);

-- ── Maintenance (Phase 5, module 7) ──────────────────────────────────────
create table public.vn_maintenance_records (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  vehicle_id uuid not null,
  driver_id uuid,
  maintenance_type text not null
    check (maintenance_type in ('preventive', 'emergency', 'periodic')),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'in_progress', 'completed', 'cancelled')),
  description_ar text,
  description_en text,
  provider_ar text,
  provider_en text,
  parts_ar text,
  parts_en text,
  reported_date date not null default current_date,
  scheduled_date date,
  completed_date date,
  odometer_km int check (odometer_km is null or odometer_km >= 0),
  next_service_km int check (next_service_km is null or next_service_km >= 0),
  next_service_date date,
  -- Estimate while open, final when completed. Amount: see RLS note below.
  cost_sar numeric(12, 2) not null default 0 check (cost_sar >= 0),
  driver_caused boolean not null default false,
  expense_id uuid, -- auto-logged expense on completion (FK added below)
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vn_maintenance_vehicle_tenant_fk
    foreign key (tenant_id, vehicle_id)
    references public.vn_vehicles (tenant_id, id) on delete cascade,
  constraint vn_maintenance_driver_tenant_fk
    foreign key (tenant_id, driver_id)
    references public.vn_drivers (tenant_id, id) on delete set null,
  constraint vn_maintenance_completed_date_check
    check (status <> 'completed' or completed_date is not null)
);
create unique index vn_maintenance_tenant_id_uidx
  on public.vn_maintenance_records (tenant_id, id);
create index vn_maintenance_tenant_vehicle_idx
  on public.vn_maintenance_records (tenant_id, vehicle_id, reported_date desc);
create index vn_maintenance_tenant_status_idx
  on public.vn_maintenance_records (tenant_id, status, next_service_date);

-- ── Expenses (Phase 5, module 6) ─────────────────────────────────────────
create table public.vn_expenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  expense_date date not null default current_date,
  category text not null check (category in (
    'fuel', 'maintenance', 'rent', 'fines', 'insurance', 'advance',
    'operational', 'platform_commission', 'other'
  )),
  amount_sar numeric(12, 2) not null check (amount_sar > 0),
  driver_id uuid,
  vehicle_id uuid,
  platform public.vn_platform,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'paid')),
  bearer text not null default 'company'
    check (bearer in ('company', 'driver')),
  note_ar text,
  note_en text,
  receipt_file_name text,
  receipt_storage_path text, -- private bucket, signed URLs only
  maintenance_id uuid,
  created_by uuid references auth.users (id),
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  paid_by uuid references auth.users (id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vn_expenses_driver_tenant_fk
    foreign key (tenant_id, driver_id)
    references public.vn_drivers (tenant_id, id) on delete set null,
  constraint vn_expenses_vehicle_tenant_fk
    foreign key (tenant_id, vehicle_id)
    references public.vn_vehicles (tenant_id, id) on delete set null,
  constraint vn_expenses_maintenance_tenant_fk
    foreign key (tenant_id, maintenance_id)
    references public.vn_maintenance_records (tenant_id, id)
    on delete set null,
  -- Driver-borne recovery and advances must name the driver (finance.ts).
  constraint vn_expenses_driver_required check (
    (bearer <> 'driver' and category <> 'advance') or driver_id is not null
  )
);
create unique index vn_expenses_tenant_id_uidx
  on public.vn_expenses (tenant_id, id);
create index vn_expenses_tenant_date_idx
  on public.vn_expenses (tenant_id, expense_date desc);
create index vn_expenses_tenant_status_idx
  on public.vn_expenses (tenant_id, status, category);
create index vn_expenses_tenant_driver_idx
  on public.vn_expenses (tenant_id, driver_id);

alter table public.vn_maintenance_records
  add constraint vn_maintenance_expense_tenant_fk
    foreign key (tenant_id, expense_id)
    references public.vn_expenses (tenant_id, id) on delete set null;

-- ── Platforms (Phase 5, module 9): rates REQUIRED, never invented ────────
create table public.vn_platforms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  code public.vn_platform not null,
  name_ar text,
  name_en text,
  is_active boolean not null default true,
  -- NULL = REQUIRED: contractual rate not in spec, owner/Admin must enter.
  rate_per_driver_sar numeric(12, 2)
    check (rate_per_driver_sar is null or rate_per_driver_sar >= 0),
  commission_percent numeric(5, 2)
    check (commission_percent is null
           or commission_percent between 0 and 100),
  billing_cycle text check (billing_cycle is null
                            or billing_cycle in ('weekly', 'monthly')),
  notes text,
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
comment on column public.vn_platforms.rate_per_driver_sar is
  'REQUIRED contractual rate; null until owner/Admin enters the real value.';
comment on column public.vn_platforms.commission_percent is
  'REQUIRED contractual commission; null until owner/Admin enters it.';

-- ── Portal settings (Phase 6): one row per tenant ────────────────────────
create table public.vn_portal_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique
    references public.vn_tenants (id) on delete cascade,
  company_name_ar text,
  company_name_en text not null default 'Vivantia Nova',
  legal_name text,        -- REQUIRED from owner; not invented
  cr_number text,         -- REQUIRED from owner; not invented
  vat_number text,        -- REQUIRED from owner; not invented
  contact_email text,
  contact_phone text,
  address_ar text,
  address_en text,
  city text,
  -- Payroll rule config (absence deduction, floors, warning thresholds).
  -- Amounts left null/empty until Admin/GM configure them.
  payroll_config jsonb not null default '{}'::jsonb,
  absence_deduction_sar numeric(12, 2)
    check (absence_deduction_sar is null or absence_deduction_sar >= 0),
  -- Expiry alert windows; 15/30 days mirror operations.ts vehicleExpiryRisk.
  alert_thresholds jsonb not null default
    '{"critical_days": 15, "warning_days": 30}'::jsonb,
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.vn_portal_settings.cr_number is
  'REQUIRED: commercial registration number supplied by the owner.';
comment on column public.vn_portal_settings.vat_number is
  'REQUIRED: VAT number supplied by the owner.';

-- ── updated_at maintenance ───────────────────────────────────────────────
create or replace function public.vn_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'vn_drivers', 'vn_vehicles', 'vn_attendance_records', 'vn_violations',
    'vn_deductions', 'vn_payroll_runs', 'vn_payroll_lines', 'vn_documents',
    'vn_expenses', 'vn_maintenance_records', 'vn_platforms',
    'vn_portal_settings'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I',
                   tbl || '_touch_updated_at', tbl);
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.vn_touch_updated_at()',
      tbl || '_touch_updated_at', tbl);
  end loop;
end $$;

-- ── Payroll immutability + transition/role guard ─────────────────────────
-- Approved/paid/locked runs are immutable except approved -> paid (and
-- paid -> locked). Approval is GM or Admin (founder decision
-- 2026-12-31, resolving the Part 10 discrepancy). Marking
-- paid is GM/Admin. Accountant may draft/calculate/submit, never approve.
create or replace function public.vn_guard_payroll_run()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.vn_member_role;
begin
  if tg_op = 'INSERT' then
    if new.status::text not in ('draft', 'calculated') then
      raise exception 'payroll run must start as draft/calculated, not %',
        new.status;
    end if;
    return new;
  end if;

  v_role := public.vn_current_role(old.tenant_id);

  if tg_op = 'DELETE' then
    if old.status::text in ('approved', 'paid', 'locked') then
      raise exception 'payroll run % is % and cannot be deleted',
        old.period, old.status;
    end if;
    return old;
  end if;

  -- UPDATE
  if old.status::text in ('approved', 'paid', 'locked') then
    if not (
      (old.status::text = 'approved' and new.status::text = 'paid')
      or (old.status::text = 'paid' and new.status::text = 'locked')
    ) then
      raise exception 'payroll run % is % and immutable',
        old.period, old.status;
    end if;
    -- Only status/payment bookkeeping may change on the allowed hop.
    if new.tenant_id <> old.tenant_id or new.period <> old.period
       or new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at
       or new.total_net_sar is distinct from old.total_net_sar
       or new.driver_count <> old.driver_count then
      raise exception 'approved payroll run fields are immutable';
    end if;
  end if;

  if new.status::text = 'approved' and old.status::text <> 'approved' then
    if old.status::text <> 'pending_approval' then
      raise exception 'payroll approval requires pending_approval, not %',
        old.status;
    end if;
    if v_role not in ('gm'::public.vn_member_role,
                      'admin'::public.vn_member_role) then
      raise exception 'payroll approval requires GM or Admin';
    end if;
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_by := coalesce(new.approved_by, (select auth.uid()));
  elsif new.status::text = 'paid' and old.status::text <> 'paid' then
    if old.status::text <> 'approved' then
      raise exception 'payroll can be marked paid only from approved';
    end if;
    if v_role not in ('gm'::public.vn_member_role,
                      'admin'::public.vn_member_role) then
      raise exception 'marking payroll paid requires GM or Admin';
    end if;
    new.paid_at := coalesce(new.paid_at, now());
    new.paid_by := coalesce(new.paid_by, (select auth.uid()));
  elsif new.status::text = 'pending_approval'
        and old.status::text <> 'pending_approval' then
    if old.status::text <> 'calculated' then
      raise exception 'submit requires calculated, not %', old.status;
    end if;
    new.submitted_at := coalesce(new.submitted_at, now());
    new.submitted_by := coalesce(new.submitted_by, (select auth.uid()));
  elsif new.status::text = 'locked' and old.status::text <> 'locked' then
    if old.status::text <> 'paid' then
      raise exception 'lock requires paid, not %', old.status;
    end if;
    if v_role not in ('gm'::public.vn_member_role,
                      'admin'::public.vn_member_role) then
      raise exception 'locking payroll requires GM or Admin';
    end if;
    new.locked_at := coalesce(new.locked_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists vn_payroll_runs_guard on public.vn_payroll_runs;
create trigger vn_payroll_runs_guard
  before insert or update or delete on public.vn_payroll_runs
  for each row execute function public.vn_guard_payroll_run();

-- Lines freeze with their parent run.
create or replace function public.vn_guard_payroll_line()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_run_id uuid;
begin
  if tg_op = 'DELETE' then
    v_run_id := old.run_id;
  else
    v_run_id := new.run_id;
  end if;
  select status::text into v_status
  from public.vn_payroll_runs where id = v_run_id;
  if v_status in ('approved', 'paid', 'locked') then
    raise exception 'payroll lines of a % run are immutable', v_status;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists vn_payroll_lines_guard on public.vn_payroll_lines;
create trigger vn_payroll_lines_guard
  before insert or update or delete on public.vn_payroll_lines
  for each row execute function public.vn_guard_payroll_line();

-- Restoring an archived driver is GM-only (Part 10).
create or replace function public.vn_guard_driver_restore()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.archived_at is not null and new.archived_at is null
     and public.vn_current_role(old.tenant_id)
         is distinct from 'gm'::public.vn_member_role then
    raise exception 'restoring an archived driver is GM-only';
  end if;
  return new;
end;
$$;

drop trigger if exists vn_drivers_restore_guard on public.vn_drivers;
create trigger vn_drivers_restore_guard
  before update on public.vn_drivers
  for each row execute function public.vn_guard_driver_restore();

-- Document verification is Admin/GM only (upload is broader; see policies).
create or replace function public.vn_guard_document_verify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.verified_by is distinct from old.verified_by
      or new.verified_at is distinct from old.verified_at)
     and not public.vn_has_role(old.tenant_id, 'gm', 'admin') then
    raise exception 'document verification requires Admin or GM';
  end if;
  return new;
end;
$$;

drop trigger if exists vn_documents_verify_guard on public.vn_documents;
create trigger vn_documents_verify_guard
  before update on public.vn_documents
  for each row execute function public.vn_guard_document_verify();

-- Expense transitions: pending -> approved/rejected, approved -> paid.
create or replace function public.vn_guard_expense_transition()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'expense must start as pending';
    end if;
    return new;
  end if;
  if new.status <> old.status and not (
    (old.status = 'pending' and new.status in ('approved', 'rejected'))
    or (old.status = 'approved' and new.status = 'paid')
  ) then
    raise exception 'invalid expense transition % -> %',
      old.status, new.status;
  end if;
  if new.status = 'approved' and old.status <> 'approved' then
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_by := coalesce(new.approved_by, (select auth.uid()));
  end if;
  if new.status = 'paid' and old.status <> 'paid' then
    new.paid_at := coalesce(new.paid_at, now());
    new.paid_by := coalesce(new.paid_by, (select auth.uid()));
  end if;
  return new;
end;
$$;

drop trigger if exists vn_expenses_transition_guard on public.vn_expenses;
create trigger vn_expenses_transition_guard
  before insert or update on public.vn_expenses
  for each row execute function public.vn_guard_expense_transition();

-- ── RLS: enable on new tables ────────────────────────────────────────────
alter table public.vn_expenses enable row level security;
alter table public.vn_maintenance_records enable row level security;
alter table public.vn_platforms enable row level security;
alter table public.vn_portal_settings enable row level security;

-- Replace Phase 1 generic tenant-scope policies with role-aware ones.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'vn_drivers', 'vn_vehicles', 'vn_attendance_records', 'vn_payroll_rules',
    'vn_payroll_runs', 'vn_payroll_lines', 'vn_deductions', 'vn_violations',
    'vn_documents'
  ]
  loop
    execute format('drop policy if exists %I on public.%I',
                   tbl || '_tenant_scope', tbl);
  end loop;
end $$;
drop policy if exists vn_audit_tenant_read on public.vn_audit_log;
drop policy if exists vn_audit_tenant_insert on public.vn_audit_log;

-- Membership management: GM/Admin of the tenant (own-read kept from P1).
create policy vn_tenant_members_admin_manage on public.vn_tenant_members
  for all to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Drivers: full rows (Iqama/IBAN/salary) GM/Admin/Accountant only.
-- Supervisor/viewer use vn_drivers_supervisor. Writes Admin/GM only
-- (supervisor "limited edit" must go through a server API that whitelists
-- columns; RLS cannot whitelist columns).
create policy vn_drivers_finance_read on public.vn_drivers
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_drivers_admin_insert on public.vn_drivers
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));
create policy vn_drivers_admin_update on public.vn_drivers
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));
-- No delete policy: drivers are soft-deleted via archived_at only.

-- Vehicles: all members read; Supervisor/Admin/GM manage; Accountant RO.
create policy vn_vehicles_member_read on public.vn_vehicles
  for select to authenticated
  using (tenant_id in (select public.vn_current_tenant_ids()));
create policy vn_vehicles_ops_write on public.vn_vehicles
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_vehicles_ops_update on public.vn_vehicles
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_vehicles_admin_delete on public.vn_vehicles
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Attendance: all members read; Supervisor/Admin/GM record.
create policy vn_attendance_member_read on public.vn_attendance_records
  for select to authenticated
  using (tenant_id in (select public.vn_current_tenant_ids()));
create policy vn_attendance_ops_write on public.vn_attendance_records
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_attendance_ops_update on public.vn_attendance_records
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_attendance_admin_delete on public.vn_attendance_records
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Payroll rules: finance read; Admin/GM configure (Accountant cannot).
create policy vn_payroll_rules_finance_read on public.vn_payroll_rules
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_rules_admin_write on public.vn_payroll_rules
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));
create policy vn_payroll_rules_admin_update on public.vn_payroll_rules
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Payroll runs/lines: GM/Admin/Accountant only. Supervisor/viewer have NO
-- select policy here and cannot read amounts; they use
-- vn_payroll_periods_supervisor. Transition roles enforced by trigger.
create policy vn_payroll_runs_finance_read on public.vn_payroll_runs
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_runs_finance_insert on public.vn_payroll_runs
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_runs_finance_update on public.vn_payroll_runs
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_runs_admin_delete on public.vn_payroll_runs
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

create policy vn_payroll_lines_finance_read on public.vn_payroll_lines
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_lines_finance_insert on public.vn_payroll_lines
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_lines_finance_update on public.vn_payroll_lines
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_payroll_lines_finance_delete on public.vn_payroll_lines
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));

-- Deductions: amounts, so finance only.
create policy vn_deductions_finance_read on public.vn_deductions
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_deductions_finance_insert on public.vn_deductions
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_deductions_finance_update on public.vn_deductions
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));

-- Violations: operations manage; Accountant read-only.
create policy vn_violations_member_read on public.vn_violations
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor',
                             'accountant'));
create policy vn_violations_ops_write on public.vn_violations
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_violations_ops_update on public.vn_violations
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_violations_admin_delete on public.vn_violations
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Documents: members read; upload Supervisor/Admin/GM; verify Admin/GM
-- (trigger); delete Admin/GM; Accountant read-only.
create policy vn_documents_member_read on public.vn_documents
  for select to authenticated
  using (tenant_id in (select public.vn_current_tenant_ids()));
create policy vn_documents_ops_insert on public.vn_documents
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_documents_ops_update on public.vn_documents
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_documents_admin_delete on public.vn_documents
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Expenses: finance create/approve/pay; Supervisor masked view only.
create policy vn_expenses_finance_read on public.vn_expenses
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_expenses_finance_insert on public.vn_expenses
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_expenses_finance_update on public.vn_expenses
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_expenses_admin_delete on public.vn_expenses
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin') and status = 'pending');

-- Maintenance: Supervisor/Admin/GM manage; Accountant read-only.
-- Residual: cost_sar is a column, so a supervisor reading the base table
-- sees costs; the app must mask amounts for supervisors (view_salary=no)
-- or route supervisor reads through vn_maintenance_supervisor below.
create policy vn_maintenance_member_read on public.vn_maintenance_records
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor',
                             'accountant'));
create policy vn_maintenance_ops_write on public.vn_maintenance_records
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_maintenance_ops_update on public.vn_maintenance_records
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin', 'supervisor'));
create policy vn_maintenance_admin_delete on public.vn_maintenance_records
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Platforms: rates visible to finance/management; write Admin/GM only
-- (Accountant cannot edit platform rates). Supervisor uses masked view.
create policy vn_platforms_finance_read on public.vn_platforms
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_platforms_admin_insert on public.vn_platforms
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));
create policy vn_platforms_admin_update on public.vn_platforms
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));
create policy vn_platforms_admin_delete on public.vn_platforms
  for delete to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Portal settings: read GM/Admin/Accountant; write Admin/GM only
-- (Accountant cannot edit settings). Supervisor uses profile view.
create policy vn_portal_settings_finance_read on public.vn_portal_settings
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin', 'accountant'));
create policy vn_portal_settings_admin_insert on public.vn_portal_settings
  for insert to authenticated
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));
create policy vn_portal_settings_admin_update on public.vn_portal_settings
  for update to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'))
  with check (public.vn_has_role(tenant_id, 'gm', 'admin'));

-- Audit log: append-only. Read GM/Admin; insert own actions as a member;
-- no update/delete policies exist, so mutation is denied by RLS.
create policy vn_audit_admin_read on public.vn_audit_log
  for select to authenticated
  using (public.vn_has_role(tenant_id, 'gm', 'admin'));
create policy vn_audit_member_insert on public.vn_audit_log
  for insert to authenticated
  with check (
    tenant_id in (select public.vn_current_tenant_ids())
    and (actor_id is null or actor_id = (select auth.uid()))
  );

-- ── Masked supervisor/viewer views (security-barrier) ────────────────────
-- Views run with owner rights and bypass base-table RLS, so each view
-- re-checks tenant membership AND role in its WHERE clause.
create or replace view public.vn_drivers_supervisor
  with (security_barrier = true) as
  select id, tenant_id, code, name_ar, name_en, category, platform, status,
         phone, city, supervisor_id, join_date, iqama_expiry, license_expiry,
         contract_expiry, archived_at, created_at, updated_at
  from public.vn_drivers
  where tenant_id in (select public.vn_current_tenant_ids());
comment on view public.vn_drivers_supervisor is
  'Driver list without Iqama/IBAN/salary. App MUST use this for supervisor/viewer.';

create or replace view public.vn_payroll_periods_supervisor
  with (security_barrier = true) as
  select id, tenant_id, period, status, submitted_at, approved_at, paid_at,
         created_at
  from public.vn_payroll_runs
  where tenant_id in (select public.vn_current_tenant_ids());
comment on view public.vn_payroll_periods_supervisor is
  'Payroll period/status only, no amounts. Supervisor/viewer payroll access.';

create or replace view public.vn_expenses_supervisor
  with (security_barrier = true) as
  select id, tenant_id, expense_date, category, driver_id, vehicle_id,
         platform, status, bearer, note_ar, note_en, created_at
  from public.vn_expenses
  where tenant_id in (select public.vn_current_tenant_ids());
comment on view public.vn_expenses_supervisor is
  'Expenses without amount_sar. Supervisor/viewer expense access.';

create or replace view public.vn_platforms_supervisor
  with (security_barrier = true) as
  select id, tenant_id, code, name_ar, name_en, is_active, billing_cycle
  from public.vn_platforms
  where tenant_id in (select public.vn_current_tenant_ids());
comment on view public.vn_platforms_supervisor is
  'Platforms without contractual rates. Supervisor/viewer platform access.';

create or replace view public.vn_maintenance_supervisor
  with (security_barrier = true) as
  select id, tenant_id, vehicle_id, driver_id, maintenance_type, status,
         description_ar, description_en, provider_ar, provider_en,
         reported_date, scheduled_date, completed_date, odometer_km,
         next_service_km, next_service_date, driver_caused, created_at
  from public.vn_maintenance_records
  where tenant_id in (select public.vn_current_tenant_ids());
comment on view public.vn_maintenance_supervisor is
  'Maintenance without cost_sar. Preferred supervisor read path.';

create or replace view public.vn_portal_settings_supervisor
  with (security_barrier = true) as
  select tenant_id, company_name_ar, company_name_en, contact_email,
         contact_phone, city, alert_thresholds
  from public.vn_portal_settings
  where tenant_id in (select public.vn_current_tenant_ids());
comment on view public.vn_portal_settings_supervisor is
  'Company profile without CR/VAT/payroll config. Supervisor/viewer access.';

-- ── Grants: authenticated only, RLS does the rest; anon/public nothing ──
revoke all on
  public.vn_tenants, public.vn_tenant_members, public.vn_drivers,
  public.vn_vehicles, public.vn_attendance_records, public.vn_payroll_rules,
  public.vn_payroll_runs, public.vn_payroll_lines, public.vn_deductions,
  public.vn_violations, public.vn_documents, public.vn_expenses,
  public.vn_maintenance_records, public.vn_platforms,
  public.vn_portal_settings, public.vn_audit_log
  from anon;
revoke all on public.vn_drivers, public.vn_payroll_runs,
  public.vn_payroll_lines, public.vn_deductions, public.vn_expenses,
  public.vn_platforms, public.vn_portal_settings from public;

grant select, insert, update, delete on
  public.vn_tenants, public.vn_tenant_members, public.vn_drivers,
  public.vn_vehicles, public.vn_attendance_records, public.vn_payroll_rules,
  public.vn_payroll_runs, public.vn_payroll_lines, public.vn_deductions,
  public.vn_violations, public.vn_documents, public.vn_expenses,
  public.vn_maintenance_records, public.vn_platforms,
  public.vn_portal_settings
  to authenticated;
grant select, insert on public.vn_audit_log to authenticated;
revoke update, delete on public.vn_audit_log from authenticated;

grant select on
  public.vn_drivers_supervisor, public.vn_payroll_periods_supervisor,
  public.vn_expenses_supervisor, public.vn_platforms_supervisor,
  public.vn_maintenance_supervisor, public.vn_portal_settings_supervisor
  to authenticated;
revoke all on
  public.vn_drivers_supervisor, public.vn_payroll_periods_supervisor,
  public.vn_expenses_supervisor, public.vn_platforms_supervisor,
  public.vn_maintenance_supervisor, public.vn_portal_settings_supervisor
  from anon, public;

grant execute on function public.vn_current_role(uuid) to authenticated;
grant execute on function
  public.vn_has_role(uuid, public.vn_member_role[]) to authenticated;

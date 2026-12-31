-- VIVANTIA NOVA Drivers Portal — Phase 1 schema (master prompt v3.0, Parts 5-7)
-- STATUS: NOT APPLIED. Pending Supabase project credentials from the owner.
-- Single-tenant today, tenant_id-ready: every business table carries
-- tenant_id uuid NOT NULL and RLS scopes every row to the caller's tenant(s).
-- No permissive public policies anywhere in this migration.

create extension if not exists pgcrypto;

-- ── Enums ────────────────────────────────────────────────────────────────
create type public.vn_driver_category as enum ('sponsored_t1', 'sponsored_t2', 'freelancer');
create type public.vn_platform as enum ('hungerstation', 'jahez', 'keeta', 'ninja');
create type public.vn_driver_status as enum ('active', 'suspended', 'on_leave', 'inactive', 'archived');
create type public.vn_deduction_source as enum ('violations', 'penalties', 'vehicle_damage', 'maintenance', 'advance', 'absence', 'misc');
create type public.vn_deduction_status as enum ('pending', 'approved', 'rejected', 'applied');
create type public.vn_payroll_status as enum ('draft', 'calculated', 'approved', 'paid', 'locked');
create type public.vn_freelancer_pay_type as enum ('fixed', 'per_order', 'hybrid');
create type public.vn_member_role as enum ('gm', 'admin', 'supervisor', 'accountant', 'viewer');

-- ── Tenants & membership ─────────────────────────────────────────────────
create table public.vn_tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.vn_tenant_members (
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.vn_member_role not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

-- Helper: tenant ids the signed-in user belongs to (RLS-safe).
create or replace function public.vn_current_tenant_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select tenant_id from public.vn_tenant_members where user_id = (select auth.uid())
$$;

-- ── Drivers ──────────────────────────────────────────────────────────────
create table public.vn_drivers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  code text not null,
  name_ar text not null,
  name_en text not null,
  category public.vn_driver_category not null,
  platform public.vn_platform,
  status public.vn_driver_status not null default 'active',
  phone text,
  email text,
  nationality text,
  city text,
  supervisor_id uuid references auth.users (id),
  join_date date,
  -- Sensitive identifiers: store encrypted/masked at the app layer (PDPL);
  -- never expose full values on list endpoints.
  iqama_number_encrypted text,
  iqama_expiry date,
  license_expiry date,
  contract_expiry date,
  -- Freelancer rule (admin-configurable, versioned via audit_log).
  freelancer_pay_type public.vn_freelancer_pay_type,
  freelancer_rule jsonb not null default '{}'::jsonb,
  minimum_net_floor numeric(12, 2) not null default 500,
  archived_at timestamptz, -- soft delete only
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create index vn_drivers_tenant_status_idx on public.vn_drivers (tenant_id, status);
create index vn_drivers_tenant_category_idx on public.vn_drivers (tenant_id, category);
create index vn_drivers_iqama_expiry_idx on public.vn_drivers (tenant_id, iqama_expiry);
create index vn_drivers_license_expiry_idx on public.vn_drivers (tenant_id, license_expiry);

-- ── Vehicles ─────────────────────────────────────────────────────────────
create table public.vn_vehicles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  plate text not null,
  make text,
  model text,
  year int,
  status text not null default 'active',
  assigned_driver_id uuid references public.vn_drivers (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, plate)
);
create index vn_vehicles_tenant_driver_idx on public.vn_vehicles (tenant_id, assigned_driver_id);

-- ── Attendance ───────────────────────────────────────────────────────────
create table public.vn_attendance_records (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  driver_id uuid not null references public.vn_drivers (id) on delete cascade,
  work_date date not null,
  state text not null check (state in ('present', 'absent', 'late', 'leave', 'off')),
  orders_count int not null default 0 check (orders_count >= 0),
  created_at timestamptz not null default now(),
  unique (tenant_id, driver_id, work_date)
);
create index vn_attendance_tenant_date_idx on public.vn_attendance_records (tenant_id, work_date);

-- ── Payroll ──────────────────────────────────────────────────────────────
create table public.vn_payroll_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  category public.vn_driver_category not null,
  version int not null default 1,
  effective_date date not null default current_date,
  -- T1: {base_amount:2000,target_orders:450,extra_order_rate:9,under_target_rate:7}
  -- T2: {package_amount:3200,threshold_orders:400,car_rent_deduction:1700}
  rule jsonb not null,
  changed_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (tenant_id, category, version)
);

create table public.vn_payroll_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  status public.vn_payroll_status not null default 'draft',
  locked_at timestamptz,
  approved_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (tenant_id, period)
);

create table public.vn_payroll_lines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  run_id uuid not null references public.vn_payroll_runs (id) on delete cascade,
  driver_id uuid not null references public.vn_drivers (id) on delete cascade,
  category public.vn_driver_category not null,
  orders_achieved int not null default 0,
  base_amount numeric(12, 2) not null default 0,
  orders_bonus numeric(12, 2) not null default 0,
  orders_deduction numeric(12, 2) not null default 0,
  package_deduction numeric(12, 2) not null default 0,
  other_deductions_total numeric(12, 2) not null default 0,
  net_payroll numeric(12, 2) not null default 0,
  minimum_floor_applied boolean not null default false,
  calculation_steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, run_id, driver_id)
);
create index vn_payroll_lines_tenant_driver_idx on public.vn_payroll_lines (tenant_id, driver_id);

-- ── Deductions & violations ──────────────────────────────────────────────
create table public.vn_deductions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  driver_id uuid not null references public.vn_drivers (id) on delete cascade,
  source public.vn_deduction_source not null,
  source_record_id uuid,
  amount numeric(12, 2) not null check (amount >= 0),
  reason text not null,
  status public.vn_deduction_status not null default 'pending',
  approved_by uuid references auth.users (id),
  applied_date date,
  period text check (period ~ '^\d{4}-\d{2}$'),
  created_at timestamptz not null default now()
);
create index vn_deductions_tenant_driver_status_idx
  on public.vn_deductions (tenant_id, driver_id, status);

create table public.vn_violations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  driver_id uuid not null references public.vn_drivers (id) on delete cascade,
  violation_date date not null,
  violation_type text not null,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  status public.vn_deduction_status not null default 'pending',
  created_at timestamptz not null default now()
);
create index vn_violations_tenant_driver_idx on public.vn_violations (tenant_id, driver_id);

-- ── Documents ────────────────────────────────────────────────────────────
create table public.vn_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  driver_id uuid not null references public.vn_drivers (id) on delete cascade,
  doc_type text not null, -- iqama | license | contract | health_card | other
  storage_path text, -- private bucket, signed URLs only
  expiry_date date,
  retention_until date,
  created_at timestamptz not null default now()
);
create index vn_documents_tenant_driver_idx on public.vn_documents (tenant_id, driver_id);
create index vn_documents_expiry_idx on public.vn_documents (tenant_id, expiry_date);

-- ── Audit log (append-only by policy: no update/delete policies) ─────────
create table public.vn_audit_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.vn_tenants (id) on delete cascade,
  actor_id uuid references auth.users (id),
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index vn_audit_tenant_entity_idx on public.vn_audit_log (tenant_id, entity, entity_id);
create index vn_audit_tenant_created_idx on public.vn_audit_log (tenant_id, created_at desc);

-- ── RLS: tenant-scoped everywhere, nothing public ─────────────────────────
alter table public.vn_tenants enable row level security;
alter table public.vn_tenant_members enable row level security;
alter table public.vn_drivers enable row level security;
alter table public.vn_vehicles enable row level security;
alter table public.vn_attendance_records enable row level security;
alter table public.vn_payroll_rules enable row level security;
alter table public.vn_payroll_runs enable row level security;
alter table public.vn_payroll_lines enable row level security;
alter table public.vn_deductions enable row level security;
alter table public.vn_violations enable row level security;
alter table public.vn_documents enable row level security;
alter table public.vn_audit_log enable row level security;

create policy vn_tenants_member_read on public.vn_tenants
  for select to authenticated
  using (id in (select public.vn_current_tenant_ids()));

create policy vn_tenant_members_own_read on public.vn_tenant_members
  for select to authenticated
  using (user_id = (select auth.uid()));

-- One tenant-scoped policy set per business table.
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
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (tenant_id in (select public.vn_current_tenant_ids()))
         with check (tenant_id in (select public.vn_current_tenant_ids()))',
      tbl || '_tenant_scope', tbl
    );
  end loop;
end $$;

-- Audit: members may read and append within their tenant; never mutate.
create policy vn_audit_tenant_read on public.vn_audit_log
  for select to authenticated
  using (tenant_id in (select public.vn_current_tenant_ids()));
create policy vn_audit_tenant_insert on public.vn_audit_log
  for insert to authenticated
  with check (tenant_id in (select public.vn_current_tenant_ids()));

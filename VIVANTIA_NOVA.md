# Vivantia Nova — Project Guide

> This file is the Vivantia Nova guide. `README.md` remains the upstream
> MakerKit starter readme and is intentionally left untouched.

Vivantia Nova is a bilingual (Arabic RTL default + English) company site
and Drivers Portal for a Saudi 3PL / delivery operation (Buraydah/Qassim;
platforms: Hungerstation, Jahez, Keeta, Ninja), built on the MakerKit
Next.js + Supabase + Tailwind/shadcn starter in this repo. Brand:
emerald/gold from the official logo.

**Current status: demo-labelled, local branches only, nothing deployed.**
`main` is untouched. No real company/contact/CR/VAT/domain/platform-rate
values exist in the code — every such field is a `REQUIRED` placeholder
until the founder supplies it. Nothing in this repo invents those values.

## Architecture

- Monorepo (pnpm + Turborepo). The app is `apps/web` (Next.js App Router).
- Public site: `apps/web/app/(marketing)/` — EN routes at `/`, Arabic at
  `/ar`, divisions (Logistics, Medical, Construction, Contracts), About,
  Contact. Content in `_components/vivantia/` (`pages.tsx`,
  `pages-content.ts`, `home.tsx`, `shell.tsx`, `language.tsx`).
- Drivers Portal: `apps/web/app/drivers/` — demo role-picker login gate,
  then a 15-module portal (Dashboard, Drivers, Vehicles, Attendance,
  Payroll, Violations, Expenses, Maintenance, Platforms, Documents,
  Reports, Settings, Notifications, Audit Log, Print Center) plus a
  driver self-service mobile view. Components in
  `app/drivers/_components/`; `portal.tsx` owns shared demo state.
- Pure logic: `apps/web/lib/drivers/*.ts` — payroll engine, RBAC
  (`permissions.ts`, master-prompt Part 10 matrix; payroll approval is
  GM + Admin per founder decision 2026-12-31), operations, payroll runs,
  finance, overview/settings, import/export, alerts/audit/print,
  driver-self, and go-live readiness. Each module has a sibling
  `*.test.mjs` run with `node --test`.
- Demo persistence: `localStorage` keys `vn-*-demo-v1` (drivers,
  operations, payroll, finance, settings, documents, alerts-read,
  driver-requests, go-live) + demo session in `sessionStorage`. This is
  demo-only; production must use Supabase Auth + RLS (see below).
- Supabase schema (written, grammar-validated, **not applied**):
  `apps/web/supabase/migrations/` — kit base, Phase 1 portal schema,
  Phase 7 full schema/RLS. Tenant-ready (`tenant_id`), single-tenant now.
- Go-live wizard (Phase 11): Drivers Portal → Settings. Weighted
  readiness (Company 20, Domain/env 25, Platforms 12, Legal 10, Arabic 5,
  Data 16, Deploy 12 = 100), severity-ordered blockers, masked CSV/print
  report. Supabase keys are presence checkboxes only — secret values are
  never typed, stored, or displayed. A saved contact email is shared with
  the public contact page via the `vn-contact-channel-demo-v1`
  localStorage key (email only); the form still does not send until a
  backend channel is connected.

## Branches / phases

Each phase is one local branch stacked on the previous; text-only
snapshots of some branches were pushed to GitHub (binaries omitted),
`main` untouched, nothing deployed.

| Branch | Phase |
| --- | --- |
| `stage-05-vivantia-landing-page` | Bilingual homepage |
| `stage-06-drivers-portal-phase1` | Portal shell, identity, payroll engine |
| `stage-07-drivers-portal-phase2` | Demo auth/RBAC, profile tabs, audit |
| `stage-08-operations-modules-phase3` | Vehicles, attendance, violations |
| `stage-09-payroll-phase4` | Payroll runs, payslips, reports |
| `stage-10-expenses-maintenance-platforms-phase5` | Expenses, maintenance, platforms (rates `REQUIRED`) |
| `stage-11-dashboard-documents-settings-phase6` | Dashboard, documents, settings |
| `stage-12-production-readiness-phase7` | Supabase schema/RLS, import/export, runbook, security headers |
| `stage-13-payroll-approval-gm-admin` | GM + Admin payroll approval (founder decision) |
| `stage-14-division-pages-phase8` | Division / About / Contact pages EN/AR |
| `stage-15-notifications-audit-print-phase9` | Notifications, audit viewer, print center |
| `stage-16-driver-self-service-phase10` | Driver self-service + PWA manifest |
| `stage-17-go-live-wizard-phase11` | Go-live wizard + readiness dashboard |

Payroll rules (founder spec, do not change silently): Sponsored T1
2000 SAR / 450 orders / +9 extra / −7 under; Sponsored T2 3200 SAR /
400 threshold / 1700 SAR car-rent deduction only; Freelancer
configurable per driver.

## How to run

```bash
pnpm install
pnpm --filter web dev          # local dev
node --test apps/web/lib/drivers/*.test.mjs \
  "apps/web/app/(marketing)/_components/vivantia/pages-content.test.mjs"
pnpm typecheck
pnpm lint
pnpm format                    # oxfmt --check
cd apps/web && pnpm build:test # test-env production build
```

## Demo vs production

Demo today: role-picker login (any password), localStorage data, seeded
demo drivers/vehicles, `REQUIRED` placeholders, contact form that
honestly does not send, PWA manifest without a service worker.

Production requires, in order (full sequence in the deployment runbook
kept with the phase reports): founder inputs below → Supabase project +
applied migrations + RLS smoke tests → real Supabase Auth replacing the
demo gate → env vars on the host (secrets server-side only, never in
git) → domain/DNS/HTTPS → merge/deploy decision. The Settings go-live
wizard tracks exactly this checklist and its readiness %.

## Founder inputs still needed

1. Company details: CR number, VAT number, address (AR/EN), phone,
   contact email.
2. Domain + hosting target; merge-to-`main` decision.
3. Supabase project (URL + keys via secure handover, never chat/git).
4. Contractual platform rates/commissions/billing cycles
   (Hungerstation, Jahez, Keeta, Ninja).
5. Final legal text (privacy policy, terms) and confirmed division
   services/licences.
6. Native Arabic review sign-off.
7. Real driver/vehicle/document data to replace the demo seed.

'use client';

/**
 * Branded DEMO login (Phase 2). Split-screen per spec: emerald brand panel
 * with the uploaded logo + gold hairline, form panel with email/password
 * fields and the 4 role sign-ins. This is NOT real authentication — no
 * credentials are checked or sent anywhere; selecting a role stores a demo
 * session in sessionStorage. Production replaces this with Supabase Auth.
 */
import { useState } from 'react';

import { useRouter } from 'next/navigation';

import {
  AlertTriangle,
  Lock,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

import {
  appendAudit,
  nowIso,
  setDemoSession,
} from '~/lib/drivers/demo-session';
import { DEMO_DRIVERS } from '~/lib/drivers/demo-data';
import { ROLES, type Role } from '~/lib/drivers/permissions';

import { L, P2, P10, type Lang } from './labels';

export function DriversLogin() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('ar');
  const [email, setEmail] = useState('demo@vivantia-nova.example');
  const [password, setPassword] = useState('demo');
  const [role, setRole] = useState<Role>('general_manager');
  const [driverMode, setDriverMode] = useState(false);
  const [driverId, setDriverId] = useState(
    DEMO_DRIVERS.find((d) => d.status === 'active')?.id ?? DEMO_DRIVERS[0]!.id,
  );
  const t = L[lang];
  const p = P2[lang];
  const p10 = P10[lang];

  const signIn = (chosen: Role) => {
    setDemoSession({
      demo: true,
      role: chosen,
      email: email.trim() || 'demo@vivantia-nova.example',
      signedInAt: nowIso(),
    });
    appendAudit({
      actorRole: chosen,
      actorEmail: email.trim() || 'demo@vivantia-nova.example',
      module: 'auth',
      entityId: 'drivers-portal',
      action: 'demo_login',
      detailAr: `تسجيل دخول تجريبي بدور ${P2.ar.roles[chosen]}`,
      detailEn: `Demo sign-in as ${P2.en.roles[chosen]}`,
    });
    router.push('/drivers');
  };

  // Phase 10: driver self-service demo sign-in (own data only).
  const signInAsDriver = () => {
    const driver = DEMO_DRIVERS.find((d) => d.id === driverId);
    if (!driver) return;
    setDemoSession({
      demo: true,
      role: 'driver',
      driverId: driver.id,
      email: email.trim() || 'demo@vivantia-nova.example',
      signedInAt: nowIso(),
    });
    appendAudit({
      actorRole: 'driver',
      actorEmail: email.trim() || 'demo@vivantia-nova.example',
      module: 'auth',
      entityId: driver.id,
      action: 'demo_driver_login',
      detailAr: `تسجيل دخول سائق تجريبي ${driver.code} (خدمة ذاتية)`,
      detailEn: `Demo driver sign-in ${driver.code} (self-service)`,
    });
    router.push('/drivers');
  };

  return (
    <div
      dir={t.dir}
      lang={lang}
      className="vn-portal flex min-h-screen bg-[#F1F5F2] text-[#0C1F18]"
    >
      {/* Brand panel */}
      <section className="vn-sidebar relative hidden w-1/2 flex-col items-center justify-center px-10 lg:flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/vivantia-nova-logo.png"
          alt="VIVANTIA NOVA"
          className="w-72 rounded-3xl ring-1 ring-[#E8B04B]/40"
        />
        <span className="mt-8 block h-px w-56 bg-[#E8B04B]" aria-hidden />
        <h1 className="mt-6 text-center text-3xl font-extrabold text-[#F8F6EE]">
          {t.portal}
        </h1>
        <p className="mt-2 text-sm font-bold tracking-[0.25em] text-[#E8B04B]">
          VIVANTIA NOVA
        </p>
        <span className="mt-5 rounded-full bg-[#E8B04B] px-3 py-1 text-xs font-bold text-[#00261A]">
          {t.demo}
        </span>
      </section>

      {/* Form panel */}
      <section className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[460px]">
          <div className="mb-5 flex items-center justify-between gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vivantia-nova-mark.png"
              alt="VIVANTIA NOVA"
              className="h-12 w-14 rounded-lg object-cover lg:hidden"
            />
            <span className="rounded-full bg-[#E8B04B] px-3 py-1 text-xs font-bold text-[#00261A] lg:hidden">
              {t.demo}
            </span>
            <div
              className="ms-auto flex overflow-hidden rounded-xl border border-[#0B4A36] text-sm font-bold"
              role="group"
              aria-label="Language / اللغة"
            >
              {(['ar', 'en'] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  aria-pressed={lang === l}
                  className={
                    lang === l
                      ? 'bg-[#0B4A36] px-3 py-2 text-[#F8F6EE]'
                      : 'bg-white px-3 py-2 text-[#0B4A36]'
                  }
                >
                  {l === 'ar' ? 'عربي' : 'EN'}
                </button>
              ))}
            </div>
          </div>

          <h2 className="text-2xl font-extrabold text-[#0B4A36]">
            {p.loginTitle}
          </h2>
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-2xl border border-[#E8B04B] bg-[#FEF8E6] px-4 py-3 text-sm text-[#5c430f]"
          >
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
            <p>{p.loginDemo}</p>
          </div>

          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (driverMode) signInAsDriver();
              else signIn(role);
            }}
          >
            <label className="block text-sm font-semibold text-[#0B4A36]">
              {p.email}
              <span className="relative mt-1 block">
                <Mail
                  className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
                  aria-hidden
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="off"
                  className="w-full rounded-xl border border-[#E1E8E4] bg-white py-3 pe-3 ps-10 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
                />
              </span>
            </label>
            <label className="block text-sm font-semibold text-[#0B4A36]">
              {p.password}
              <span className="relative mt-1 block">
                <Lock
                  className="pointer-events-none absolute inset-inline-start-3 top-1/2 size-4 -translate-y-1/2 text-[#6B7C74]"
                  aria-hidden
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="off"
                  className="w-full rounded-xl border border-[#E1E8E4] bg-white py-3 pe-3 ps-10 text-sm outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
                />
              </span>
            </label>

            <fieldset>
              <legend className="text-sm font-semibold text-[#0B4A36]">
                {p.signInAs}
              </legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    data-role={r}
                    aria-pressed={!driverMode && role === r}
                    onClick={() => {
                      setRole(r);
                      setDriverMode(false);
                    }}
                    onDoubleClick={() => signIn(r)}
                    className={`rounded-2xl border p-3 text-start ${
                      !driverMode && role === r
                        ? 'border-[#E8B04B] bg-[#00261A] text-[#F8F6EE] ring-2 ring-[#E8B04B]/60'
                        : 'border-[#E1E8E4] bg-white text-[#0C1F18] hover:bg-[#EEF5F1]'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-bold">
                      <ShieldCheck
                        className={`size-4 ${!driverMode && role === r ? 'text-[#E8B04B]' : 'text-[#0B4A36]'}`}
                        aria-hidden
                      />
                      {p.roles[r]}
                    </span>
                    <span
                      className={`mt-1 block text-xs ${!driverMode && role === r ? 'text-[#A4B3AB]' : 'text-[#6B7C74]'}`}
                    >
                      {p.roleDesc[r]}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-role="driver"
                aria-pressed={driverMode}
                onClick={() => setDriverMode(true)}
                onDoubleClick={signInAsDriver}
                className={`mt-2 w-full rounded-2xl border p-3 text-start ${
                  driverMode
                    ? 'border-[#E8B04B] bg-[#00261A] text-[#F8F6EE] ring-2 ring-[#E8B04B]/60'
                    : 'border-[#E1E8E4] bg-white text-[#0C1F18] hover:bg-[#EEF5F1]'
                }`}
              >
                <span className="flex items-center gap-2 font-bold">
                  <UserRound
                    className={`size-4 ${driverMode ? 'text-[#E8B04B]' : 'text-[#0B4A36]'}`}
                    aria-hidden
                  />
                  {p.roles.driver}
                </span>
                <span
                  className={`mt-1 block text-xs ${driverMode ? 'text-[#A4B3AB]' : 'text-[#6B7C74]'}`}
                >
                  {p.roleDesc.driver}
                </span>
              </button>
              {driverMode && (
                <label className="mt-3 block text-sm font-semibold text-[#0B4A36]">
                  {p10.pickDriver}
                  <select
                    data-testid="driver-picker"
                    value={driverId}
                    onChange={(e) => setDriverId(e.target.value)}
                    className="mt-1 min-h-12 w-full rounded-xl border border-[#E1E8E4] bg-white px-3 py-3 text-sm font-bold text-[#0C1F18] outline-none focus:border-[#E8B04B] focus:ring-2 focus:ring-[#E8B04B]/50"
                  >
                    {DEMO_DRIVERS.filter((d) => d.status !== 'archived').map(
                      (d) => (
                        <option key={d.id} value={d.id}>
                          {lang === 'ar' ? d.nameAr : d.nameEn} · {d.code}
                        </option>
                      ),
                    )}
                  </select>
                  <span className="mt-1 block text-xs font-normal text-[#6B7C74]">
                    {p10.driverDemoNote}
                  </span>
                </label>
              )}
            </fieldset>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0B4A36] py-3.5 text-base font-bold text-[#F8F6EE] hover:bg-[#0E5B43]"
            >
              {driverMode
                ? p10.signInAsDriver
                : `${p.signInAs}: ${p.roles[role]}`}
            </button>
            <p className="text-center text-xs text-[#6B7C74]">
              VIVANTIA NOVA · {t.portal} · {t.demo}
            </p>
          </form>
        </div>
      </section>
    </div>
  );
}

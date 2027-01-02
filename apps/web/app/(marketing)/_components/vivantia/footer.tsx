'use client';

import Link from 'next/link';

import { VivantiaLogo } from './header';
import { useVivantiaLanguage } from './language';

const CURRENT_YEAR = new Date().getFullYear();

export function VivantiaFooter() {
  const { t, locale } = useVivantiaLanguage();
  const homeBase = locale === 'ar' ? '/ar' : '';
  const year = CURRENT_YEAR;

  const navLinks = [
    { href: homeBase || '/', label: t.nav.home },
    { href: `${homeBase}/about`, label: t.nav.about },
    { href: `${homeBase}/#divisions`, label: t.nav.divisions },
    { href: `${homeBase}/contact`, label: t.nav.contact },
    { href: `${homeBase}/careers`, label: t.nav.careers },
  ];

  return (
    <footer className="bg-(--vn-green-950) text-white">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <VivantiaLogo />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/70">
            {t.footer.description}
          </p>
          <p className="mt-4 text-xs tracking-wide text-(--vn-gold-light)">
            {t.footer.registration}
          </p>
        </div>

        <nav aria-label={t.footer.navHeading}>
          <h2 className="text-sm font-semibold tracking-[0.18em] text-(--vn-gold-light) uppercase">
            {t.footer.navHeading}
          </h2>
          <ul className="mt-2 space-y-1">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="vn-focus inline-flex min-h-10 items-center rounded-md text-sm text-white/80 transition-colors hover:text-white"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t.footer.divisionsHeading}>
          <h2 className="text-sm font-semibold tracking-[0.18em] text-(--vn-gold-light) uppercase">
            {t.footer.divisionsHeading}
          </h2>
          <ul className="mt-2 space-y-1">
            {t.divisions.items.map((division) => (
              <li key={division.id}>
                <Link
                  href={`${homeBase}/divisions/${division.id}`}
                  className="vn-focus inline-flex min-h-10 items-center rounded-md text-sm text-white/80 transition-colors hover:text-white"
                >
                  {division.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-semibold tracking-[0.18em] text-(--vn-gold-light) uppercase">
            {t.footer.contactHeading}
          </h2>
          <ul className="mt-4 space-y-3 text-sm text-white/80">
            <li>
              {t.contact.emailLabel}:{' '}
              <span className="text-(--vn-gold-light)">
                {t.contact.required}
              </span>
            </li>
            <li>
              {t.contact.phoneLabel}:{' '}
              <span className="text-(--vn-gold-light)">
                {t.contact.required}
              </span>
            </li>
            <li>
              {t.contact.addressLabel}:{' '}
              <span className="text-(--vn-gold-light)">
                {t.contact.required}
              </span>
            </li>
          </ul>

          <h2 className="mt-8 text-sm font-semibold tracking-[0.18em] text-(--vn-gold-light) uppercase">
            {t.footer.legalHeading}
          </h2>
          <ul className="mt-2 space-y-1">
            <li>
              <Link
                href="/privacy-policy"
                className="vn-focus inline-flex min-h-10 items-center rounded-md text-sm text-white/80 transition-colors hover:text-white"
              >
                {t.footer.privacy}
              </Link>
            </li>
            <li>
              <Link
                href="/terms-of-service"
                className="vn-focus inline-flex min-h-10 items-center rounded-md text-sm text-white/80 transition-colors hover:text-white"
              >
                {t.footer.terms}
              </Link>
            </li>
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-white/55">
            {t.footer.legalNote}
          </p>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-white/60 sm:px-6 lg:px-8">
          <p>{t.footer.copyright(year)}</p>
          <p dir="ltr" className="tracking-[0.22em]">
            VIVANTIA NOVA
          </p>
        </div>
      </div>
    </footer>
  );
}

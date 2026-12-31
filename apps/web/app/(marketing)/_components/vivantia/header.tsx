'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

import Image from 'next/image';
import Link from 'next/link';

import { Globe, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from 'next-themes';

import { useVivantiaLanguage } from './language';

export function VivantiaLogo({ compact = false }: { compact?: boolean }) {
  const { t, locale } = useVivantiaLanguage();
  const homeBase = locale === 'ar' ? '/ar' : '';

  return (
    <Link
      href={`${homeBase}/#home`}
      className="vn-focus flex shrink-0 items-center gap-3 rounded-md"
    >
      <Image
        src="/brand/vivantia_nova_logo_transparent.svg"
        alt=""
        width={44}
        height={44}
        className="h-11 w-11 object-contain"
        priority
      />
      <span className="flex flex-col leading-none">
        <span
          className={`font-semibold tracking-[0.18em] text-white ${
            compact
              ? 'text-sm'
              : 'text-[0.8rem] tracking-[0.12em] sm:text-lg sm:tracking-[0.18em]'
          }`}
          dir="ltr"
        >
          VIVANTIA <span className="text-(--vn-gold-light)">NOVA</span>
        </span>
        <span className="mt-1 hidden text-[0.65rem] tracking-[0.28em] text-white/60 uppercase min-[420px]:block">
          {t.brandTagline}
        </span>
      </span>
    </Link>
  );
}

export function VivantiaHeader() {
  const { t, locale, toggleLocale } = useVivantiaLanguage();
  const homeBase = locale === 'ar' ? '/ar' : '';
  const { resolvedTheme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const links = [
    { href: `${homeBase}/#home`, label: t.nav.home },
    { href: `${homeBase}/#about`, label: t.nav.about },
    { href: `${homeBase}/#divisions`, label: t.nav.divisions },
    { href: `${homeBase}/#contact`, label: t.nav.contact },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-(--vn-green-950) backdrop-blur">
      <a
        href="#main-content"
        className="vn-focus sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-(--vn-gold) focus:px-4 focus:py-2 focus:text-(--vn-green-950)"
      >
        {t.skipToContent}
      </a>
      <div className="mx-auto flex h-18 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <VivantiaLogo />

        <nav aria-label={t.nav.primaryLabel} className="hidden lg:block">
          <ul className="flex items-center gap-8">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="vn-focus vn-nav-link rounded-md px-1 py-2 text-sm font-medium text-white/85 transition-colors hover:text-(--vn-gold-light)"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={`${t.nav.switchTo} — ${t.nav.switchLabel}`}
            className="vn-focus inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 px-3 py-2 text-sm font-medium text-white transition-colors hover:border-(--vn-gold) hover:text-(--vn-gold-light)"
          >
            <Globe className="h-4 w-4" aria-hidden />
            <span>{t.nav.switchTo}</span>
          </button>

          <button
            type="button"
            aria-label={t.nav.themeLabel}
            onClick={() =>
              setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
            }
            className="vn-focus hidden min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:border-(--vn-gold) hover:text-(--vn-gold-light) sm:inline-flex"
          >
            {mounted && resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden />
            ) : (
              <Moon className="h-4 w-4" aria-hidden />
            )}
          </button>

          <Link
            href={`${homeBase}/#contact`}
            className="vn-focus hidden min-h-11 items-center rounded-full bg-(--vn-gold) px-5 py-2 text-sm font-semibold text-(--vn-green-950) transition-colors hover:bg-(--vn-gold-light) md:inline-flex"
          >
            {t.nav.contactUs}
          </Link>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="vn-mobile-menu"
            aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
            onClick={() => setMenuOpen((open) => !open)}
            className="vn-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 text-white lg:hidden"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden />
            ) : (
              <Menu className="h-5 w-5" aria-hidden />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="vn-mobile-menu"
          aria-label={t.nav.primaryLabel}
          className="border-t border-white/10 bg-(--vn-green-950) lg:hidden"
        >
          <ul className="mx-auto flex w-full max-w-7xl flex-col px-4 py-4 sm:px-6">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="vn-focus block rounded-md px-2 py-3 text-base font-medium text-white/90 hover:text-(--vn-gold-light)"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="pt-3">
              <Link
                href={`${homeBase}/#contact`}
                onClick={() => setMenuOpen(false)}
                className="vn-focus flex min-h-11 items-center justify-center rounded-full bg-(--vn-gold) px-5 py-2 text-sm font-semibold text-(--vn-green-950)"
              >
                {t.nav.contactUs}
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

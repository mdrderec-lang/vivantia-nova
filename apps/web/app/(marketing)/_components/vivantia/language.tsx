'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { content, type Locale, type VivantiaContent } from './content';
import { alternateLocalePath } from './pages-content';

const STORAGE_KEY = 'vivantia-locale';

interface LanguageContextValue {
  locale: Locale;
  t: VivantiaContent;
  toggleLocale: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

/**
 * Homepage-scoped EN/AR switcher. The starter kit resolves next-intl
 * statically to a single default locale (see apps/web/i18n/request.ts), so
 * the marketing homepage carries its own lightweight localization instead of
 * forcing every route (auth, dashboard) dynamic. Choice persists in
 * localStorage and can be preselected with ?lang=ar / ?lang=en.
 */
function getInitialLocale(): Locale {
  const param = new URLSearchParams(window.location.search).get('lang');

  if (param === 'ar' || param === 'en') return param;

  const stored = window.localStorage.getItem(STORAGE_KEY);

  return stored === 'ar' ? 'ar' : 'en';
}

export function VivantiaLanguageProvider({
  routeLocale,
  children,
}: React.PropsWithChildren<{ routeLocale?: Locale }>) {
  const clientLocale = useSyncExternalStore(
    () => () => {},
    getInitialLocale,
    () => 'en' as Locale,
  );
  const [override, setOverride] = useState<Locale | null>(null);
  // Static locale routes (`/` = en, `/ar` = ar) win over stored preference,
  // so server HTML, first paint, and metadata match the URL.
  const locale = routeLocale ?? override ?? clientLocale;

  // Backward compatibility: old `/?lang=ar` / `/ar?lang=en` links land on
  // the matching static route, preserving any section hash.
  useEffect(() => {
    if (!routeLocale) return;
    const param = new URLSearchParams(window.location.search).get('lang');
    if ((param === 'ar' || param === 'en') && param !== routeLocale) {
      const target = alternateLocalePath(window.location.pathname, param);
      window.location.replace(`${target}${window.location.hash}`);
    }
  }, [routeLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = content[locale].dir;
    window.localStorage.setItem(STORAGE_KEY, locale);
  }, [locale]);

  const toggleLocale = useCallback(() => {
    if (routeLocale) {
      // Same page in the other locale: /divisions/x <-> /ar/divisions/x,
      // /about <-> /ar/about, / <-> /ar (Phase 8 public pages).
      const target = alternateLocalePath(
        window.location.pathname,
        routeLocale === 'en' ? 'ar' : 'en',
      );
      window.location.assign(`${target}${window.location.hash}`);
      return;
    }
    setOverride((current) => {
      const active = current ?? clientLocale;

      return active === 'en' ? 'ar' : 'en';
    });
  }, [routeLocale, clientLocale]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      // Arabic copy mirrors the English shape; widen to the shared type.
      t: content[locale] as VivantiaContent,
      toggleLocale,
    }),
    [locale, toggleLocale],
  );

  return (
    <LanguageContext.Provider value={value}>
      <div className="vn-root" lang={locale} dir={content[locale].dir}>
        {children}
      </div>
    </LanguageContext.Provider>
  );
}

export function useVivantiaLanguage() {
  const ctx = useContext(LanguageContext);

  if (!ctx) {
    throw new Error(
      'useVivantiaLanguage must be used within VivantiaLanguageProvider',
    );
  }

  return ctx;
}

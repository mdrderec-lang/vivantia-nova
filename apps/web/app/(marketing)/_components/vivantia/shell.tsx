import type { Locale } from './content';
import { VivantiaFooter } from './footer';
import { VivantiaHeader } from './header';
import { VivantiaLanguageProvider } from './language';

/**
 * Marketing shell (header + footer + language). Rendered per page rather
 * than in the route layout so the homepage can ship two fully static
 * locales: `/` (English) and `/ar` (Arabic, correct first paint and
 * metadata). FAQ/legal pages use the client-side switcher instead.
 */
export function VivantiaShell({
  routeLocale,
  children,
}: React.PropsWithChildren<{ routeLocale?: Locale }>) {
  return (
    <VivantiaLanguageProvider routeLocale={routeLocale}>
      <div className="flex min-h-[100vh] flex-col">
        <VivantiaHeader />
        <div id="main-content" className="flex flex-1 flex-col">
          {children}
        </div>
        <VivantiaFooter />
      </div>
    </VivantiaLanguageProvider>
  );
}

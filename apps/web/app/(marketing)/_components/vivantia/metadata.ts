import type { Metadata } from 'next';

import type { Locale } from './content';
import { localizedPath } from './pages-content';

/**
 * Per-page metadata for Phase 8 public pages. Canonicals are relative on
 * purpose: the production domain is still REQUIRED from the founder, so
 * they resolve against NEXT_PUBLIC_SITE_URL (metadataBase) rather than an
 * invented domain. hreflang pairs EN path <-> `/ar` path.
 */
export function vivantiaPageMetadata({
  locale,
  enPath,
  title,
  description,
}: {
  locale: Locale;
  enPath: string;
  title: string;
  description: string;
}): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: localizedPath(locale, enPath),
      languages: { en: enPath, ar: localizedPath('ar', enPath) },
    },
    openGraph: {
      type: 'website',
      siteName: 'VIVANTIA NOVA',
      locale: locale === 'ar' ? 'ar' : 'en',
      title,
      description,
      images: [
        {
          url: '/brand/vivantia_nova_logo_transparent_1024.png',
          width: 1024,
          height: 1024,
          alt:
            locale === 'ar'
              ? 'الشعار الذهبي الرسمي لفيفانتيا نوفا'
              : 'VIVANTIA NOVA official gold emblem',
        },
      ],
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: ['/brand/vivantia_nova_logo_transparent_1024.png'],
    },
  };
}

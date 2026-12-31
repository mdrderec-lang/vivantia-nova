import type { Metadata } from 'next';

import { VivantiaHome } from '~/(marketing)/_components/vivantia/home';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

/**
 * Canonical is relative on purpose: the production domain is still REQUIRED
 * from the founder, so it resolves against NEXT_PUBLIC_SITE_URL
 * (metadataBase) rather than an invented domain.
 */
export const metadata: Metadata = {
  title: 'VIVANTIA NOVA — Building Connections. Delivering Progress.',
  description:
    'VIVANTIA NOVA brings together diverse business capabilities across logistics, medical, construction, and contracts, with a vision focused on creating meaningful value and lasting partnerships.',
  alternates: {
    canonical: '/',
    languages: { en: '/', ar: '/ar' },
  },
  openGraph: {
    type: 'website',
    siteName: 'VIVANTIA NOVA',
    title: 'VIVANTIA NOVA — Building Connections. Delivering Progress.',
    description:
      'A multi-division corporate platform across logistics, medical, construction, and contracts.',
    images: [
      {
        url: '/brand/vivantia_nova_logo_transparent_1024.png',
        width: 1024,
        height: 1024,
        alt: 'VIVANTIA NOVA official gold emblem',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'VIVANTIA NOVA — Building Connections. Delivering Progress.',
    description:
      'A multi-division corporate platform across logistics, medical, construction, and contracts.',
    images: ['/brand/vivantia_nova_logo_transparent_1024.png'],
  },
};

function Home() {
  return (
    <VivantiaShell routeLocale="en">
      <VivantiaHome />
    </VivantiaShell>
  );
}

export default Home;

import type { Metadata } from 'next';

import { VivantiaHome } from '~/(marketing)/_components/vivantia/home';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

/**
 * Static Arabic homepage: server HTML, first paint, and metadata are Arabic
 * RTL. Canonical is relative — production domain still REQUIRED.
 */
export const metadata: Metadata = {
  title: 'فيفانتيا نوفا — نبني الروابط. ونصنع التقدم.',
  description:
    'تجمع فيفانتيا نوفا قدرات أعمال متنوعة في مجالات الخدمات اللوجستية والطبية والإنشاءات والعقود، برؤية تركز على خلق قيمة حقيقية وبناء شراكات مستدامة.',
  alternates: {
    canonical: '/ar',
    languages: { en: '/', ar: '/ar' },
  },
  openGraph: {
    type: 'website',
    siteName: 'VIVANTIA NOVA',
    locale: 'ar',
    title: 'فيفانتيا نوفا — نبني الروابط. ونصنع التقدم.',
    description:
      'منصة أعمال متعددة القطاعات في الخدمات اللوجستية والطبية والإنشاءات والعقود.',
    images: [
      {
        url: '/brand/vivantia_nova_logo_transparent_1024.png',
        width: 1024,
        height: 1024,
        alt: 'الشعار الذهبي الرسمي لفيفانتيا نوفا',
      },
    ],
  },
};

function ArabicHome() {
  return (
    <VivantiaShell routeLocale="ar">
      <VivantiaHome />
    </VivantiaShell>
  );
}

export default ArabicHome;

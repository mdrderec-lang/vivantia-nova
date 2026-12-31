import type { Metadata } from 'next';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaAboutPage } from '~/(marketing)/_components/vivantia/pages';
import { pagesContent } from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = vivantiaPageMetadata({
  locale: 'ar',
  enPath: '/about',
  title: pagesContent.ar.aboutPage.metaTitle,
  description: pagesContent.ar.aboutPage.metaDescription,
});

function Page() {
  return (
    <VivantiaShell routeLocale="ar">
      <VivantiaAboutPage />
    </VivantiaShell>
  );
}

export default Page;

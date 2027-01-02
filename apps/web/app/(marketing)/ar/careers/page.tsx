import type { Metadata } from 'next';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaCareersPage } from '~/(marketing)/_components/vivantia/pages';
import { pagesContent } from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = vivantiaPageMetadata({
  locale: 'ar',
  enPath: '/careers',
  title: pagesContent.ar.careersPage.metaTitle,
  description: pagesContent.ar.careersPage.metaDescription,
});

function Page() {
  return (
    <VivantiaShell routeLocale="ar">
      <VivantiaCareersPage />
    </VivantiaShell>
  );
}

export default Page;

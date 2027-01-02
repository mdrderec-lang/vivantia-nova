import type { Metadata } from 'next';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaCareersPage } from '~/(marketing)/_components/vivantia/pages';
import { pagesContent } from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = vivantiaPageMetadata({
  locale: 'en',
  enPath: '/careers',
  title: pagesContent.en.careersPage.metaTitle,
  description: pagesContent.en.careersPage.metaDescription,
});

function Page() {
  return (
    <VivantiaShell routeLocale="en">
      <VivantiaCareersPage />
    </VivantiaShell>
  );
}

export default Page;

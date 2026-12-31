import type { Metadata } from 'next';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaContactPage } from '~/(marketing)/_components/vivantia/pages';
import { pagesContent } from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = vivantiaPageMetadata({
  locale: 'ar',
  enPath: '/contact',
  title: pagesContent.ar.contactPage.metaTitle,
  description: pagesContent.ar.contactPage.metaDescription,
});

function Page() {
  return (
    <VivantiaShell routeLocale="ar">
      <VivantiaContactPage />
    </VivantiaShell>
  );
}

export default Page;

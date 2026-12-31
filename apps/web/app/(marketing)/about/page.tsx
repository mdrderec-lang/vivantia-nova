import type { Metadata } from 'next';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaAboutPage } from '~/(marketing)/_components/vivantia/pages';
import { pagesContent } from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = vivantiaPageMetadata({
  locale: 'en',
  enPath: '/about',
  title: pagesContent.en.aboutPage.metaTitle,
  description: pagesContent.en.aboutPage.metaDescription,
});

function Page() {
  return (
    <VivantiaShell routeLocale="en">
      <VivantiaAboutPage />
    </VivantiaShell>
  );
}

export default Page;

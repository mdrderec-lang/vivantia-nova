import type { Metadata } from 'next';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaContactPage } from '~/(marketing)/_components/vivantia/pages';
import { pagesContent } from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = vivantiaPageMetadata({
  locale: 'en',
  enPath: '/contact',
  title: pagesContent.en.contactPage.metaTitle,
  description: pagesContent.en.contactPage.metaDescription,
});

function Page() {
  return (
    <VivantiaShell routeLocale="en">
      <VivantiaContactPage />
    </VivantiaShell>
  );
}

export default Page;

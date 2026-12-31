import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { vivantiaPageMetadata } from '~/(marketing)/_components/vivantia/metadata';
import { VivantiaDivisionPage } from '~/(marketing)/_components/vivantia/pages';
import {
  divisionIds,
  isDivisionId,
  pagesContent,
} from '~/(marketing)/_components/vivantia/pages-content';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export function generateStaticParams() {
  return divisionIds.map((division) => ({ division }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ division: string }>;
}): Promise<Metadata> {
  const { division } = await params;

  if (!isDivisionId(division)) return {};

  const detail = pagesContent.ar.divisions[division];

  return vivantiaPageMetadata({
    locale: 'ar',
    enPath: `/divisions/${division}`,
    title: detail.metaTitle,
    description: detail.metaDescription,
  });
}

async function ArabicDivisionPage({
  params,
}: {
  params: Promise<{ division: string }>;
}) {
  const { division } = await params;

  if (!isDivisionId(division)) notFound();

  return (
    <VivantiaShell routeLocale="ar">
      <VivantiaDivisionPage division={division} />
    </VivantiaShell>
  );
}

export default ArabicDivisionPage;

'use client';

import Link from 'next/link';

import { ChevronDown } from 'lucide-react';

import { useVivantiaLanguage } from './language';

function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="vn-hero bg-(--vn-green-950) text-white">
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

export function VivantiaFaq() {
  const { t, locale } = useVivantiaLanguage();
  const homeBase = locale === 'ar' ? '/ar' : '';

  return (
    <main className="flex-1 bg-(--vn-surface) text-(--vn-ink)">
      <PageHeading title={t.faq.title} subtitle={t.faq.subtitle} />
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        {t.faq.items.map((item) => (
          <details
            key={item.question}
            className="group border-b border-(--vn-border)"
          >
            <summary className="vn-focus flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-md py-4 font-medium marker:content-none">
              <h2 className="text-base font-semibold">{item.question}</h2>
              <ChevronDown
                className="h-5 w-5 shrink-0 transition-transform group-open:-rotate-180"
                aria-hidden
              />
            </summary>
            <p className="pb-5 text-sm leading-relaxed text-(--vn-ink-soft)">
              {item.answer}
            </p>
          </details>
        ))}
        <Link
          href={`${homeBase}/#contact`}
          className="vn-focus mt-10 inline-flex min-h-12 items-center rounded-full bg-(--vn-green-950) px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-(--vn-green-800)"
        >
          {t.faq.contactCta}
        </Link>
      </div>
    </main>
  );
}

export function VivantiaLegalPlaceholder({
  kind,
}: {
  kind: 'privacy' | 'terms' | 'cookie';
}) {
  const { t, locale } = useVivantiaLanguage();
  const homeBase = locale === 'ar' ? '/ar' : '';
  const title =
    kind === 'privacy'
      ? t.legalPlaceholder.privacyTitle
      : kind === 'terms'
        ? t.legalPlaceholder.termsTitle
        : t.legalPlaceholder.cookieTitle;

  return (
    <main className="flex-1 bg-(--vn-surface) text-(--vn-ink)">
      <PageHeading title={title} subtitle={t.footer.legalNote} />
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        <p className="rounded-2xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) px-6 py-5 leading-relaxed text-(--vn-ink-soft)">
          {t.legalPlaceholder.body}
        </p>
        <Link
          href={`${homeBase}/#home`}
          className="vn-focus mt-8 inline-flex min-h-11 items-center rounded-full text-sm font-semibold text-(--vn-gold-deep)"
        >
          {t.legalPlaceholder.backHome}
        </Link>
      </div>
    </main>
  );
}

'use client';

import Image from 'next/image';
import Link from 'next/link';

import {
  ArrowRight,
  Building2,
  FileSignature,
  HeartPulse,
  Leaf,
  Network,
  Settings2,
  Truck,
  Users,
} from 'lucide-react';

import { useVivantiaLanguage } from './language';

const divisionIcons = {
  logistics: Truck,
  medical: HeartPulse,
  construction: Building2,
  contracts: FileSignature,
} as const;

const whyIcons = [Network, Users, Settings2, Leaf] as const;

function Eyebrow({
  children,
  light = false,
}: {
  children: string;
  light?: boolean;
}) {
  return (
    <p
      className={`flex items-center gap-3 text-xs font-semibold tracking-[0.28em] uppercase ${
        light ? 'text-(--vn-gold-light)' : 'text-(--vn-gold-deep)'
      }`}
    >
      <span aria-hidden className="h-px w-10 bg-(--vn-gold)" />
      {children}
    </p>
  );
}

export function VivantiaHome() {
  const { t, locale } = useVivantiaLanguage();
  const homeBase = locale === 'ar' ? '/ar' : '';

  return (
    <main className="flex-1">
      {/* ---------- Hero ---------- */}
      <section
        id="home"
        className="vn-hero relative overflow-hidden bg-(--vn-green-950) text-white"
      >
        <div aria-hidden className="vn-hero-glow" />
        <Image
          src="/brand/vivantia_nova_logo_transparent.svg"
          alt=""
          aria-hidden
          width={720}
          height={720}
          className="pointer-events-none absolute -end-40 top-1/2 hidden w-[38rem] max-w-none -translate-y-1/2 opacity-[0.13] lg:block rtl:-scale-x-100"
        />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-32">
          <div className="vn-reveal">
            <Eyebrow light>{t.hero.eyebrow}</Eyebrow>
            <h1 className="mt-6 max-w-3xl text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl xl:text-7xl">
              {t.hero.title}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">
              {t.hero.body}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href={`${homeBase}/#divisions`}
                className="vn-focus inline-flex min-h-12 items-center gap-2 rounded-full bg-(--vn-gold) px-6 py-3 text-sm font-semibold text-(--vn-green-950) transition-colors hover:bg-(--vn-gold-light)"
              >
                {t.hero.primaryCta}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </Link>
              <Link
                href={`${homeBase}/#contact`}
                className="vn-focus inline-flex min-h-12 items-center rounded-full border border-white/35 px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-(--vn-gold-light) hover:text-(--vn-gold-light)"
              >
                {t.hero.secondaryCta}
              </Link>
            </div>
            <ul
              aria-label={t.hero.divisionListLabel}
              className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/15 pt-6 text-xs font-medium tracking-[0.18em] text-white/65 uppercase"
            >
              {t.divisions.items.map((division) => (
                <li key={division.id}>
                  <Link
                    href={`${homeBase}/#division-${division.id}`}
                    className="vn-focus inline-flex min-h-10 items-center rounded-md transition-colors hover:text-(--vn-gold-light)"
                  >
                    {division.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-sm lg:max-w-md">
            <div className="vn-hero-card rounded-3xl border border-(--vn-gold) bg-white/[0.04] p-8 shadow-2xl backdrop-blur sm:p-10">
              <Image
                src="/brand/vivantia_nova_logo_dark_bg.svg"
                alt={t.hero.logoAlt}
                width={512}
                height={512}
                priority
                className="mx-auto aspect-square w-full max-w-72 rounded-2xl object-contain"
              />
              <p
                dir="ltr"
                className="mt-7 text-center text-sm font-semibold tracking-[0.34em] text-white"
              >
                VIVANTIA <span className="text-(--vn-gold-light)">NOVA</span>
              </p>
              <p className="mt-2 text-center text-xs tracking-[0.24em] text-white/55 uppercase">
                {t.brandTagline}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Corporate introduction ---------- */}
      <section id="about" className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:px-8 lg:py-28">
          <div>
            <Eyebrow>{t.intro.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {t.intro.title}
            </h2>
            <div aria-hidden className="mt-8 hidden items-end gap-2 lg:flex">
              {[44, 72, 100, 128].map((height) => (
                <span
                  key={height}
                  className="w-10 rounded-t-md bg-gradient-to-t from-(--vn-green-900) to-(--vn-gold)"
                  style={{ height }}
                />
              ))}
            </div>
          </div>
          <div className="space-y-5 text-base leading-relaxed text-(--vn-ink-soft) sm:text-lg">
            {t.intro.body.map((paragraph) => (
              <p key={paragraph.slice(0, 24)}>{paragraph}</p>
            ))}
            <p className="rounded-2xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) px-5 py-4 text-sm leading-relaxed">
              {t.intro.note}
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Divisions ---------- */}
      <section
        id="divisions"
        className="bg-(--vn-surface-raised) text-(--vn-ink)"
      >
        <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="max-w-3xl">
            <Eyebrow>{t.divisions.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {t.divisions.title}
            </h2>
            <p className="mt-5 text-base leading-relaxed text-(--vn-ink-soft) sm:text-lg">
              {t.divisions.body}
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {t.divisions.items.map((division, index) => {
              const Icon =
                divisionIcons[division.id as keyof typeof divisionIcons];

              return (
                <article
                  key={division.id}
                  id={`division-${division.id}`}
                  className="vn-card group flex scroll-mt-28 flex-col overflow-hidden rounded-3xl border border-(--vn-border) bg-(--vn-surface) shadow-sm"
                >
                  <div
                    aria-hidden
                    className="vn-division-visual relative flex h-40 items-center justify-center overflow-hidden bg-(--vn-green-950)"
                  >
                    <span className="absolute start-5 top-4 text-xs font-semibold tracking-[0.24em] text-(--vn-gold-light)">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <Image
                      src="/brand/vivantia_nova_logo_transparent.svg"
                      alt=""
                      width={220}
                      height={220}
                      className="absolute -end-10 -bottom-14 w-44 opacity-15 transition-transform duration-500 group-hover:scale-110 rtl:-scale-x-100"
                    />
                    <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-(--vn-gold) bg-white/[0.06] text-(--vn-gold-light)">
                      <Icon className="h-8 w-8" aria-hidden />
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="text-xl font-semibold tracking-tight">
                      {division.name}
                    </h3>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-(--vn-ink-soft)">
                      {division.description}
                    </p>
                    <Link
                      href={`${homeBase}/#contact`}
                      aria-label={t.divisions.exploreLabel(division.name)}
                      className="vn-focus mt-6 inline-flex min-h-11 items-center gap-2 self-start rounded-full text-sm font-semibold text-(--vn-gold-deep) transition-colors hover:text-(--vn-green-800)"
                    >
                      {t.divisions.explore}
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Why VIVANTIA NOVA ---------- */}
      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="max-w-3xl">
            <Eyebrow>{t.why.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {t.why.title}
            </h2>
            <p className="mt-5 text-base leading-relaxed text-(--vn-ink-soft) sm:text-lg">
              {t.why.body}
            </p>
          </div>

          <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-(--vn-border) bg-(--vn-border) sm:grid-cols-2 xl:grid-cols-4">
            {t.why.items.map((item, index) => {
              const Icon = whyIcons[index] ?? Network;

              return (
                <article key={item.title} className="bg-(--vn-surface) p-7">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-(--vn-green-950) text-(--vn-gold-light)">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-(--vn-ink-soft)">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Vision ---------- */}
      <section className="vn-vision relative overflow-hidden bg-(--vn-green-950) text-white">
        <div aria-hidden className="vn-hero-glow" />
        <div className="relative mx-auto w-full max-w-5xl px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
          <div className="flex justify-center">
            <Eyebrow light>{t.vision.eyebrow}</Eyebrow>
          </div>
          <h2 className="mt-6 text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            {t.vision.title}
          </h2>
          <p className="mx-auto mt-6 max-w-3xl text-base leading-relaxed text-white/75 sm:text-lg">
            {t.vision.body}
          </p>
          <Image
            src="/brand/vivantia_nova_logo_transparent.svg"
            alt=""
            aria-hidden
            width={72}
            height={72}
            className="mx-auto mt-10 h-16 w-16 object-contain opacity-90"
          />
        </div>
      </section>

      {/* ---------- Contact CTA ---------- */}
      <section
        id="contact"
        className="scroll-mt-20 bg-(--vn-surface) text-(--vn-ink)"
      >
        <div className="mx-auto grid w-full max-w-7xl items-start gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-8 lg:py-28">
          <div>
            <Eyebrow>{t.contact.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {t.contact.title}
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-(--vn-ink-soft) sm:text-lg">
              {t.contact.body}
            </p>
            <Link
              href={`${homeBase}/#contact-details`}
              className="vn-focus mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-(--vn-green-950) px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-(--vn-green-800)"
            >
              {t.contact.cta}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Link>
          </div>

          <div
            id="contact-details"
            className="scroll-mt-28 rounded-3xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) p-7"
          >
            <h3 className="text-base font-semibold tracking-tight">
              {t.contact.placeholdersTitle}
            </h3>
            <dl className="mt-5 space-y-4 text-sm">
              {[
                [t.contact.emailLabel, t.contact.required],
                [t.contact.phoneLabel, t.contact.required],
                [t.contact.addressLabel, t.contact.required],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--vn-border) pb-3 last:border-0 last:pb-0"
                >
                  <dt className="font-medium text-(--vn-ink-soft)">{label}</dt>
                  <dd className="font-semibold text-(--vn-gold-deep)">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-sm leading-relaxed text-(--vn-ink-soft)">
              {t.contact.note}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

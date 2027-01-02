'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';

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

import {
  CONTACT_CHANNEL_STORAGE_KEY,
  parseContactChannel,
  type ContactChannel,
} from '~/lib/drivers/go-live';

import { useVivantiaLanguage } from './language';
import {
  divisionIds,
  localizedPath,
  pagesContent,
  validateEnquiry,
  validateExpressionOfInterest,
  type DivisionId,
  type PagesContent,
} from './pages-content';

const divisionIcons = {
  logistics: Truck,
  medical: HeartPulse,
  construction: Building2,
  contracts: FileSignature,
} as const;

const whyIcons = [Network, Users, Settings2, Leaf] as const;

function usePages(): PagesContent {
  const { locale } = useVivantiaLanguage();

  return pagesContent[locale] as PagesContent;
}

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

function PageHero({
  eyebrow,
  title,
  body,
  icon,
}: {
  eyebrow: string;
  title: string;
  body: string;
  icon?: DivisionId;
}) {
  const Icon = icon ? divisionIcons[icon] : null;

  return (
    <section className="vn-hero relative overflow-hidden bg-(--vn-green-950) text-white">
      <div aria-hidden className="vn-hero-glow" />
      <Image
        src="/brand/vivantia_nova_logo_transparent.svg"
        alt=""
        aria-hidden
        width={560}
        height={560}
        className="pointer-events-none absolute -end-32 top-1/2 hidden w-[30rem] max-w-none -translate-y-1/2 opacity-[0.13] lg:block rtl:-scale-x-100"
      />
      <div className="relative mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <Eyebrow light>{eyebrow}</Eyebrow>
        <div className="mt-6 flex flex-wrap items-center gap-5">
          {Icon ? (
            <span
              aria-hidden
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-(--vn-gold) bg-white/[0.06] text-(--vn-gold-light)"
            >
              <Icon className="h-8 w-8" />
            </span>
          ) : null}
          <h1 className="max-w-3xl text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            {title}
          </h1>
        </div>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">
          {body}
        </p>
      </div>
    </section>
  );
}

function ContactCta() {
  const { locale } = useVivantiaLanguage();
  const p = usePages();

  return (
    <section className="vn-vision relative overflow-hidden bg-(--vn-green-950) text-white">
      <div aria-hidden className="vn-hero-glow" />
      <div className="relative mx-auto w-full max-w-5xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
        <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
          {p.divisionPage.contactTitle}
        </h2>
        <p className="mx-auto mt-4 max-w-2xl leading-relaxed text-white/75">
          {p.divisionPage.contactBody}
        </p>
        <Link
          href={localizedPath(locale, '/contact')}
          className="vn-focus mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-(--vn-gold) px-6 py-3 text-sm font-semibold text-(--vn-green-950) transition-colors hover:bg-(--vn-gold-light)"
        >
          {p.divisionPage.contactCta}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function DivisionCards({ exclude }: { exclude?: DivisionId }) {
  const { t, locale } = useVivantiaLanguage();

  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
      {t.divisions.items
        .filter((division) => division.id !== exclude)
        .map((division) => {
          const Icon = divisionIcons[division.id as keyof typeof divisionIcons];

          return (
            <article
              key={division.id}
              className="vn-card group flex flex-col overflow-hidden rounded-3xl border border-(--vn-border) bg-(--vn-surface) shadow-sm"
            >
              <div
                aria-hidden
                className="vn-division-visual relative flex h-32 items-center justify-center overflow-hidden bg-(--vn-green-950)"
              >
                <Image
                  src="/brand/vivantia_nova_logo_transparent.svg"
                  alt=""
                  width={220}
                  height={220}
                  className="absolute -end-10 -bottom-14 w-44 opacity-15 rtl:-scale-x-100"
                />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-(--vn-gold) bg-white/[0.06] text-(--vn-gold-light)">
                  <Icon className="h-7 w-7" />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-6">
                <h3 className="text-lg font-semibold tracking-tight">
                  {division.name}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-(--vn-ink-soft)">
                  {division.description}
                </p>
                <Link
                  href={localizedPath(locale, `/divisions/${division.id}`)}
                  aria-label={t.divisions.exploreLabel(division.name)}
                  className="vn-focus mt-5 inline-flex min-h-11 items-center gap-2 self-start rounded-full text-sm font-semibold text-(--vn-gold-deep) transition-colors hover:text-(--vn-green-800)"
                >
                  {t.divisions.explore}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
                </Link>
              </div>
            </article>
          );
        })}
    </div>
  );
}

export function VivantiaDivisionPage({ division }: { division: DivisionId }) {
  const { t, locale } = useVivantiaLanguage();
  const p = usePages();
  const detail = p.divisions[division];
  const summary = t.divisions.items.find((item) => item.id === division);

  return (
    <main className="flex-1">
      <PageHero
        eyebrow={p.divisionPage.eyebrow}
        title={summary?.name ?? division}
        body={detail.tagline}
        icon={division}
      />

      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-8 lg:py-24">
          <div className="space-y-5 text-base leading-relaxed text-(--vn-ink-soft) sm:text-lg">
            {detail.intro.map((paragraph) => (
              <p key={paragraph.slice(0, 24)}>{paragraph}</p>
            ))}
            <Link
              href={`${localizedPath(locale, '/')}#divisions`}
              className="vn-focus inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-semibold text-(--vn-gold-deep) transition-colors hover:text-(--vn-green-800)"
            >
              <ArrowRight
                className="h-4 w-4 rotate-180 rtl:rotate-0"
                aria-hidden
              />
              {p.divisionPage.backToDivisions}
            </Link>
          </div>
          <p className="h-fit rounded-2xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) px-5 py-4 text-sm leading-relaxed text-(--vn-ink-soft)">
            {detail.note}
          </p>
        </div>
      </section>

      <section className="bg-(--vn-surface-raised) text-(--vn-ink)">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <Eyebrow>{p.divisionPage.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
              {p.divisionPage.focusTitle}
            </h2>
            <p className="mt-4 leading-relaxed text-(--vn-ink-soft)">
              {p.divisionPage.focusBody}
            </p>
          </div>
          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-(--vn-border) bg-(--vn-border) sm:grid-cols-2 xl:grid-cols-4">
            {detail.focusAreas.map((area) => (
              <article key={area.title} className="bg-(--vn-surface) p-7">
                <h3 className="text-lg font-semibold tracking-tight">
                  {area.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-(--vn-ink-soft)">
                  {area.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <Eyebrow>{t.why.eyebrow}</Eyebrow>
          <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {p.divisionPage.principlesTitle}
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {t.why.items.map((item, index) => {
              const Icon = whyIcons[index] ?? Network;

              return (
                <article
                  key={item.title}
                  className="rounded-3xl border border-(--vn-border) bg-(--vn-surface-raised) p-7"
                >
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

          <h2 className="mt-16 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {p.divisionPage.relatedTitle}
          </h2>
          <div className="mt-8">
            <DivisionCards exclude={division} />
          </div>
        </div>
      </section>

      <ContactCta />
    </main>
  );
}

export function VivantiaAboutPage() {
  const { t } = useVivantiaLanguage();
  const p = usePages();
  const about = p.aboutPage;

  return (
    <main className="flex-1">
      <PageHero
        eyebrow={about.eyebrow}
        title={about.title}
        body={t.vision.body}
      />

      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-8 lg:py-24">
          <div className="space-y-5 text-base leading-relaxed text-(--vn-ink-soft) sm:text-lg">
            {about.intro.map((paragraph) => (
              <p key={paragraph.slice(0, 24)}>{paragraph}</p>
            ))}
          </div>
          <div className="h-fit rounded-3xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) p-7">
            <h2 className="text-base font-semibold tracking-tight">
              {about.placeholdersTitle}
            </h2>
            <dl className="mt-5 space-y-4 text-sm">
              {[
                about.profileLabel,
                about.registrationLabel,
                about.leadershipLabel,
                about.historyLabel,
              ].map((label) => (
                <div
                  key={label}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--vn-border) pb-3 last:border-0 last:pb-0"
                >
                  <dt className="font-medium text-(--vn-ink-soft)">{label}</dt>
                  <dd className="font-semibold text-(--vn-gold-deep)">
                    {about.required}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="bg-(--vn-surface-raised) text-(--vn-ink)">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <Eyebrow>{t.divisions.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
              {about.divisionsTitle}
            </h2>
            <p className="mt-4 leading-relaxed text-(--vn-ink-soft)">
              {about.divisionsBody}
            </p>
          </div>
          <div className="mt-10">
            <DivisionCards />
          </div>
        </div>
      </section>

      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <Eyebrow>{t.why.eyebrow}</Eyebrow>
            <h2 className="mt-5 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
              {t.why.title}
            </h2>
            <p className="mt-4 leading-relaxed text-(--vn-ink-soft)">
              {t.why.body}
            </p>
          </div>
          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-(--vn-border) bg-(--vn-border) sm:grid-cols-2 xl:grid-cols-4">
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

      <section className="vn-vision relative overflow-hidden bg-(--vn-green-950) text-white">
        <div aria-hidden className="vn-hero-glow" />
        <div className="relative mx-auto w-full max-w-5xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
          <div className="flex justify-center">
            <Eyebrow light>{t.vision.eyebrow}</Eyebrow>
          </div>
          <h2 className="mt-6 text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
            {t.vision.title}
          </h2>
          <p className="mx-auto mt-5 max-w-3xl leading-relaxed text-white/75">
            {t.vision.body}
          </p>
        </div>
      </section>

      <ContactCta />
    </main>
  );
}

const inputClassName =
  'vn-focus mt-2 min-h-12 w-full rounded-xl border border-(--vn-border) bg-(--vn-surface) px-4 py-3 text-base text-(--vn-ink) placeholder:text-(--vn-ink-soft)/60';

export function VivantiaContactPage() {
  const { t, locale } = useVivantiaLanguage();
  // Phase 11: the go-live wizard (Drivers Portal → Settings) shares a
  // configured public contact email via localStorage. When present the
  // page labels the channel configured — but delivery still requires a
  // connected backend, so submitting never fake-sends.
  const channelRaw = useSyncExternalStore(
    () => () => undefined,
    () => {
      try {
        return window.localStorage.getItem(CONTACT_CHANNEL_STORAGE_KEY);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const channel: ContactChannel = useMemo(
    () => parseContactChannel(channelRaw),
    [channelRaw],
  );
  const channelText =
    locale === 'ar'
      ? {
          configuredTitle: 'قناة التواصل مُعدّة',
          configuredBody: (email: string) =>
            `بريد التواصل المُعدّ: ${email}. الإرسال الفعلي من هذا النموذج ما زال متوقفاً حتى ربط خادم الإرسال — لم يُرسل استفسارك بعد.`,
          channelLabel: 'قناة مُعدّة (تجريبي)',
        }
      : {
          configuredTitle: 'Contact channel configured',
          configuredBody: (email: string) =>
            `Configured contact email: ${email}. Delivery from this form is still off until the sending backend is connected — your enquiry has not been sent yet.`,
          channelLabel: 'Configured (demo)',
        };
  const p = usePages();
  const contact = p.contactPage;
  const [values, setValues] = useState({
    name: '',
    email: '',
    division: 'general',
    message: '',
  });
  const [errors, setErrors] = useState<ReturnType<typeof validateEnquiry>>({});
  const [showNotice, setShowNotice] = useState(false);

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextErrors = validateEnquiry(values);
    setErrors(nextErrors);
    // Honest by design: no delivery channel exists yet (founder contact
    // details are REQUIRED), so a valid form shows the not-connected
    // notice instead of a fake success. Nothing is sent or stored.
    setShowNotice(Object.keys(nextErrors).length === 0);
  };

  const fieldError = (key: 'name' | 'email' | 'message') =>
    errors[key] ? (
      <p
        id={`vn-contact-${key}-error`}
        role="alert"
        className="mt-2 text-sm font-medium text-red-700 dark:text-red-300"
      >
        {contact.errors[key]}
      </p>
    ) : null;

  return (
    <main className="flex-1">
      <PageHero
        eyebrow={contact.eyebrow}
        title={contact.title}
        body={contact.body}
      />

      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto grid w-full max-w-7xl items-start gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-8 lg:py-24">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {contact.formTitle}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-(--vn-ink-soft)">
              {contact.formNote}
            </p>

            <form onSubmit={onSubmit} noValidate className="mt-8 space-y-6">
              <div>
                <label
                  htmlFor="vn-contact-name"
                  className="text-sm font-semibold"
                >
                  {contact.nameLabel}
                </label>
                <input
                  id="vn-contact-name"
                  name="name"
                  autoComplete="name"
                  value={values.name}
                  onChange={(event) =>
                    setValues({ ...values, name: event.target.value })
                  }
                  placeholder={contact.namePlaceholder}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? 'vn-contact-name-error' : undefined
                  }
                  className={inputClassName}
                />
                {fieldError('name')}
              </div>

              <div>
                <label
                  htmlFor="vn-contact-email"
                  className="text-sm font-semibold"
                >
                  {contact.emailLabel}
                </label>
                <input
                  id="vn-contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  dir="ltr"
                  value={values.email}
                  onChange={(event) =>
                    setValues({ ...values, email: event.target.value })
                  }
                  placeholder={contact.emailPlaceholder}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? 'vn-contact-email-error' : undefined
                  }
                  className={`${inputClassName} text-start`}
                />
                {fieldError('email')}
              </div>

              <div>
                <label
                  htmlFor="vn-contact-division"
                  className="text-sm font-semibold"
                >
                  {contact.divisionLabel}
                </label>
                <select
                  id="vn-contact-division"
                  name="division"
                  value={values.division}
                  onChange={(event) =>
                    setValues({ ...values, division: event.target.value })
                  }
                  className={inputClassName}
                >
                  <option value="general">{contact.divisionGeneral}</option>
                  {divisionIds.map((id) => (
                    <option key={id} value={id}>
                      {t.divisions.items.find((item) => item.id === id)?.name ??
                        id}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="vn-contact-message"
                  className="text-sm font-semibold"
                >
                  {contact.messageLabel}
                </label>
                <textarea
                  id="vn-contact-message"
                  name="message"
                  rows={6}
                  value={values.message}
                  onChange={(event) =>
                    setValues({ ...values, message: event.target.value })
                  }
                  placeholder={contact.messagePlaceholder}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={
                    errors.message ? 'vn-contact-message-error' : undefined
                  }
                  className={inputClassName}
                />
                {fieldError('message')}
              </div>

              <button
                type="submit"
                className="vn-focus inline-flex min-h-12 items-center gap-2 rounded-full bg-(--vn-green-950) px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-(--vn-green-800)"
              >
                {contact.submit}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </button>

              {showNotice ? (
                <div
                  role="status"
                  className="rounded-2xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) px-5 py-4"
                >
                  <h3 className="font-semibold tracking-tight">
                    {channel.configured && channel.email
                      ? channelText.configuredTitle
                      : contact.noticeTitle}
                  </h3>
                  <p
                    data-testid="contact-channel-notice"
                    className="mt-2 text-sm leading-relaxed text-(--vn-ink-soft)"
                  >
                    {channel.configured && channel.email
                      ? channelText.configuredBody(channel.email)
                      : contact.noticeBody}
                  </p>
                </div>
              ) : null}
            </form>
          </div>

          <div className="rounded-3xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) p-7">
            <h2 className="text-base font-semibold tracking-tight">
              {contact.detailsTitle}
            </h2>
            <dl className="mt-5 space-y-4 text-sm">
              {[
                t.contact.emailLabel,
                t.contact.phoneLabel,
                t.contact.addressLabel,
              ].map((label) => (
                <div
                  key={label}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--vn-border) pb-3 last:border-0 last:pb-0"
                >
                  <dt className="font-medium text-(--vn-ink-soft)">{label}</dt>
                  <dd className="font-semibold break-all text-(--vn-gold-deep)">
                    {label === t.contact.emailLabel &&
                    channel.configured &&
                    channel.email ? (
                      <span data-testid="contact-channel-email" dir="ltr">
                        {channel.email}
                        <span className="ms-2 text-xs font-medium text-(--vn-ink-soft)">
                          {channelText.channelLabel}
                        </span>
                      </span>
                    ) : (
                      t.contact.required
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-sm leading-relaxed text-(--vn-ink-soft)">
              {t.contact.note}
            </p>
            <Image
              src="/brand/vivantia_nova_logo_transparent.svg"
              alt=""
              aria-hidden
              width={72}
              height={72}
              className="mt-8 h-16 w-16 object-contain"
            />
          </div>
        </div>
      </section>
    </main>
  );
}

export function VivantiaCareersPage() {
  const { t, locale } = useVivantiaLanguage();
  const p = usePages();
  const careers = p.careersPage;
  // Same honest pattern as Contact (Phase 11): a configured channel is
  // labelled, but delivery stays off until a backend is connected —
  // submitting never fake-sends and nothing is stored.
  const channelRaw = useSyncExternalStore(
    () => () => undefined,
    () => {
      try {
        return window.localStorage.getItem(CONTACT_CHANNEL_STORAGE_KEY);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const channel: ContactChannel = useMemo(
    () => parseContactChannel(channelRaw),
    [channelRaw],
  );
  const channelText =
    locale === 'ar'
      ? {
          configuredTitle: 'قناة التواصل مُعدّة',
          configuredBody: (email: string) =>
            `بريد التواصل المُعدّ: ${email}. الإرسال الفعلي من هذا النموذج ما زال متوقفاً حتى ربط خادم الإرسال — لم يُرسل إبداء اهتمامك بعد.`,
          channelLabel: 'قناة مُعدّة (تجريبي)',
        }
      : {
          configuredTitle: 'Contact channel configured',
          configuredBody: (email: string) =>
            `Configured contact email: ${email}. Delivery from this form is still off until the sending backend is connected — your expression of interest has not been sent yet.`,
          channelLabel: 'Configured (demo)',
        };
  const [values, setValues] = useState({
    name: '',
    phone: '',
    area: '0',
    experience: '0',
    licence: '',
    message: '',
  });
  const [errors, setErrors] = useState<
    ReturnType<typeof validateExpressionOfInterest>
  >({});
  const [showNotice, setShowNotice] = useState(false);

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateExpressionOfInterest(values);
    setErrors(nextErrors);
    setShowNotice(Object.keys(nextErrors).length === 0);
  };

  const fieldError = (key: 'name' | 'phone' | 'message') =>
    errors[key] ? (
      <p
        id={`vn-careers-${key}-error`}
        role="alert"
        className="mt-2 text-sm font-medium text-red-700 dark:text-red-300"
      >
        {careers.errors[key]}
      </p>
    ) : null;

  return (
    <main className="flex-1">
      <PageHero
        eyebrow={careers.eyebrow}
        title={careers.title}
        body={careers.body}
      />

      <section className="bg-(--vn-surface) text-(--vn-ink)">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div
            role="note"
            className="rounded-3xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) p-7"
          >
            <h2 className="text-lg font-semibold tracking-tight">
              {careers.noVacanciesTitle}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-(--vn-ink-soft)">
              {careers.noVacanciesBody}
            </p>
          </div>

          <h2 className="mt-14 text-2xl font-semibold tracking-tight sm:text-3xl">
            {careers.areasTitle}
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {careers.areas.map((area) => (
              <article
                key={area.title}
                className="vn-card rounded-3xl border border-(--vn-border) bg-(--vn-surface) p-6 shadow-sm"
              >
                <span
                  aria-hidden
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-(--vn-green-950) text-(--vn-gold-light)"
                >
                  <Users className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold tracking-tight">
                  {area.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-(--vn-ink-soft)">
                  {area.description}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-14 grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {careers.requirementsTitle}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-(--vn-ink-soft)">
                {careers.requirementsBody}
              </p>
              <ul className="mt-5 space-y-3">
                {careers.requirements.map((item) => (
                  <li
                    key={item}
                    className="flex gap-3 rounded-2xl border border-(--vn-border) bg-(--vn-surface) px-4 py-3 text-sm leading-relaxed"
                  >
                    <span
                      aria-hidden
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-(--vn-gold)"
                    />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm leading-relaxed text-(--vn-ink-soft)">
                {careers.requirementsNote}
              </p>
              <div className="mt-8 rounded-3xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) p-7">
                <h3 className="text-base font-semibold tracking-tight">
                  {careers.detailsTitle}
                </h3>
                <dl className="mt-5 space-y-4 text-sm">
                  {[t.contact.emailLabel, t.contact.phoneLabel].map((label) => (
                    <div
                      key={label}
                      className="flex flex-wrap items-baseline justify-between gap-2 border-b border-(--vn-border) pb-3 last:border-0 last:pb-0"
                    >
                      <dt className="font-medium text-(--vn-ink-soft)">
                        {label}
                      </dt>
                      <dd className="font-semibold break-all text-(--vn-gold-deep)">
                        {label === t.contact.emailLabel &&
                        channel.configured &&
                        channel.email ? (
                          <span data-testid="careers-channel-email" dir="ltr">
                            {channel.email}
                            <span className="ms-2 text-xs font-medium text-(--vn-ink-soft)">
                              {channelText.channelLabel}
                            </span>
                          </span>
                        ) : (
                          t.contact.required
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {careers.formTitle}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-(--vn-ink-soft)">
                {careers.formNote}
              </p>
              <form onSubmit={onSubmit} noValidate className="mt-8 space-y-6">
                <div>
                  <label
                    htmlFor="vn-careers-name"
                    className="text-sm font-semibold"
                  >
                    {careers.nameLabel}
                  </label>
                  <input
                    id="vn-careers-name"
                    name="name"
                    autoComplete="name"
                    value={values.name}
                    onChange={(event) =>
                      setValues({ ...values, name: event.target.value })
                    }
                    placeholder={careers.namePlaceholder}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={
                      errors.name ? 'vn-careers-name-error' : undefined
                    }
                    className={inputClassName}
                  />
                  {fieldError('name')}
                </div>
                <div>
                  <label
                    htmlFor="vn-careers-phone"
                    className="text-sm font-semibold"
                  >
                    {careers.phoneLabel}
                  </label>
                  <input
                    id="vn-careers-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    dir="ltr"
                    value={values.phone}
                    onChange={(event) =>
                      setValues({ ...values, phone: event.target.value })
                    }
                    placeholder={careers.phonePlaceholder}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={
                      errors.phone ? 'vn-careers-phone-error' : undefined
                    }
                    className={`${inputClassName} text-start`}
                  />
                  {fieldError('phone')}
                </div>
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="vn-careers-area"
                      className="text-sm font-semibold"
                    >
                      {careers.areaLabel}
                    </label>
                    <select
                      id="vn-careers-area"
                      name="area"
                      value={values.area}
                      onChange={(event) =>
                        setValues({ ...values, area: event.target.value })
                      }
                      className={inputClassName}
                    >
                      {careers.areas.map((area, index) => (
                        <option key={area.title} value={String(index)}>
                          {area.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="vn-careers-experience"
                      className="text-sm font-semibold"
                    >
                      {careers.experienceLabel}
                    </label>
                    <input
                      id="vn-careers-experience"
                      name="experience"
                      type="number"
                      min={0}
                      max={60}
                      value={values.experience}
                      onChange={(event) =>
                        setValues({
                          ...values,
                          experience: event.target.value,
                        })
                      }
                      className={inputClassName}
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="vn-careers-licence"
                    className="text-sm font-semibold"
                  >
                    {careers.licenceLabel}
                  </label>
                  <input
                    id="vn-careers-licence"
                    name="licence"
                    value={values.licence}
                    onChange={(event) =>
                      setValues({ ...values, licence: event.target.value })
                    }
                    placeholder={careers.licencePlaceholder}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label
                    htmlFor="vn-careers-message"
                    className="text-sm font-semibold"
                  >
                    {careers.messageLabel}
                  </label>
                  <textarea
                    id="vn-careers-message"
                    name="message"
                    rows={5}
                    value={values.message}
                    onChange={(event) =>
                      setValues({ ...values, message: event.target.value })
                    }
                    placeholder={careers.messagePlaceholder}
                    aria-invalid={Boolean(errors.message)}
                    aria-describedby={
                      errors.message ? 'vn-careers-message-error' : undefined
                    }
                    className={inputClassName}
                  />
                  {fieldError('message')}
                </div>
                <button
                  type="submit"
                  className="vn-focus inline-flex min-h-12 items-center gap-2 rounded-full bg-(--vn-green-950) px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-(--vn-green-800)"
                >
                  {careers.submit}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
                </button>
                {showNotice ? (
                  <div
                    role="status"
                    className="rounded-2xl border border-dashed border-(--vn-gold-deep) bg-(--vn-surface-raised) px-5 py-4"
                  >
                    <h3 className="font-semibold tracking-tight">
                      {channel.configured && channel.email
                        ? channelText.configuredTitle
                        : careers.noticeTitle}
                    </h3>
                    <p
                      data-testid="careers-channel-notice"
                      className="mt-2 text-sm leading-relaxed text-(--vn-ink-soft)"
                    >
                      {channel.configured && channel.email
                        ? channelText.configuredBody(channel.email)
                        : careers.noticeBody}
                    </p>
                  </div>
                ) : null}
              </form>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

/**
 * Phase 8 public pages content/routing tests — zero new dependencies.
 * Run: node --test "apps/web/app/(marketing)/_components/vivantia/pages-content.test.mjs"
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alternateLocalePath,
  divisionIds,
  isDivisionId,
  localizedPath,
  pagesContent,
  validateEnquiry,
  validateExpressionOfInterest,
} from './pages-content.ts';

test('four divisions, ids validated', () => {
  assert.deepEqual(
    [...divisionIds],
    ['logistics', 'medical', 'construction', 'contracts'],
  );
  assert.equal(isDivisionId('medical'), true);
  assert.equal(isDivisionId('retail'), false);
});

test('localized paths follow the /ar prefix pattern', () => {
  assert.equal(localizedPath('en', '/about'), '/about');
  assert.equal(localizedPath('ar', '/about'), '/ar/about');
  assert.equal(localizedPath('ar', '/'), '/ar');
  assert.equal(
    localizedPath('ar', '/divisions/medical'),
    '/ar/divisions/medical',
  );
});

test('alternate locale path round-trips every Phase 8 page', () => {
  for (const enPath of [
    '/',
    '/about',
    '/contact',
    '/careers',
    ...divisionIds.map((id) => `/divisions/${id}`),
  ]) {
    const arPath = alternateLocalePath(enPath, 'ar');
    assert.equal(alternateLocalePath(arPath, 'en'), enPath);
  }
  assert.equal(alternateLocalePath('/ar', 'en'), '/');
});

test('EN/AR content parity: same divisions, focus areas, metadata', () => {
  for (const locale of ['en', 'ar']) {
    const p = pagesContent[locale];
    assert.deepEqual(Object.keys(p.divisions).sort(), [...divisionIds].sort());
    for (const id of divisionIds) {
      const detail = p.divisions[id];
      assert.ok(detail.metaTitle.length > 0);
      assert.ok(detail.metaDescription.length > 0);
      assert.equal(detail.focusAreas.length, 4);
      assert.equal(detail.intro.length, 2);
      assert.match(detail.note, /REQUIRED/);
    }
    assert.ok(p.aboutPage.metaTitle.length > 0);
    assert.ok(p.contactPage.metaTitle.length > 0);
  }
});

test('medical disclaimer present in both languages', () => {
  assert.match(
    pagesContent.en.divisions.medical.note,
    /does not provide licensed clinical/,
  );
  assert.match(pagesContent.ar.divisions.medical.note, /لا تقدم/);
  assert.match(
    pagesContent.en.divisions.medical.metaDescription,
    /does not represent licensed clinical/,
  );
});

test('contact content invents no email/phone and labels REQUIRED', () => {
  const serialized = JSON.stringify(pagesContent);
  // Only the form placeholder example may look like an email address.
  const emails = serialized.match(/[\w.]+@[\w.]+\.\w+/g) ?? [];
  assert.ok(emails.every((email) => email.endsWith('example.com')));
  assert.match(pagesContent.en.contactPage.formNote, /REQUIRED/);
  assert.match(pagesContent.en.contactPage.noticeTitle, /not sent/);
});

test('validateEnquiry flags each invalid field only', () => {
  assert.deepEqual(
    validateEnquiry({ name: 'A', email: 'a@b.co', message: '0123456789' }),
    {},
  );
  assert.deepEqual(
    validateEnquiry({ name: ' ', email: 'nope', message: 'short' }),
    { name: 'name', email: 'email', message: 'message' },
  );
  assert.deepEqual(
    validateEnquiry({ name: 'A', email: 'a@b', message: '0123456789' }),
    { email: 'email' },
  );
});

test('careers content: parity, no invented vacancies/salaries/benefits', () => {
  for (const locale of ['en', 'ar']) {
    const careers = pagesContent[locale].careersPage;
    assert.ok(careers.metaTitle.length > 0);
    assert.equal(careers.areas.length, 4);
    assert.equal(careers.requirements.length, 5);
    assert.match(careers.formNote, /REQUIRED/);
  }
  assert.match(
    pagesContent.en.careersPage.noVacanciesTitle,
    /No open vacancies/,
  );
  assert.match(pagesContent.en.careersPage.noticeTitle, /not sent/);
  assert.match(
    pagesContent.en.careersPage.requirementsNote,
    /subject to Saudi regulations/,
  );
  assert.match(
    pagesContent.en.careersPage.requirementsNote,
    /Nothing on this page is a promise of sponsorship, employment, salary, or benefits/,
  );
  const serialized = JSON.stringify(pagesContent.en.careersPage);
  assert.doesNotMatch(serialized, /\bSAR\b|\$\s?\d|salary of/i);
});

test('validateExpressionOfInterest flags each invalid field only', () => {
  assert.deepEqual(
    validateExpressionOfInterest({
      name: 'A',
      phone: '0512345678',
      message: '0123456789',
    }),
    {},
  );
  assert.deepEqual(
    validateExpressionOfInterest({
      name: 'A',
      phone: '+966512345678',
      message: '0123456789',
    }),
    {},
  );
  assert.deepEqual(
    validateExpressionOfInterest({ name: ' ', phone: '123', message: 'short' }),
    { name: 'name', phone: 'phone', message: 'message' },
  );
});

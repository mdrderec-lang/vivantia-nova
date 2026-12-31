import { Suspense } from 'react';

import type { Metadata } from 'next';

import { DriversPortal } from './_components/portal';

export const metadata: Metadata = {
  title: 'VIVANTIA NOVA — Drivers Portal (Demo) | بوابة السائقين',
  description:
    'Phase 2 review build: fictional demo data, demo role sign-in and RBAC. Production requires Supabase Auth + server-side enforcement.',
  robots: { index: false, follow: false },
};

/**
 * Phase 2 shell for local review: demo sign-in gate + RBAC (demo data).
 * TODO(production): replace demo session with Supabase Auth, enforce the
 * Part 10 matrix server-side (RLS/API) before any real driver data.
 */
export default function DriversPage() {
  // Suspense: the portal reads the current date for demo expiry badges,
  // which must not be baked into the prerender (Next cache-components rule).
  return (
    <Suspense fallback={null}>
      <DriversPortal />
    </Suspense>
  );
}

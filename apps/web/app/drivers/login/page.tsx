import { Suspense } from 'react';

import type { Metadata } from 'next';

import { DriversLogin } from '../_components/login';

export const metadata: Metadata = {
  title: 'VIVANTIA NOVA — Drivers Portal Login (Demo) | تسجيل الدخول',
  description:
    'Demo role sign-in for RBAC review. Production replaces this with Supabase Auth.',
  robots: { index: false, follow: false },
};

export default function DriversLoginPage() {
  return (
    <Suspense fallback={null}>
      <DriversLogin />
    </Suspense>
  );
}

import type { Metadata } from 'next';

import { VivantiaLegalPlaceholder } from '~/(marketing)/_components/vivantia/placeholder-pages';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

// Placeholder only: final legal text is REQUIRED from the founder.
export const metadata: Metadata = {
  title: 'Privacy Policy (placeholder) — VIVANTIA NOVA',
};

function Page() {
  return (
    <VivantiaShell>
      <VivantiaLegalPlaceholder kind="privacy" />
    </VivantiaShell>
  );
}

export default Page;

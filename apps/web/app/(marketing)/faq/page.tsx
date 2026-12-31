import type { Metadata } from 'next';

import { VivantiaFaq } from '~/(marketing)/_components/vivantia/placeholder-pages';
import { VivantiaShell } from '~/(marketing)/_components/vivantia/shell';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions — VIVANTIA NOVA',
  description:
    'What is confirmed about VIVANTIA NOVA so far, and what is still to be announced.',
};

function FAQPage() {
  return (
    <VivantiaShell>
      <VivantiaFaq />
    </VivantiaShell>
  );
}

export default FAQPage;

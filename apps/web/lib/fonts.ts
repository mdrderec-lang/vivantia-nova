import {
  IBM_Plex_Sans_Arabic as ArabicFont,
  Inter as SansFont,
} from 'next/font/google';

/**
 * @sans
 * @description Define here the sans font.
 * By default, it uses the Inter font from Google Fonts.
 */
const sans = SansFont({
  subsets: ['latin'],
  variable: '--font-sans',
  fallback: ['system-ui', 'Helvetica Neue', 'Helvetica', 'Arial'],
  preload: true,
  weight: ['300', '400', '500', '600', '700'],
});

/**
 * @heading
 * @description Define here the heading font.
 */
const heading = sans;

// we export these fonts into the root layout
/** Arabic-capable font for the bilingual VIVANTIA NOVA homepage. */
const arabic = ArabicFont({
  subsets: ['arabic'],
  variable: '--font-arabic',
  fallback: ['system-ui', 'Arial'],
  preload: false,
  weight: ['300', '400', '500', '600', '700'],
});

export { sans, heading, arabic };

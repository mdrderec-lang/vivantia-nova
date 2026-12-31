import type { MetadataRoute } from 'next';

/**
 * Phase 10 PWA readiness: installable web app manifest (manifest-only;
 * no service worker yet — see DRIVER_SELF_SERVICE_PHASE10.md for why).
 * Brand icons already shipped in public/brand; theme = emerald #012a1c,
 * background = cream #faf7f0. start_url opens the Drivers Portal, which
 * routes demo driver sessions to the self-service view.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'VIVANTIA NOVA — Drivers Portal',
    short_name: 'Vivantia Nova',
    description:
      'Vivantia Nova Drivers Portal — driver self-service and operations (demo data until production launch).',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/drivers',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#faf7f0',
    theme_color: '#012a1c',
    icons: [
      {
        src: '/brand/icon_192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/brand/icon_512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/brand/icon_512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

import { Metadata, Viewport } from 'next';

import appConfig from '~/config/app.config';

/**
 * @name generateRootMetadata
 * @description Generates the root metadata for the application
 *
 * Synchronous on purpose. This used to await headers() to read the
 * `x-csrf-token` set by the CSRF middleware, and because it belongs to the root
 * layout, that single read made every route in the app dynamic. The header is
 * no longer set, so the meta tag it fed goes with it.
 */
export const generateRootMetadata = (): Metadata => {
  return {
    title: appConfig.title,
    description: appConfig.description,
    metadataBase: new URL(appConfig.url),
    applicationName: appConfig.name,
    openGraph: {
      url: appConfig.url,
      siteName: appConfig.name,
      title: appConfig.title,
      description: appConfig.description,
    },
    twitter: {
      card: 'summary_large_image',
      title: appConfig.title,
      description: appConfig.description,
    },
    icons: {
      icon: '/brand/favicon.ico',
      apple: '/brand/apple-touch-icon.png',
    },
    // Phase 10 PWA: manifest route (app/manifest.ts) + iOS install meta.
    manifest: '/manifest.webmanifest',
    appleWebApp: {
      capable: true,
      title: 'Vivantia Nova',
      statusBarStyle: 'black-translucent',
    },
  };
};

/**
 * Phase 10 PWA theme colors (viewport config; metadata themeColor is
 * deprecated). Emerald brand in both schemes so the installed app chrome
 * matches the portal; cream background lives in the manifest.
 */
export const generateRootViewport = (): Viewport => {
  return {
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: '#012a1c' },
      { media: '(prefers-color-scheme: dark)', color: '#012a1c' },
    ],
  };
};

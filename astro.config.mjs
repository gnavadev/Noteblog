// @ts-check
import { defineConfig, envField } from 'astro/config';

import react from '@astrojs/react';

import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  // Every page is rendered by the Worker. Don't add `export const prerender` to
  // .astro pages: it breaks the first `astro dev` start (@astrojs/cloudflare 14).
  output: 'server',
  adapter: cloudflare({ imageService: 'compile' }),

  site: 'https://www.gabrielnava.dev',

  // Hover/tap prefetch for multipage navigations (View Transitions + MPA links)
  prefetch: {
    prefetchAll: false,
    defaultStrategy: 'hover',
  },

  // No `image.remotePatterns` on purpose: /_image redirects to every allowed host,
  // so a wildcard such as **.supabase.co lets anyone use this domain in links that
  // lead to their own Supabase project. Remote images go through wsrv.nl instead.

  env: {
    schema: {
      PUBLIC_SUPABASE_URL: envField.string({
        context: 'client',
        access: 'public',
      }),
      PUBLIC_SUPABASE_ANON_KEY: envField.string({
        context: 'client',
        access: 'public',
      }),
      PUBLIC_ADMIN_USER_ID: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
        default: '',
      }),
    },
  },

  // Tailwind runs through postcss.config.js
  integrations: [react()],

  // Keep the spaces between inline elements (Astro 7's default strips them)
  compressHTML: true,

  // Logins use Supabase cookies, so no Cloudflare KV store is needed
  session: false,

  vite: {
    define: {
      'process.env': {},
      BUILD_ENV: '"production"',
    },
  },
});

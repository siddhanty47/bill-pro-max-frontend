import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Installable app (docs/features/pwa.md). Rules: pages network-first, built assets precached,
    // API / Supabase / Socket.IO never cached, updates only when the user taps Reload.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifestFilename: 'manifest.webmanifest',
      manifest: {
        name: 'BillProMax',
        short_name: 'BillProMax',
        description: 'Scaffolding rental billing, challans and payments',
        display: 'standalone',
        // Installed on Android only; iPhones and browser tabs get RotateCover.
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        // Manifest needs literal colours: light --bg-deepest.
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Long-press the home-screen icon (Android). ?new= opens the create form (useNewParam).
        shortcuts: [
          {
            name: 'New challan',
            url: '/challans?new=delivery',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
          },
          {
            name: 'Record payment',
            url: '/payments?new=1',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
          },
          {
            name: 'Parties',
            url: '/parties',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        // No html: pages always come from the network when online (see runtimeCaching).
        globPatterns: ['**/*.{js,css,svg,png,woff2}'],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages',
              // Every page is the same SPA shell: keep one copy under one key, so any URL
              // (deep links, ?new= shortcuts, auth callbacks) falls back to it offline and the
              // cache never grows.
              plugins: [{ cacheKeyWillBeUsed: async () => '/index.html' }],
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        // Override with VITE_PROXY_TARGET to point at a local dev backend on a
        // non-default port (3001 is usually taken by the prod Docker container).
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});

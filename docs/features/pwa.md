# Installable app (PWA)

The web app installs to the home screen on Android, iPhone/iPad and desktop (own icon, full
screen, no browser bar). No store listing. Built with `vite-plugin-pwa` (Workbox `generateSW`).

## Caching rules (`vite.config.ts` → `VitePWA`)

| What | Strategy | Why |
|---|---|---|
| Pages (navigations) | `NetworkFirst` (cache `pages`), no timeout | Online refresh = latest deploy; cached page only when the network fails |
| Built JS/CSS/PNG/SVG/woff2 | Precached | Hashed names, safe to keep |
| `index.html` | **Not** precached (`globPatterns` has no `html`, `navigateFallback: null`) | Never serve an old app shell |
| API (`VITE_API_URL`), Supabase, Socket.IO | Never cached (no route) | Offline means no data, never stale dues/stock |
| Google Fonts | CSS `StaleWhileRevalidate`, files `CacheFirst` (1 year) | Offline screen keeps the fonts |

`vercel.json` serves `/sw.js` and `/manifest.webmanifest` with `Cache-Control: public, max-age=0,
must-revalidate` so phones always see a new service worker.

## Updates (`components/pwa/UpdatePrompt.tsx`)

- `registerType: 'prompt'`: a new deploy waits. The app never reloads by itself (a half-filled
  form must survive).
- "New version available" notice with **Reload** (`updateServiceWorker(true)`) and **Later**.
- Checks for a new version when the app becomes visible again and every 60 minutes.
- A closed or reopened app loads the new version anyway (pages are network-first).

## Offline (`hooks/useOnlineStatus.ts`, `components/pwa/OfflineBanner.tsx`)

Warning notice while `navigator.onLine` is false: "You're offline — changes can't be saved until
you're back online." No offline writes; failed requests keep their usual error handling.

Both notices render in `components/pwa/PwaNotices.tsx` (fixed stack under the header, region
"App status", `--z-popover`), mounted once in `App.tsx` so they show on every route.

## Install entry (`hooks/useInstallPrompt.ts`, `lib/pwaPlatform.ts`)

"Install app" in the account menu (`Layout.tsx`), logged-in app only:

| `mode` | When | Action |
|---|---|---|
| `prompt` | Chrome/Edge fired `beforeinstallprompt` (kept, `preventDefault`) | Browser install dialog |
| `ios` | Safari on iPhone/iPad (`isIosSafari`; iPadOS = Mac UA + touch) | `IosInstallSheet`: "Tap the Share button, then "Add to Home Screen"." |
| `none` | Already installed (`isStandalone`), `appinstalled` fired, or browser can't install (iOS Chrome/Firefox, Firefox desktop) | Item hidden |

## Home-screen shortcuts

Manifest `shortcuts` (Android long-press): New challan → `/challans?new=delivery`, Record payment →
`/payments?new=1`, Parties → `/parties`. `hooks/useNewParam.ts` calls the page's create handler
once for `?new=<value>` (`return` opens a return challan) and removes the param (replace), so back
or close never reopens it. Logged out: login returns to the pathname only, so the form doesn't
open after login (one extra tap).

## Icons and manifest

- Source: `public/icon.svg`. Regenerate with `npm run generate-pwa-assets`
  (`pwa-assets.config.ts`, `minimal2023Preset`) and commit the PNGs in `public/`.
- Manifest colours are literal (`#000000` = dark `--bg-deepest`); `index.html` has
  `theme-color` for dark/light plus the Apple home-screen metas.

## Tests

- Unit/component: `UpdatePrompt`, `OfflineBanner`, `PwaNotices`, `IosInstallSheet`,
  `useOnlineStatus`, `useInstallPrompt`, `pwaPlatform`, `useNewParam`, Layout "Install app",
  page shortcut tests. `virtual:pwa-register/react` is aliased to `src/test/pwaRegisterMock.ts`
  in `vitest.config.ts`.
- Build: `dist/sw.js` and `dist/manifest.webmanifest` exist; `dist/sw.js` has no `index.html`.
- Manual (preview deploy): DevTools → Application (manifest valid, SW active, API not from SW),
  install on Android + iPhone, shortcuts, airplane mode, push a commit and check the Reload bar.

# Installable app (PWA)

The web app installs to the home screen on Android, iPhone/iPad and desktop (own icon, full
screen, no browser bar). No store listing. Built with `vite-plugin-pwa` (Workbox `generateSW`).

## Caching rules (`vite.config.ts` → `VitePWA`)

| What | Strategy | Why |
|---|---|---|
| Pages (navigations) | `NetworkFirst` (cache `pages`), no timeout, every page stored under one key `/index.html` (`cacheKeyWillBeUsed`) | Online refresh = latest deploy; offline, any URL (deep link, `?new=` shortcut) falls back to the one saved shell; the cache never grows |
| Built JS/CSS/PNG/SVG/woff2 | Precached | Hashed names, safe to keep |
| `index.html` | **Not** precached (`globPatterns` has no `html`, `navigateFallback: null`) | Never serve an old app shell |
| API (`VITE_API_URL`), Supabase, Socket.IO | Never cached (no route) | Offline means no data, never stale dues/stock |
| Google Fonts | CSS `StaleWhileRevalidate`, files `CacheFirst` (1 year) | Offline screen keeps the fonts |

`vercel.json` serves `/sw.js` and `/manifest.webmanifest` with `Cache-Control: public, max-age=0,
must-revalidate` so phones always see a new service worker.

## Updates (`components/pwa/UpdatePrompt.tsx`)

- `registerType: 'prompt'`: a new deploy waits. The app never reloads by itself (a half-filled
  form must survive).
- "New version available" toast with **Reload** (`updateServiceWorker(true)`) and ✕.
- Only the tab where Reload was tapped reloads (`onNeedReload` + a ref, `lib/reloadPage.ts`). Without
  it the plugin reloads every open tab when the new version takes over; other tabs keep the toast.
- **✕** hides it until the app is opened again or another deploy arrives (a check finds
  the same waiting version and fires no new event).
- Checks for a new version when the app becomes visible again and every 60 minutes.
- A closed or reopened app loads the new version anyway (pages are network-first).

## Offline (`hooks/useOnlineStatus.ts`, `components/pwa/OfflineBanner.tsx`)

Warning toast while `navigator.onLine` is false: "You're offline — changes can't be saved until
you're back online." No offline writes; failed requests keep their usual error handling.
✕ hides it until the next time the network drops.

Both are `ToastCard`s from `components/pwa/PwaNotices.tsx`, passed to `ToastProvider pinned` in
`main.tsx`: same stack as action toasts (bottom right; above the bottom bar on phones), no timeout,
shown on every route, hidden while a Modal is open and inside AI mode's app frame.

## Install entry (`hooks/useInstallPrompt.ts`, `lib/installPromptStore.ts`, `lib/pwaPlatform.ts`)

`beforeinstallprompt` fires once per page load, often on `/login` before the account menu exists,
so `main.tsx` calls `captureInstallPrompt()` before render and the hook reads that store.

"Install app" in the account menu (`Layout.tsx`), logged-in app only:

| `mode` | When | Action |
|---|---|---|
| `prompt` | Chrome/Edge fired `beforeinstallprompt` (kept, `preventDefault`) | Browser install dialog |
| `ios` | Safari on iPhone/iPad (`isIosSafari`; iPadOS = Mac UA + touch) | `IosInstallSheet`: "Tap the Share button, then "Add to Home Screen"." |
| `none` | Already installed (`isStandalone`), `appinstalled` fired, or browser can't install (iOS Chrome/Firefox, Firefox desktop) | Item hidden |

## Home-screen shortcuts

Manifest `shortcuts` (Android long-press): New challan → `/challans?new=delivery`, Record payment →
`/transactions?new=1`, Parties → `/parties`. `hooks/useNewParam.ts` calls the page's create handler
once for `?new=<value>` (`return` opens a return challan) and removes the param (replace), so back
or close never reopens it. The phone + sheet uses the same links (`mobile-shell.md`). While a create form is already open (`enabled: false`) the param is
dropped without opening anything, so typed data is never replaced. Logged out: login returns to the pathname only, so the form doesn't
open after login (one extra tap).

## Upright only on phones

- Installed on Android: the manifest's `orientation: 'portrait'` locks rotation (tablets too).
- iPhone and browser tabs cannot be locked by a web app: `components/RotateCover.tsx` covers the app
  with "Turn your phone upright" while `SIDEWAYS_PHONE_QUERY` matches. `PHONE_QUERY` includes that
  query, so the phone layout stays mounted and an open form keeps what was typed.

## Known limits

- A version that was waiting, then loaded online, then reopened offline can show a blank screen:
  the saved shell is the new version but its JS was never cached. Rare; open online once to fix.
- `navigator.onLine` stays true on a connected-but-dead network; pages then wait for the network.

## Icons and manifest

- Source: `public/icon.svg`. Regenerate with `npm run generate-pwa-assets`
  (`pwa-assets.config.ts`, `minimal2023Preset`) and commit the PNGs in `public/`.
- Top-edge chrome (app header, assistant panel, full-screen modals, search) pads with
  `--safe-top` (`globals.css`): the raw `safe-area-inset-top` in a browser, plus `--space-4` when
  installed on iPhone/iPad (`display-mode: standalone` + `@supports (-webkit-touch-callout: none)`,
  iOS only; Android/desktop installs have no status bar over the content), because iOS softens content just under the status bar
  (`black-translucent`). Never use `env(safe-area-inset-top)` directly (`theme/safeTop.test.ts`).
- Installed iOS app height: iOS keeps the viewport short by the top inset while the page is shorter
  than the screen, which leaves a dead strip under the bottom bar that no element can paint (WebKit
  bug 301108). `globals.css` gives `html` a `min-height` of the full screen there. Keep it: the phone
  shell is `position: fixed`, so nothing else gives the page height.
- Manifest colours are literal (`#ffffff` = light `--bg-deepest`); `index.html` has
  `theme-color` for dark/light plus the Apple home-screen metas.

## Tests

- Unit/component: `UpdatePrompt`, `OfflineBanner`, `PwaNotices`, `IosInstallSheet`,
  `useOnlineStatus`, `useInstallPrompt`, `pwaPlatform`, `useNewParam`, Layout "Install app",
  page shortcut tests. `virtual:pwa-register/react` is aliased to `src/test/pwaRegisterMock.ts`
  in `vitest.config.ts`.
- Build: `dist/sw.js` and `dist/manifest.webmanifest` exist; `dist/sw.js` has no `index.html`.
- Manual (preview deploy): DevTools → Application (manifest valid, SW active, API not from SW),
  install on Android + iPhone, shortcuts, airplane mode, push a commit and check the Reload toast.

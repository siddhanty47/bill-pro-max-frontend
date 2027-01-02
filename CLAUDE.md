# BillProMax Frontend

React SPA for scaffolding rental business management. See README.md for setup. This file focuses on architecture patterns and change guidance.

## Architecture

- **React 19** with **Vite** build tool
- **Redux Toolkit** + **RTK Query** for state and API caching
- **React Router 7** for routing
- **React Hook Form** + **Zod** for form validation
- **Supabase JS** for authentication
- **Socket.IO** client for real-time updates

## Testing & PRs

- Test layers, helpers and rules: **`TESTING.md`** (vitest + jsdom + Testing Library; MSW for API; `renderWithProviders` in `src/test/render.tsx`; tests next to the code as `*.test.ts(x)`).
- Skills: **`write-tests`**, **`raise-pr`** and **`code-review`** in `.claude/skills/`. `code-review` reviews local changes, a branch (`--base`) or a PR (`--pr N`) against the rule docs `map.json` maps to the changed paths; the `Code review` workflow runs it on PRs (opened / ready, or a `/code-review` comment). New source paths need a rule in `map.json` (`npm run lint` checks it).
- Gates (CI runs the same on every PR): `npm run lint`, `format:check`, `typecheck`, `test:coverage`, `coverage:changed` (changed files ≥ 80% lines), `build`.

## Feature docs

- Per-feature UI docs live in **`docs/features/`**; index: **`docs/features/README.md`** (one line per doc). Backend rules for the same features: `../bill-pro-max-backend-v2/docs/features/README.md`.
- **Rule:** add a new doc in `docs/features/` (plus its index line) only for a major architecture change (new subsystem, cross-cutting pattern, data-model or flow redesign). Small features, fixes and UI tweaks get no new doc; when they change behaviour an existing doc describes, update that doc in the same PR. This file stays the short pointer layer: keep critical rules here (contracts, tag rules, locks) and put detail in the feature doc.
- If this file and a feature doc disagree with the code, the code wins: fix the doc in the same PR.

## API Layer (RTK Query)

`src/api/baseApi.ts` defines the base API with:
- Auth header injection (gets fresh Supabase token before each request)
- Auto-logout on 401 responses
- Tag types for cache invalidation

**Tag types:** `Business`, `Party`, `Inventory`, `Challan`, `Bill`, `Payment`, `Purchase`, `Deposit`, `Agreement`, `Member`, `Invitation`, `Notification`, `Employee`, `Attendance`, `ShareLink`, `Preset`, `AuditLog`, `Assistant`, `AssistantJob`, `AssistantRun`, `AssistantFeedback`, `SearchIndex`, `Dashboard`, `BillNote`, `NotBilled`, `YearClose`, `ReportRun`, `Account`, `PayPolicy`, `Holiday`, `SiteClosure`, `AttendanceRequest`, `SetupFile`, `SetupStock`

Each entity has its own API file in `src/api/` that injects endpoints via `baseApi.injectEndpoints()`. Follow the pattern in `partyApi.ts` when creating new ones.

**Feature-specific API notes** live in the feature docs: dashboard (`dashboard.md`; response keys are optional per role), party stock + credit score sections (`dashboard.md`, `party-credit-score-ui.md`), payments in/out (`receivable` vs `payable` "Paid out"; backend `opening-balances-and-outstanding.md`), purchases (`purchaseApi.ts`; a save changes stock, the supplier's account and the dashboard, rules in backend `opening-balances-and-outstanding.md`), security deposits (`security-deposits-ui.md`; a payment with `depositId` is changed only from the party's deposits).

**Stock counts:** every "pieces with a party" number comes from the backend's party-stock rules. Never recompute it in the UI; negative counts are real data errors and are shown (`stockTone`, `NegativeStockNotice`).

**URL pattern for business-scoped resources:** `/businesses/${businessId}/entities`

**Lists:** whole-list queries use `queryFn` + `fetchAllPages` (`src/api/fetchAllPages.ts`) so they load every backend page (the backend caps `pageSize` at 100). Challans and bills also have server-paged `getChallansPage`/`getBillsPage` (`{ rows, total }`, filters + `search` sent as params via `listParams`) used by their list pages. Tables that open a record pass `DataTable rowLink`, which carries Prev/Next state (`src/utils/recordNav.ts`) to the detail page (`DetailPageShell recordNoun` → `RecordPager`); server-paged tables also pass `pagination.navSource`.

**Critical:** When adding a new entity API, you MUST add its tag type to the `tagTypes` array in `baseApi.ts`. Missing tags cause stale data after mutations (cache won't invalidate).

## Auth Flow

1. On app load, `App.tsx` useEffect calls `supabase.auth.getSession()` to hydrate session
2. If session exists, dispatches `setCredentials` with token and syncs with backend via `POST /auth/sync`
3. `authSlice` (`src/store/authSlice.ts`) stores token + user in Redux and persists to `localStorage`
4. `baseApi.ts` prepareHeaders gets fresh Supabase token before every API call
5. On 401 response, `baseQueryWithReauth` dispatches `auth/logout`
6. `supabase.auth.onAuthStateChange` listens for sign-in, token refresh, and sign-out events

**Google One Tap (from the landing page):** billpromax.com shows One Tap and sends the ID token to `/auth/one-tap#credential=…`; the raw nonce travels in the `bpm_onetap_nonce` cookie on `.billpromax.com` (never the URL, so a link from another site can't sign someone into a different account). `OneTapPage` reads both once, clears them, calls `signInWithGoogleIdToken` (`supabase.auth.signInWithIdToken`), then `onAuthStateChange` syncs as usual.

**Invitation flow:** `InvitationAcceptPage` stores invitation token in `localStorage` before OAuth redirect. After sign-in, `App.tsx` checks for stored token and redirects to `/invitations/:token`.

## Routing

Defined in `src/App.tsx`.

**Public routes** (no auth required):
- `/login`, `/register`, `/forgot-password`
- `/reset-password` — Where the reset email link ends up from any page (`lib/resetLink.ts`, called in `main.tsx` before the router starts): new password, or "This link no longer works". Sign-up links land on `/login?signup=1` instead
- `/invitations/:token` — Team invitation acceptance
- `/share/:token` — Public party portal (read-only)

**Protected routes** (wrapped in `<ProtectedRoute>` + `<Layout>`):
- `/` — Dashboard
- `/business` — Business settings (logo upload, owner only); `/business/new` — goes to `/setup?new=1`
- `/import/parties`, `/import/items` — import from Excel or CSV (owner, manager). Detail: `docs/features/import-ui.md`
- `/welcome/*`, `/setup/*` — first steps, full screen without `Layout`. `RequireBusiness` sends people without a business there. Detail: `docs/features/onboarding-ui.md`
- `/profile` — The signed-in user's photo, name, phone, password, theme, log out (`ProfilePage`, `api/profileApi.ts`; the user lives in `authSlice`)
- `/inventory`, `/inventory/:itemId`
- `/parties`, `/parties/:partyId`
- `/agreements`, `/agreements/:agreementId`
- `/quotations/new`, `/quotations/:id`, `/quotations/:id/edit` — Quotations (list is `/agreements?tab=quotations`; detail: `docs/features/quotations-ui.md`)
- `/challans`, `/challans/:challanId`
- `/bills`, `/bills/:billId`
- `/bill-notes`, `/bill-notes/:noteId` — Credit/debit notes (list searches in the browser over `getAllBillNotes`; the endpoint has no text search)
- `/transactions`, `/transactions/:paymentId` — Transactions (payments; `/payments` redirects). Kinds, accounts: `docs/features/transactions-ui.md`
- `/purchases`, `/purchases/:purchaseId` — Supplier bills (`PurchasesPage`, nav "Purchases"); also a tab on a supplier's party page
- `/team` — Team members & invitations
- `/attendance` — Team attendance for a day (owner/manager; `?date=`, `?employee=`, `?tab=requests`). Detail: `docs/features/attendance-ui.md`
- `/my-attendance` — The user's own month and attendance requests (any login linked to an employee; the `employee` role's home)
- `/year-close` — Year close status per site (`YearClosePage`, nav "Year close" in the Business group)
- `/assistant-feedback` — What users of every business said about the assistant (`user.platformAdmin` only, nav `platformOnly`)
- `/reports`, `/reports/:type` — Reports catalog + history, one report (`ReportsPage`, `ReportPage`, nav "Reports" in the Business group)

**Sections** defined in `src/components/shell/navConfig.ts` (`navGroups`: optional group label + items with `path`, `label`, `icon`, count; other roles' menus in `ROLE_MENUS`); read through `shell/useNavGroups.ts` (drops pages the role may not open and `linkedOnly` items for a login not linked to an employee; the `employee` role sees only `linkedOnly` items) by the desktop sidebar and the phone Menu (Home on phones shows quick actions from `createActions.ts` instead).

## Component Patterns

### Forms
- Located in `src/components/forms/`
- Use React Hook Form with Zod resolver for validation
- Each form has a `.tsx` and optional `.module.css`
- Forms: `PartyForm`, `InventoryForm`, `AgreementForm`, `ChallanForm`, `BillForm`, `BulkBillForm`, `PaymentForm`, `PurchaseForm`, `DepositForm`, `BillNoteForm` (note reason + manual line editor with tax preview from the bill's rates), `PayPolicyForm` (pay rules per kind of employee; `docs/features/attendance-ui.md`)

### Shared Components
- `src/components/ui/` — the design-system kit (import from `components/ui`; list and props in `src/components/ui/README.md`): `Button`, `IconButton`, `Icon`, `Brand`, `GoogleIcon`, `Avatar`, `Dot`, `NotAdded`, `NavCount`, `TextLink`, `Notice`, `Card`, `StatCard`, `Meter`, `MeterLegend`, `MeterList`, `ChartCard`, `ScrollArea`, `CoinLoader`/`CoinProgress`/`CoinChart`/`CoinMark`, `PageHeader`, `EmptyState`, `StatusChip` (+ `status.ts`), `DocNumber`, `DataTable` (opt-in `selection`), `BulkActionBar`, `Table`/`THead`/`TBody`/`Tr`/`Th`/`Td`, `Pagination`, `SegmentedControl`, `Field`/`Input`/`Select`/`Textarea`/`Checkbox`/`Fieldset`, `SearchInput`, `FilterBar`, `ListToolbar`, `ActionList`, `ActionTiles`, `SkeletonRows`, `Menu`/`MenuItem`/`MenuLabel`/`MenuDivider`, `RowActions`, `Modal` (`footer`), `FormDialog`, `FormErrorSummary`, `SummaryStrip`, `ActionMenu`, `BottomSheet`, `PhoneActionBar`, `CreateButton` (`PageHeader create`), `ToastProvider`/`useToast`, `Tabs`/`TabPanel`, `Spinner`, `ErrorMessage`
- `Layout.tsx` — App shell: desktop sidebar + header; on phones the `src/components/shell/` shell (top bar, bottom bar, `?panel=` sheets and panels via `usePhonePanel`). Detail: `docs/features/mobile-shell.md`
- `ListPage.tsx` — the frame of every list page (tabs, Overview, figures, tools); with `ListToolbar` and `DataTable mobile`. Rules: `docs/features/list-pages-ui.md`
- `ProtectedRoute.tsx` — Auth guard, redirects to `/login` if unauthenticated; shows `AppLoading` (the big rolling logo) until the session is known
- `DetailPageShell.tsx` — `DetailPageShell`, `DetailSection`, `DetailField` (detail page layout, built on the kit). Every page uses `summary` + `actions` (primary / Edit / More; phones: bottom bar + action tiles) + `locked`, and edits through `FormDialog` (no inline editing); rules and per-page structure in `docs/features/detail-pages-ui.md`
- Back navigation: `BackLink` / `useBack` (`src/navigation/`) go to the previous screen, else up to the parent; after a delete or form save call `back()`, never `navigate('/list')`. Detail: `docs/features/navigation.md`
- `RecordPager.tsx` — Prev/Next (and `[`/`]`) through the table a record was opened from (rendered by `DetailPageShell recordNoun`)
- `WorkingPill.tsx` — "Saving…" / "Preparing file…" pill for any request the user started that no busy button is showing (reads the RTK Query store; quiet requests are listed in the file)
- `NotificationBell.tsx` — In-app notification dropdown
- `DocumentNumberBadge.tsx` — Styled document number display
- `ShareLinkManager.tsx` — Share link CRUD (embedded in PartyDetailPage)
- `ChangeHistoryTable.tsx` — Shared Jira-style audit history table (used in all detail pages)
- Charts (`src/components/charts/*`, Recharts) are imported only via `React.lazy` so Recharts stays out of the main bundle; colours come from tokens via `useChartTheme`. `ScrollBarChart` = one fixed-width vertical bar per row that scrolls sideways (kit `ScrollArea`) with a fixed y-axis (party stock).
- Formatters: `formatMoney`, `formatDate`, `formatDateTime`, `formatMonth`, `formatMoneyCompact`, `formatCountCompact` in `src/utils/format.ts`

### Reports and statement previews
- Detail: `docs/features/reports.md`. Every report (party statements included) runs through `api/reportApi.ts` (`/businesses/:id/reports/...`, tag `ReportRun`), `src/reports/registry.ts` (fields + preview per type), `components/reports/ReportRunner` (filters, Preview, PDF, CSV) and `ReportHistory` (Generate again, one-click PDF). Pages: `/reports`, `/reports/:type` (filters live in the URL; `run=1` previews on open); the party "Statements & share links" tab uses the same runner locked to the party.
- Statement previews are in `src/components/statements/`: `StatementPreview.tsx` (base), `LedgerPreview.tsx`, `BillsPreview.tsx` (adds Notes + Effective columns when a bill has notes), `ItemsPreview.tsx`, `AgingPreview.tsx`

## Styling Rules

**Before building or restyling ANY component, invoke the `frontend-design` skill** (`.claude/skills/frontend-design/`). It documents the design system: the friendly green and yellow look (light and dark), the exact CSS tokens, the `src/components/ui/` kit with its props, and the page, form, copy and mobile rules.

**MANDATORY: Never use inline `style={}` attributes in JSX.**

- Use the `src/components/ui/` kit for every pattern it covers; never restyle it or override its classes from a page.
- Page styles: CSS modules (`.module.css`), layout only (grid/flex/gap/margins/widths using `--space-*`). `import styles from './Component.module.css'`; `className={styles.myClass}`.
- Design tokens live in `:root` of `src/globals.css`. **Never hardcode colors/fonts/radii/shadows**; always use `var(--…)` tokens.
- There are no legacy global classes (`.btn`, `.card`, `.data-table`, `.status-*`, `.form-group`, `.link-accent`, `.text-empty` are gone); everything comes from the kit.
- **Strict token check:** `npm run lint` runs ESLint and then `node scripts/check-design-tokens.mjs --strict`; any finding (literal colour, non-token font or shadow, literal border-radius, inline `style={`) fails lint. Only `GoogleIcon.tsx` is allowlisted, and `globals.css` (it defines the tokens) is excluded; the kit (`src/components/ui/**`) is scanned like all other source.
- If you encounter existing inline styles, refactor them into CSS module classes

## Roles

Every role has its own menu, Home and buttons. Anything that changes data, or shows money, asks `useAccess()` (button, shortcut, `?new=` and empty list alike); a new page needs a rule in `src/access/pages.ts`. `src/access/permissions.ts` mirrors the backend's `middleware/rbac.ts`: change both. Detail: `docs/features/roles-ui.md`.

## WebSocket Integration

- `WebSocketContext` in `src/context/WebSocketContext.tsx` — Provides Socket.IO connection
- `WebSocketProvider` wraps the `Layout` component
- `useWebSocket` hook in `src/hooks/useWebSocket.ts` — Subscribe to events
- `useBillGenerationProgress` in `src/hooks/useBillGenerationProgress.ts` — Track bulk bill generation progress via WebSocket

## Custom Hooks

| Hook | File | Purpose |
|------|------|---------|
| `useAuth` | `src/hooks/useAuth.ts` | Auth state, login, logout, user info |
| `useCurrentBusiness` | `src/hooks/useCurrentBusiness.ts` | Active business selection and switching |
| `useWebSocket` | `src/hooks/useWebSocket.ts` | Socket.IO event subscription |
| `useBillGenerationProgress` | `src/hooks/useBillGenerationProgress.ts` | Real-time bill generation tracking |
| `useHotkey` | `src/hooks/useHotkey.ts` | Keyboard shortcut binding |
| `useRangePreset` | `src/hooks/useRangePreset.ts` | Selected chart range preset, remembered per chart id in localStorage |
| `usePlatform` | `src/hooks/usePlatform.ts` | OS detection (macOS vs others) |
| `useOnlineStatus` | `src/hooks/useOnlineStatus.ts` | Network on/off (offline banner) |
| `useInstallPrompt` | `src/hooks/useInstallPrompt.ts` | "Install app" mode: browser prompt / iPhone hint / none |
| `useNewParam` | `src/hooks/useNewParam.ts` | Open a create form from `?new=` once (home-screen shortcuts, phone + sheet) |
| `usePhonePanel` | `src/components/shell/usePhonePanel.ts` | Phone overlays tied to `?panel=`: `open`/`close`/`toggle`/`goFromPanel` |
| `useKeyboardFrame` | `src/hooks/useKeyboardFrame.ts` | Space left above the phone keyboard (`body[data-keyboard]`, `--visible-*`) |
| `useAccess` | `src/access/AccessContext.ts` | What the signed-in role may see and do: `can(action, resource)`, `seesMoney`, `manages`, `isOwner` |
| `useMyMembership` | `src/hooks/useMyMembership.ts` | The user's role here and linked employee (`GET /members/me`) |

**Installable app (PWA):** `vite-plugin-pwa`, prompt mode. Never cache API/Supabase/Socket requests and never auto-reload; updates go through the Reload bar. Detail: `docs/features/pwa.md`.

## Bill Integrity, Notes, Year Close, Bulk Actions

Detail: `docs/features/bill-integrity-ui.md`, `change-gate-ui.md`, `notes-ui.md`, `year-close-ui.md`, `bulk-actions.md`. Binding rules:

- Issued bills (status not `draft`/`cancelled`) are frozen in the UI and corrected only by credit/debit notes. Any bill amount or balance shown goes through `utils/billMoney.ts` (`effectiveAmount`, `balanceDue`, `signedMoney`).
- Receipts pay dues automatically (old balance, then oldest bills; `docs/features/payment-allocation-ui.md`). Paid/partial is never set by hand: status changes are draft → sent / cancelled only, and a payment from a bill page sends `billId`.
- Issuing goes through `useBillIssueGate`. Every challan/agreement mutation the backend gates goes through `useChangeGate`, its endpoint using `withGate` + `gatedTags` (so dry runs invalidate nothing; lists include `'BillNote'`).
- Read error codes with `getApiError` / `hasApiErrorCode` (`src/utils/apiError.ts`), never by string-matching messages.
- FY math only through `src/utils/financialYear.ts` (IST dates stored as UTC midnight; `effectiveEndDate` mirrors the backend). Never use local-time FY math.
- File downloads (all PDFs): `queryFn` + `downloadFile` (`src/api/downloadFile.ts`); no Blob ever enters the store.
- A new list with bulk actions: `useBulkSelection` + kit `BulkActionBar` + `useBulkOutcome` + `runBulk` (`src/components/bulk/`). Confirms use kit `Modal`/dialogs, never `confirm`/`alert`.
- Business settings PATCH sends only the changed setting.

## Adding a New Entity

1. Add TypeScript types to `src/types/index.ts`
2. Create `src/api/newEntityApi.ts` — inject endpoints into `baseApi` (follow `partyApi.ts` pattern)
3. Add tag type string to `tagTypes` array in `src/api/baseApi.ts`
4. Create form: `src/components/forms/NewEntityForm.tsx` + `NewEntityForm.module.css`
5. Create list page: `src/pages/NewEntitiesPage.tsx` + `NewEntitiesPage.module.css`
6. Create detail page: `src/pages/NewEntityDetailPage.tsx` + `NewEntityDetailPage.module.css`
7. Add routes in `src/App.tsx`:
   - List: `<Route path="newentities" element={<NewEntitiesPage />} />`
   - Detail: `<Route path="newentities/:entityId" element={<NewEntityDetailPage />} />`
8. Add the section in `src/components/shell/navConfig.ts` — an item (with an `Icon` name) in the right `navGroups` group (sidebar, phone Menu); a create action also goes in `shell/createActions.ts` with `useNewParam` on its page
9. Only if it is a major architecture change: add `docs/features/<feature>.md` and its line in `docs/features/README.md`

## Regression Risks

- **Missing tag type in `baseApi.ts`**: RTK Query cache won't invalidate after mutations. Symptom: stale data, user has to refresh.
- **Type changes in `types/index.ts`**: TypeScript catches most issues, but optional-to-required field changes can cause runtime errors in components that don't handle `undefined`.
- **Route path changes in `App.tsx`**: Any `<Link to="...">`, `navigate()`, or `useParams()` referencing old paths will break. Search the codebase for the old path.
- **Removing RTK Query hooks**: Hooks are used across multiple pages. Search for the hook name before removing.
- **Supabase config changes**: Breaks auth entirely. Test login flow (email + Google OAuth) after any auth-related change.
- **`authSlice` action changes**: `App.tsx`, `baseApi.ts`, `useAuth.ts`, and `ProtectedRoute.tsx` all depend on auth state shape.
- **Browser headers (`vercel.json`)**: The `Content-Security-Policy` lists every address the app may load from. A new outside font, script, image host or API needs an entry, or it is blocked on the live site only (`npm run dev` sends no such header). `src/lib/securityHeaders.test.ts` fails when the inline script of `index.html` changes; put its new hash in the policy.
- **Layout.tsx changes**: Affects every protected page (sidebar, header, business switcher, notification bell).

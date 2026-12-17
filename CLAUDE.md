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

**Tag types:** `Business`, `Party`, `Inventory`, `Challan`, `Bill`, `Payment`, `Agreement`, `Member`, `Invitation`, `Notification`, `Employee`, `Attendance`, `ShareLink`, `Preset`, `AuditLog`, `Assistant`, `AssistantJob`, `SearchIndex`, `Dashboard`, `BillNote`, `YearClose`, `ReportRun`

Each entity has its own API file in `src/api/` that injects endpoints via `baseApi.injectEndpoints()`. Follow the pattern in `partyApi.ts` when creating new ones.

**Dashboard:** `src/api/dashboardApi.ts` has `nav-counts` (sidebar counts), `summary` and `series` queries; keys are absent from the response when the role can't read them, so the UI must treat each as optional. The `Dashboard` tag is invalidated by bill/payment/challan/inventory/party/agreement/note mutations and by `useSearchIndexSync`. Detail: `docs/features/dashboard.md`.

**Party stock:** `partyApi.getPartyStock` (`GET /businesses/:id/parties/:partyId/stock`, rows `PartyStockRow`: on site now + damaged/lost last 12 months) powers the "Stock on site" section of the party Overview tab (`pages/party/PartyStockSection.tsx`). It provides `Party`/`Challan`/`Inventory` tags so challan mutations refresh it; a 403 hides the section.

**Party credit score:** `partyApi.getPartyCreditScore` (`GET /businesses/:id/parties/:partyId/credit-score`) powers the "Credit score" section of the party Overview tab (`pages/party/PartyCreditScoreSection.tsx`); the backend computes everything, a 403 hides the section. Detail: `docs/features/party-credit-score-ui.md`.

**Stock counts:** every "pieces with a party" number (item statement, `getItemsWithParty`, share-link running items, party stock) comes from the backend's shared party-stock rules (`services/stock/partyStock.ts`: agreement opening stock on the site's start date + challans). Never recompute it in the UI. Negative counts are real data errors and are shown, coloured with `stockTone` and explained by `components/stock/NegativeStockNotice`.

**Payments in and out:** `receivable` = money received from a client; `payable` = money paid out to any party (a client refund or a supplier), labelled "Paid out" (`typeLabel` in `pages/payments/paymentsCsv.ts`; the portal reads "Paid by you" / "Paid to you"). The backend counts a payout (completed payable, no purchase) as adding to what the party owes, so outstanding views carry `paidOut` / `totalPaidOut` and the dashboard `paidOutThisMonth`. Party page: More → "Pay out". A payout never links to a bill. Detail: backend `docs/features/opening-balances-and-outstanding.md`.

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
- `/invitations/:token` — Team invitation acceptance
- `/share/:token` — Public party portal (read-only)

**Protected routes** (wrapped in `<ProtectedRoute>` + `<Layout>`):
- `/` — Dashboard
- `/business` — Business settings
- `/inventory`, `/inventory/:itemId`
- `/parties`, `/parties/:partyId`
- `/agreements`, `/agreements/:agreementId`
- `/quotations/new`, `/quotations/:id`, `/quotations/:id/edit` — Quotations (list is `/agreements?tab=quotations`; detail: `docs/features/quotations-ui.md`)
- `/challans`, `/challans/:challanId`
- `/bills`, `/bills/:billId`
- `/bill-notes`, `/bill-notes/:noteId` — Credit/debit notes (list searches in the browser over `getAllBillNotes`; the endpoint has no text search)
- `/payments`, `/payments/:paymentId`
- `/team` — Team members & invitations
- `/year-close` — Year close status per site (`YearClosePage`, nav "Year close" in the Business group)
- `/reports`, `/reports/:type` — Reports catalog + history, one report (`ReportsPage`, `ReportPage`, nav "Reports" in the Business group)

**Sidebar navigation** defined in `Layout.tsx` (`navGroups` array near the top: optional group label + items with `path`, `label`, `icon`).

## Component Patterns

### Forms
- Located in `src/components/forms/`
- Use React Hook Form with Zod resolver for validation
- Each form has a `.tsx` and optional `.module.css`
- Forms: `BusinessForm`, `PartyForm`, `InventoryForm`, `AgreementForm`, `ChallanForm`, `BillForm`, `BulkBillForm`, `PaymentForm`, `BillNoteForm` (note reason + manual line editor with tax preview from the bill's rates)

### Shared Components
- `src/components/ui/` — the design-system kit (import from `components/ui`; list and props in `src/components/ui/README.md`): `Button`, `IconButton`, `Icon`, `Brand`, `GoogleIcon`, `Avatar`, `Dot`, `NotAdded`, `NavCount`, `TextLink`, `Notice`, `Card`, `StatCard`, `Meter`, `MeterLegend`, `MeterList`, `ChartCard`, `ScrollArea`, `ProgressBar`, `PageHeader`, `EmptyState`, `StatusChip` (+ `status.ts`), `DocNumber`, `DataTable` (opt-in `selection`), `BulkActionBar`, `Table`/`THead`/`TBody`/`Tr`/`Th`/`Td`, `Pagination`, `SegmentedControl`, `Field`/`Input`/`Select`/`Textarea`/`Checkbox`/`Fieldset`, `SearchInput`, `FilterBar`, `Menu`/`MenuItem`/`MenuLabel`/`MenuDivider`, `RowActions`, `Modal` (`footer`), `FormDialog`, `FormErrorSummary`, `SummaryStrip`, `ActionMenu`, `BottomSheet`, `PhoneActionBar`, `ToastProvider`/`useToast`, `Tabs`/`TabPanel`, `Spinner`, `ErrorMessage`
- `Layout.tsx` — App shell with sidebar + header + business switcher
- `ProtectedRoute.tsx` — Auth guard, redirects to `/login` if unauthenticated
- `DetailPageShell.tsx` — `DetailPageShell`, `DetailSection`, `DetailField` (detail page layout, built on the kit). Every page uses `summary` + `actions` (primary / Edit / More; phone bottom bar) + `locked`, and edits through `FormDialog` (no inline editing); rules and per-page structure in `docs/features/detail-pages-ui.md`
- `RecordPager.tsx` — Prev/Next (and `[`/`]`) through the table a record was opened from (rendered by `DetailPageShell recordNoun`)
- `NotificationBell.tsx` — In-app notification dropdown
- `DocumentNumberBadge.tsx` — Styled document number display
- `ShareLinkManager.tsx` — Share link CRUD (embedded in PartyDetailPage)
- `ChangeHistoryTable.tsx` — Shared Jira-style audit history table (used in all detail pages)
- Charts (`src/components/charts/*`, Recharts) are imported only via `React.lazy` so Recharts stays out of the main bundle; colours come from tokens via `useChartTheme`. `ScrollBarChart` = one fixed-width vertical bar per row that scrolls sideways (kit `ScrollArea`) with a fixed y-axis (dashboard stock, outstanding by party).
- Formatters: `formatMoney`, `formatDate`, `formatDateTime`, `formatMonth`, `formatMoneyCompact`, `formatCountCompact` in `src/utils/format.ts`

### Reports and statement previews
- Detail: `docs/features/reports.md`. Every report (party statements included) runs through `api/reportApi.ts` (`/businesses/:id/reports/...`, tag `ReportRun`), `src/reports/registry.ts` (fields + preview per type), `components/reports/ReportRunner` (filters, Preview, PDF, CSV) and `ReportHistory` (Generate again, one-click PDF). Pages: `/reports`, `/reports/:type` (filters live in the URL; `run=1` previews on open); the party "Statements & share links" tab uses the same runner locked to the party.
- Statement previews are in `src/components/statements/`: `StatementPreview.tsx` (base), `LedgerPreview.tsx`, `BillsPreview.tsx` (adds Notes + Effective columns when a bill has notes), `ItemsPreview.tsx`, `AgingPreview.tsx`

## Styling Rules

**Before building or restyling ANY component, invoke the `frontend-design` skill** (`.claude/skills/frontend-design/`). It documents the design system: the "calm workspace" look, the exact CSS tokens, the `src/components/ui/` kit with its props, and the page, form, copy and mobile rules.

**MANDATORY: Never use inline `style={}` attributes in JSX.**

- Use the `src/components/ui/` kit for every pattern it covers; never restyle it or override its classes from a page.
- Page styles: CSS modules (`.module.css`), layout only (grid/flex/gap/margins/widths using `--space-*`). `import styles from './Component.module.css'`; `className={styles.myClass}`.
- Design tokens live in `:root` of `src/globals.css`. **Never hardcode colors/fonts/radii/shadows**; always use `var(--…)` tokens.
- There are no legacy global classes (`.btn`, `.card`, `.data-table`, `.status-*`, `.form-group`, `.link-accent`, `.text-empty` are gone); everything comes from the kit.
- **Strict token check:** `npm run lint` runs ESLint and then `node scripts/check-design-tokens.mjs --strict`; any finding (literal colour, non-token font or shadow, literal border-radius, inline `style={`) fails lint. Only `GoogleIcon.tsx` is allowlisted, and `globals.css` (it defines the tokens) is excluded; the kit (`src/components/ui/**`) is scanned like all other source.
- If you encounter existing inline styles, refactor them into CSS module classes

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
| `useNewParam` | `src/hooks/useNewParam.ts` | Open a create form from `?new=` once (home-screen shortcuts) |

**Installable app (PWA):** `vite-plugin-pwa`, prompt mode. Never cache API/Supabase/Socket requests and never auto-reload; updates go through the Reload bar. Detail: `docs/features/pwa.md`.

## Bill Integrity

Detail: `docs/features/bill-integrity-ui.md`, `docs/features/change-gate-ui.md`.

- Issued bills (status not `draft`/`cancelled`) are frozen in the UI: no delete / regenerate / refresh.
- Drafts show "Out of date" (from `bill.drift`) with Refresh (`useRefreshBillMutation`); issued bills show their draft auto note ("Draft debit note +₹X" / "Draft credit note -₹X" + Review, from `getAllBillNotes({ billId })`), or the legacy "Pending adjustment" card while `bill.pendingAdjustment` has no draft note yet; `negativeStock` renders a notice (`components/BillIntegrity.tsx`: `BillIntegrityNotices`, `NegativeStockList`).
- Issued bills have a "Notes" tab and "New credit note" / "New debit note" under More (`BillNoteForm mode="create"`, credit can send `fullValue`). Money uses `utils/billMoney.ts`: `effectiveAmount` (total + `notesTotal`) and `balanceDue` everywhere a bill's due amount shows (bill page, bills list, payment form).
- Issuing goes through `useBillIssueGate` (`hooks/useBillIssueGate.tsx`): blocks out-of-date drafts, confirms negative stock and retries with `acknowledgeNegative`. Optional `onError` replaces its `alert` fallback.
- Bills table (`pages/BillsPage.tsx`): row menu shows only allowed moves (`pages/bills/useBillRowActions.tsx`: draft → Mark as sent / Cancel bill / Delete; cancelled → Delete; issued → PDF only). Multi-select bulk actions (`pages/bills/useBillBulkActions.tsx`): Mark as sent, Send to client, Download PDFs, Delete over the single-bill endpoints via `runBulk`; ineligible bills and failures are listed as skipped in a "Done" dialog and stay selected; one combined negative-stock dialog retries with `acknowledgeNegative`. Selection clears on page/filter/search/business change. Confirms use kit `Modal`, never `confirm`/`alert`.
- Shared bulk plumbing for every list page (`src/components/bulk/`, import from `components/bulk`): `useBulkSelection` (selection set, `resetKey` clearing, `DataTable selection` prop, phone-only select-all button), `BulkResultDialog` (the "Done" dialog with skip reasons), `BulkConfirmDialog` / `useConfirm` / `MessageDialog`, `useInFlightGuard` (useRef guard against double runs), `useBulkOutcome` (running flag + in-flight guard + `finish` (skips in run order) + the "Done" dialog + `runDownloads`, PDFs two at a time), `bulkRun.ts` (`plural`, `splitResults`, `downloadPdfs`), `useBulkDelete` + `ExportCsvButton` (parties, inventory). Non-draft skips read `cancelled` / `already sent|confirmed|issued`; bulk-downloaded draft notes are `note-draft-<billNumber>.pdf`. CSV export: `src/utils/csv.ts` (`toCsv`, `csvDate`, `csvFileName`, `downloadCsv`; money as plain numbers). Used by Bills, Challans, Notes, Payments (export only: no delete endpoint), Parties and Inventory. Rule: a new list with bulk actions → `useBulkSelection` + kit `BulkActionBar` + `useBulkOutcome` + `runBulk`; on a client-paged table hold the page (`useListPage`, `DataTable page`/`onPageChange`), give `useBulkSelection` only the visible page's rows and put the page in `resetKey`.
- Challan/agreement mutations the backend gates must be called through `useChangeGate` (`hooks/useChangeGate.tsx`): dry-run preview -> `ChangeImpactDialog` (`components/billing/`; plain-language copy, each bill row opens `BillPreviewPanel` beside it in a `size="wide"` Modal, replacing the body on phones) -> reason / `confirmNegative`. Body/params built by `withGate` in `api/changeGate.ts`.
- Gated mutations use `gatedTags` for `invalidatesTags` so dry runs invalidate nothing. Their lists include `'BillNote'` (the drift pass re-derives auto notes on a real write).
- Read error codes with `getApiError` / `hasApiErrorCode` (`src/utils/apiError.ts`), never by string-matching messages.
- Rule: a new gated backend mutation needs its frontend call site wrapped in `useChangeGate` (and its endpoint using `withGate` + `gatedTags`).

## Credit/Debit Notes

Detail: `docs/features/notes-ui.md`.

- Issued bills are corrected only by notes (`BillNote`: `credit`/`debit`, `auto`/`manual`, `draft` → `issued` | `cancelled`; issued notes are frozen).
- API: `src/api/billNoteApi.ts` (`getBillNotes` paged, `getAllBillNotes` whole list by `partyId`/`billId`/status/type/source, get/create/update/issue/cancel/send, `downloadBillNotePdf`). Portal: `shareLinkApi.getPortalNotes` (issued only) + `downloadPortalNotePdf`.
- Pages: `/bill-notes` (`BillNotesPage`), `/bill-notes/:noteId` (`BillNoteDetailPage`); a "Notes" tab on the bill page (issued bills) and the "Bills & notes" tab on the party page; the portal's Bills tab lists issued notes with a PDF per row. Every notes table is `components/billing/BillNotesTable` (`showBill`, `partyName` toggle columns), never a copy.
- `BillNoteForm` (`components/forms/`): reason + manual line editor, tax preview from the bill's own rates (`manualNoteTotals`). An edit sends `lines` only when they changed. Auto drafts and full-value credits (`note.fullValue`, `amountsFixed`) edit only the reason; the backend 400s `lines` on a full-value draft.
- Money: `utils/billMoney.ts` `effectiveAmount` (total + `notesTotal`), `balanceDue`, `signedMoney`, `noteSign`. Every note amount and bill notes total is shown with `signedMoney` (+ debit, − credit; a note's discount reads as −). Any bill amount or balance shown (bill page, bills list, party bills tab, payment form, portal) goes through them. Labels and the PDF name (`noteFileName`) live in `utils/billNoteLabels.ts`.
- File downloads (all PDFs): `queryFn` + `downloadFile(url, fileName, baseQuery)` (`src/api/downloadFile.ts`, saves via `utils/download.ts` `saveBlob`); data is `null`, so no Blob ever enters the store. Callers pass `fileName` to the lazy trigger.

## Year Close

Detail: `docs/features/year-close-ui.md`.

- A financial year (1 Apr – 31 Mar, label `2025-26`) closes for a site once today (IST) is after 31 March and the site's bill ending on its last billable day is issued. Derived by the backend on every request, never stored. After that nothing dated on or before `lockedThrough` can change on that site, for anyone.
- FY helpers: `src/utils/financialYear.ts` (`fyOf`, `fyEnd`, `fyHasEnded`, `recentFys`, `isOnOrBeforeDay`, `closedYearMessage`, credit-note deadline helpers). Calendar days are IST dates stored as UTC midnight; never use local-time FY math.
- API: `src/api/yearCloseApi.ts` (`getYearStatus` per FY, `getSiteClosedThrough` per site; tag `YearClose`, invalidated by bill, payment and business mutations). `hooks/useSiteLock.ts` wraps the site query.
- Locks: challan and agreement pages go read only when dated in a closed year; a 409 `YEAR_CLOSED` (or dry run `blocked: 'closedYear'`) shows the closed-year mode of `ChangeImpactDialog`.
- `/year-close` page: FY select (current FY + the five before it, default the previous FY, `recentFys(today)[1]`), one row per site: party, site, last billable day, Closed / Locked / Open / Running chip, closing bill link; a row with `lockedByLaterYear` reads "Locked by FY <later> close"; other open rows of an ended FY say which bill closes the year.
- Agreement ends: `effectiveEndDate` (`utils/financialYear.ts`) mirrors the backend: an end date counts only once the agreement is closed (`nextAgreementId` set or status ≠ active). Lock math for extend/resume/end edits uses it.
- Credit-note deadline: `business.settings.creditNoteDeadline` (`MM-DD`, default `11-30`), edited on `/business` and validated by `creditNoteDeadlineSchema` (same regex and non-leap calendar check as the backend). Once today (IST) is past `<FY end year>-MM-DD` for a bill's FY (FY of `billingPeriod.end`), the bill page disables "New credit note" and the note page disables Issue on a credit note, each with the same notice (`isPastCreditDeadline`, `creditDeadlineMessage`); debit notes have no limit. The server's 409 `CREDIT_NOTE_DEADLINE_PASSED` is shown as its message on create and issue.
- Business settings PATCH sends only the changed setting (the backend merges it into the stored settings).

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
8. Add sidebar link in `src/components/Layout.tsx` — add an item (with an `Icon` name) to the right group in the `navGroups` array
9. Add `docs/features/<feature>.md` and its line in `docs/features/README.md`

## Regression Risks

- **Missing tag type in `baseApi.ts`**: RTK Query cache won't invalidate after mutations. Symptom: stale data, user has to refresh.
- **Type changes in `types/index.ts`**: TypeScript catches most issues, but optional-to-required field changes can cause runtime errors in components that don't handle `undefined`.
- **Route path changes in `App.tsx`**: Any `<Link to="...">`, `navigate()`, or `useParams()` referencing old paths will break. Search the codebase for the old path.
- **Removing RTK Query hooks**: Hooks are used across multiple pages. Search for the hook name before removing.
- **Supabase config changes**: Breaks auth entirely. Test login flow (email + Google OAuth) after any auth-related change.
- **`authSlice` action changes**: `App.tsx`, `baseApi.ts`, `useAuth.ts`, and `ProtectedRoute.tsx` all depend on auth state shape.
- **Layout.tsx changes**: Affects every protected page (sidebar, header, business switcher, notification bell).

# Back navigation

Back works like a native app: it returns to the screen the user came from, one screen at a
time, and opens the parent page when there is nothing to go back to.

| Part | File | What it does |
|---|---|---|
| History | `src/navigation/navHistory.ts` | React Router keeps each entry's position in `history.state.idx`. `useRecordNavHistory` (in `Layout`) records the path of every entry; `PageHeader` records the title shown at each path (`useRecordPageTitle`). Both live in sessionStorage for the tab (titles: newest 200 paths). |
| Back | `useBack(fallback)` | `back()`: `navigate(-1)` when `idx > 0`, else `navigate(fallback, { replace: true })` (deep link, refresh, shared URL). Also gives `canGoBack` and `previous` (`{ path, title? }`). |
| Back control | `components/ui/BackLink.tsx` | Named after the previous screen (`navigation/previousLabel.ts`: its page title, else its section, `/` = Home), else `label`. Desktop: the link above the title, `href` = fallback. Phone shell: renders nothing; it hands `to`/`label` to the top bar's back button (`BackProvider` / `pageTitle.ts` `BackSettersContext`, around both shells). Chevron icon. |
| Default back (desktop) | `BackLink.tsx` `DefaultBackLink`, rendered by `PageHeader` | Every desktop screen but Home whose page has no `BackLink` (list pages): previous screen, else up one level. Only inside the app shell (`BackProvider`). |
| Phone back button | `components/shell/PhoneBackButton.tsx` | In the phone top bar on every screen but Home (`/`). Previous screen when there is one, else the page's `BackLink` fallback, else up one level (`parentPath`: `/parties` → Home). |
| Scroll | `navigation/useScrollRestoration.ts` | On the shell's `<main>`: a new page opens at the top; back restores the saved position, retrying for up to 60 frames while data renders, stopped by a touch or wheel. A change of query only (`?panel=`, tabs, filters) keeps the position. |
| Edge swipe | `navigation/EdgeSwipeBack.tsx` | iPhone/iPad home-screen app only (`needsEdgeSwipe`: iOS + standalone): a swipe from the left 24px goes back after 72px, with an arrow that follows the finger (`data-state` idle / pulling / ready). Safari and Android have their own gesture. Fallback = the parent path. |

Rules:
- After a delete or a form save, call `back()` from `useBack(listPath)`, never
  `navigate('/list')`: back must not land on a deleted record or a finished form (detail pages
  of purchases, transactions, inventory, challans, transfers, quotations; the quotation form).
- After creating a record from a form page, `navigate(detail, { replace: true })`.
- Prev/Next (`RecordPager`, or sliding the card on phones, [detail-pages-ui.md](detail-pages-ui.md)) replaces the entry, so back returns to the table.
- `?panel=` overlays push an entry (back closes them); `goFromPanel` replaces it.

# Mobile app shell (phones)

On phones (`PHONE_QUERY`, ≤768px) the app uses its own shell, modelled on everyday phone apps:
a slim top bar, a bottom bar that is always there, and full-screen panels and bottom sheets in
place of the sidebar drawer and header menus. Desktop is unchanged. Code: `src/components/shell/`.

## Parts

| Part | File | What it does |
|---|---|---|
| Shell switch | `Layout.tsx` | `phoneShell = isPhone && !embedded && !aiMode` → `PhoneTopBar` + `<main>` + `BottomNav` + `PhonePanels`; sets `body[data-phone-shell]` |
| Top bar | `PhoneTopBar.tsx` | Page title (from `PageHeader` via `pageTitle.ts`; `/` is always "Home"; else the section label) · business initials · bell · account |
| Bottom bar | `BottomNav.tsx` | Home (link) · Search · New · Assistant · Menu (toggle their panel). Stays visible and usable under the full-screen panels; only sheets cover it |
| Panel host | `PhonePanels.tsx` | Renders the panel named by `?panel=` |
| Sheets | `AccountSheets.tsx`, `CreateSheet.tsx` | Business (Settings, switch), Account (theme, install, log out), Notifications, Create new |
| Full-screen | `FullScreenPanel.tsx`, `MenuPanel.tsx`, `SearchPanel.tsx`; `assistant/PhoneAssistant.tsx` | Menu grid with counts, search page with recent searches, assistant chat |
| Tiles | `TileGrid.tsx` | Icon tiles for the + sheet, Menu and the Home `ShortcutRow` |
| FAB | `ui/Fab.tsx` via `PageHeader fab` | Floating + on list pages; `choices` opens a sheet (Challans: Delivery/Return; Team: Employee/Invite) |

Shared config: `navConfig.ts` (sections: sidebar, Menu, Home row; `sectionLabelFor`) and
`createActions.ts` (+ sheet tiles, each a `?new=` link; Employee only for owners/managers via
`useCanManageEmployees`).

## `?panel=` contract (`usePhonePanel`)

Values: `search | menu | new | assistant | business | profile | notifications`.

- `open(p)` pushes a history entry with the marker (state `panelPushed`); with a panel already
  open it replaces, so one close always returns to the page.
- `close()` goes back when we pushed the entry, else removes the marker in place (a link or reload
  that opened a panel never leaves the app).
- `goFromPanel(to)` replaces the panel entry, so back from the new page returns to the page that
  was under the panel, not to the panel. Every navigation out of a panel uses it.
- The page under a panel stays mounted (scroll, filters, typed search kept). Desktop ignores the
  marker.

## Create intent (`?new=`)

`useNewParam` (also used by the PWA home-screen shortcuts, see `pwa.md`) runs the page's create
handler once and strips the param: Inventory `item`, Parties `party`, Challans `delivery`/`return`,
Bills `bill`, Payments `payment`/`1`, Purchases `purchase`, Team `employee`/`invite` (Team waits for the member list so
the role check is known).

## Bottom offsets

`--phone-nav-height` (56px + safe area, set on `body[data-phone-shell]`) is read by
the full-screen panels and `PhoneAssistant` (they end above the bottom bar, which owns the bottom
safe area), `PhoneActionBar` (detail pages: stacked directly above the bottom bar), `Fab` and toasts. On list
pages `PageHeader fab` replaces the `PhoneActionBar` for `primary`.

## On-screen keyboard (assistant, Search)

iOS does not resize the page for the keyboard: it covers the bottom and slides the page up, taking
the top bar off screen. `useKeyboardFrame(active)` (`src/hooks`) reads `visualViewport` and, while the
keyboard is open, sets `body[data-keyboard]`, `--visible-top` and `--visible-height`, and stops the
page from being dragged (lists still scroll). `PhoneAssistant` and `FullScreenPanel` fill that area and
cover the bottom bar, so the header, search box and message box stay put.

iOS opens the keyboard only for a field focused during the tap, so the Search tab calls
`holdKeyboard()` (`src/lib`): an invisible field takes the focus at once and `SearchPanel` hands it to
the search box when it mounts.

## AI-mode frame

The app inside AI mode's right panel is embedded and ~420px wide, so it matches `PHONE_QUERY` but
keeps the desktop shell with the hamburger drawer. Its header holds only the menu button: brand,
search, bell and account are in the parent header. That is the only place those phone-width desktop
styles still apply.

## Not yet (later phases)

Detail pages with back arrow + ⋮ in the top bar and a sticky primary; full-screen create/edit
forms with a sticky Save; phone-specific Home content; tablet layout.

## Tests

`Layout.phone.test.tsx` (shell, sheets, Menu, + sheet), `shell/*.test.tsx` (`usePhonePanel`,
`PageTitleContext`, `SearchPanel`, configs), `ui/Fab.test.tsx`, `PageHeader.test.tsx` (title
hand-off, fab), page tests for `?new=` and the Challans FAB, `DashboardPage.test.tsx` (shortcut row).

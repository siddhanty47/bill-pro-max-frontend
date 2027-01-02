# Mobile app shell (phones)

On phones (`PHONE_QUERY`, ≤768px) the app uses its own shell, modelled on everyday phone apps:
a slim top bar, a bottom bar that is always there, and full-screen panels and bottom sheets in
place of the sidebar drawer and header menus. Desktop is unchanged. Code: `src/components/shell/`.

## Parts

| Part | File | What it does |
|---|---|---|
| Shell switch | `Layout.tsx` | `phoneShell = isPhone && !embedded && !aiMode` → `PhoneTopBar` + `<main>` + `BottomNav` + `PhonePanels`; sets `body[data-phone-shell]` |
| Top bar | `PhoneTopBar.tsx` | Back chevron on every screen but Home (`PhoneBackButton`, `navigation.md`) · page title (from `PageHeader` via `pageTitle.ts`; `/` is always "Home"; else the section label) · the page's "New" button · bell. Home also has the business logo or initials (business sheet) and the user's photo or initials (Profile page); elsewhere both are in the Menu; a record or form (`/bills/42`) shows its name alone |
| Bottom bar | `BottomNav.tsx` | Home (link; our logo, rolls once when tapped) · Search · New · Assistant · Menu (toggle their panel). Stays visible and usable under the full-screen panels; only sheets cover it |
| Panel host | `PhonePanels.tsx` | Renders the panel named by `?panel=` |
| Sheets | `AccountSheets.tsx`, `CreateSheet.tsx` | Business (Settings, switch; opened from Home), Notifications, Create new |
| Full-screen | `FullScreenPanel.tsx`, `MenuPanel.tsx`, `SearchPanel.tsx`; `assistant/PhoneAssistant.tsx` | Menu: grouped list cards (`MenuList.tsx`), search page with recent searches, assistant chat |
| Tiles | `TileGrid.tsx` | Icon tiles for the + sheet and the Home quick actions |
| Menu list | `MenuList.tsx` | First a Profile card, so both can be checked from any page: who is signed in (photo, name, email; tap = the Profile page) and the open business (logo, name, your role, "Switch" when there is more than one; tap = the Business screen, `BusinessPanel.tsx`, which opens in the Menu's place: every business with a tick on the open one, Business settings, Add business; back returns to the Menu). Then one rounded card per `navGroups` group (`tint`: Dashboard accent, Yard teal, Paperwork blue, Business amber via `--tint-*` tokens), a row per section with its count in words (`menuCount`: "170 overdue", "4 to bill", "3 drafts", "999+"). Then a phone-only Settings card: Business settings (owner/manager, `/business`), Theme (`SegmentedControl`, Device / Light / Dark) and Log out. The Profile page (`/profile`) also has theme and log out |
| Business on Home | `BusinessSwitch.tsx` | `BusinessCard`: phones (shell only), naming the open business (`compact`: the slim row above the Home headline); tap = business sheet. `BusinessTitleMenu`: desktop, the dashboard title (`PageHeader titleContent`) is a menu: Settings, Add business, Switch business |
| New | `ui/CreateButton.tsx` via `PageHeader create` | "New" button in the top bar of list pages; `choices` opens a sheet (Challans: Delivery/Return; Team: Employee/Invite) |

Shared config: `navConfig.ts` (sections: sidebar, Menu; `sectionLabelFor`) and
`createActions.ts` (+ sheet tiles, each a `?new=` link and the permission it `needs`). Menu, tiles and
bottom bar follow the role: `roles-ui.md` (no Assistant for most roles, no New for a viewer).

## `?panel=` contract (`usePhonePanel`)

Values: `search | menu | businesses | new | assistant | business | notifications`. `businesses` opens over the Menu
(`openOver`), so closing it returns there; `closeAll` leaves both. Profile and
Business settings opened from the Menu keep it in history (`goDeeper`), so back returns to the Menu (or to
the Business screen); a section such as Bills replaces it, so back returns to the page underneath. Switching business while a record is
open goes Home (`useSwitchBusiness`): the record belongs to the other business.

Every header content scrolls behind is frosted glass (`--bg-header`, `--glass-blur`): the top bar, panels,
the assistant, dialogs and sheets. The scrolling area starts under it (padding or a sticky header).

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
safe area), `PhoneActionBar` (detail pages: stacked directly above the bottom bar) and toasts. On list
pages `PageHeader create` replaces the `PhoneActionBar` for `primary`.

## On-screen keyboard (assistant, Search)

iOS does not resize the page for the keyboard: it covers the bottom and slides the page up to the
field, taking the top bar along. `useKeyboardFrame(active, root)` (`src/hooks`) prevents the slide: it
focuses a tapped field itself, lifted off screen for a frame, so iOS has nothing to slide to. It then
sets `body[data-keyboard]` and `--visible-height` (from `visualViewport`), and `PhoneAssistant` /
`FullScreenPanel` animate their frame to that height: the header never moves and the bottom bar ends
up behind the keyboard. The keyboard's last height (localStorage `bpm.keyboardHeight`) lets the frame
move with the keyboard rather than after it. Never make the frame follow `offsetTop` live: it jitters
and can stick halfway. Only a slide that remains after settling sets `data-keyboard="panned"` +
`--visible-top`. While the keyboard is open the page can't be dragged (lists still scroll), and a
tapped button or link in the panel is clicked on `touchend`: left to iOS, the tap closes the keyboard
first, the button moves away and the tap is lost.

iOS opens the keyboard only for a field focused during the tap, so the Search tab calls
`holdKeyboard()` (`src/lib`): an invisible field takes the focus at once and `SearchPanel` hands it to
the search box when it mounts.

## AI-mode frame

The app inside AI mode's right panel is embedded and ~420px wide, so it matches `PHONE_QUERY` but
keeps the desktop shell with the hamburger drawer. Its header holds only the menu button: brand,
search, bell and account are in the parent header. That is the only place those phone-width desktop
styles still apply.

## Not yet (later phases)

Tablet layout.

## Tests

`Layout.phone.test.tsx` (shell, sheets, Menu, + sheet), `shell/*.test.tsx` (`usePhonePanel`,
`PageTitleContext`, `SearchPanel`, configs), `ui/CreateButton.test.tsx`, `PageHeader.test.tsx` (title
hand-off, create), page tests for `?new=` and the Challans choices, `DashboardPage.test.tsx` (shortcut row).

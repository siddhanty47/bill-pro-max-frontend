# Roles in the app

Each role gets the app for its own job: its menu, its Home and only the buttons it can use. What a
role may do and receive is decided by the server (backend `docs/features/roles.md`); the app only
keeps people from meeting things that are not for them.

| Role | Home | Menu, in order | New (+) |
|---|---|---|---|
| owner, manager | dashboard | everything (`navGroups`) | everything |
| accountant | dashboard; phone quick actions are Bill, Payment, Expense, Purchase | Money · Books · Look up | bill, payment, expense, purchase |
| viewer ("CA / Viewer") | GST desk (`pages/gst/GstDesk.tsx`): month, papers as Excel or PDF, purchases | GST and books · Look up | nothing (no + button) |
| staff | yard (`pages/yard/YardHome.tsx`): Delivery, Return, Transfer, Stock, drafts to confirm, latest challans | Challans, Inventory, Parties | delivery, return, transfer |
| employee | own attendance | My attendance | nothing |

Staff see no money: no rates, charges, dues, costs, agreements or reports. A party opens as
`pages/yard/YardPartyPage.tsx` (who to call, what is at each site, sites, latest challans), and the
challan and transfer forms have no amount fields; the server fills them in.

The assistant (tab, button, AI mode, first look around) is for owners and managers.

## How it works (`src/access/`)

- `permissions.ts` mirrors the backend's `middleware/rbac.ts`. Change both together.
- `AccessGate` (around the shell in `Layout.tsx`) reads `GET /members/me`; `useAccess()` gives
  `can(action, resource)`, `seesMoney`, `manages`, `isOwner`, `role`, `employeeId`. Until the
  server answers it uses the person's last known role here (`lastRole.ts`, per person and business).
- `pages.ts` `mayOpen(access, to)`: who may open which page. The menu, search results and `RoleOutlet`
  ask it. `RoleOutlet` stands in for `<Outlet />`: an old link to a page that is not for the role goes
  Home with a short message.
- `navConfig.ts` `ROLE_MENUS`, `createActions.ts` `needs`.

## Rules

- **Hide, don't disable**, what a role can never do. Disable with a reason only what is blocked right
  now (a closed year, an issued bill).
- A button that changes something asks `can(...)` with the permission of its route, and so do its
  shortcut, its `?new=` link and the button of the empty list.
- Downloads and CSV exports stay for everyone who can read the list.
- Don't ask the server for what the role may not read (`skip` with `seesMoney` or `can`).
- A new page needs a rule in `pages.ts`, and a place in `ROLE_MENUS` when other roles use it.

Tests: `src/test/role.ts` `actAs('staff')` sets the role for `renderWithProviders` (owner otherwise);
tests of the whole shell mock `members/me`. `src/access/rolePages.test.tsx` opens every list page as a
viewer and fails on any button that changes something.

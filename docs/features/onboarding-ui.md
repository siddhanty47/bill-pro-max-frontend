# Onboarding UI

First steps of a new owner, of someone who joins a business, and of every further business.
Backend rules (steps per role, flags, routes): `bill-pro-max-backend-v2/docs/features/onboarding.md`.

## Routes (`src/pages/onboarding/`)

| Route | Page | Who |
|---|---|---|
| `/welcome` | `WelcomePage`: own, work for, or do accounts for a business | no business yet |
| `/welcome/join` | `JoinPage`: ready WhatsApp message for the owner, Check again | no business yet |
| `/welcome/team` | `TeamWelcomePage`: role, what it can do, name and phone | once, after accepting an invitation |
| `/setup` | `pages/setup/TalkPage`: setup with the assistant. `?new=1` adds another business | owner, manager, until it is finished |
| `/business/new` | sends to `/setup?new=1` | has a business |
| `/setup/items` | `ItemsStep`: ready item lists, from the checklist and the site stock page | has a business |

`/welcome` and `/setup` pages are full screen, outside `Layout`; everything is in the middle.

## Setup with the assistant (`src/pages/setup/`)

Steps in `TALK_STEPS`: hello, business, files, reading, items, parties, challans, agreements, done. One file
each; `Screen` is their frame (the way, what was answered before with Change, `AskBar`).

- **Where it is** is kept in this browser per business (`talkState.ts`), so a reload or "Finish later" goes
  on at the same place. It opens only while `getSetup` says `talkOpen`; the end sends `talkDone`, which
  deletes the papers on the server.
- **Files** go up three at a time as they are chosen (`useUploads`); `LIMITS` are the same as the backend's
  `SETUP_LIMITS`. Photos are made smaller first.
- **Items and parties** are only records after the step's button (`useList`): the rows go through the import
  API. Going back and changing a saved list undoes that import and adds the list again.
- **More files later** only add rows that are not there (`withMore`); changes made by hand stay.
- **Challans** (`challans.ts`): a challan with an open question is never saved. Choices of a name count for
  every challan with the same writing.
- **Agreements** (`agreements.ts`): a rent of ₹0 is always said. A rent set for an item goes into every
  agreement but the ones with a signed paper. Saving runs on the server; `SavingStock` asks how far it is, and
  a setup that was saved is never saved twice.
- **Tell me** (`AskBar`): the reply comes with changes for the rows that were shown; the screen makes them and
  Undo takes them back. Nothing is saved by it. An answer to the assistant's question is sent with it.
- **The end**: `startFlight` (`components/flight/`) is asked for on the last screen and shown by `FlightLayer`
  in `Layout`, where the assistant flies into its button (`data-look="assistant"`). With less motion only the
  button lights up.

## Pictures (`src/components/pictures/`)

`Picture` is the one set of drawings for items, parties, challans, agreements, bills and the ready lists;
`Guide` is the assistant as a figure, used in setup and in the assistant chat (title, empty chat) and as the assistant's icon everywhere (`Icon name="spark"`). Use a picture where nothing is there yet or in
Learn, never in menus, tables or buttons: `EmptyState picture` on the list pages and "How it works" on Learn. `play` moves one large drawing once. Colours: `--pic-*`, `--guide-*`.

## Rules

- `RequireBusiness` wraps the app's pages. No business → `/welcome`; welcome pending → `/welcome/team`.
  `/profile` stays open (a deleted business is restored there), and a list that failed to load shows
  an error, never setup.
- Create a business only through `useAddBusiness`: it joins double taps, puts the new business in
  the cached list before the next page looks at it, and opens it.
- Only the name is required. The GST number gives state and PAN offline (`utils/gstin.ts`). Verify is
  there but off until there is a service for it.
- Another business copies how the open one bills (`copiedSettings`), never what it prints.
- An invitation is accepted only from the link in the email. `GET /invitations/mine` shows that one
  is waiting.

## Checklist on Home (`components/setup/SetupChecklist.tsx`)

- Steps come from `GET /businesses/:id/setup`, ticked by the backend from the records. `getSetup`
  provides the tags of those records, so any change to one updates the list.
- While the setup is not finished it only offers to go on with it or to do the rest alone.
- Shown above the numbers until all steps are done or the person hides it.
- A new step needs its text in `STEPS` and in the help topic `business/first-steps` (backend).

## What is at each site today

`/site-stock` (`pages/siteStock/`), opened from the checklist. Lists every site of the active customers,
those without an agreement first. "Add pieces" makes the site's agreement: only the items with pieces,
their usual rates, billing cycle and due days of the business, start date = the day to count rent from.
A site that has an agreement links to it, because changes there may touch a bill. "That is all" sets
`siteStockDone`. Changing is for owners and managers.

## Look around and Learn

- **Look around** (`components/lookAround/`): four stops with a card and a ring around the real button
  (`data-look` on the bottom bar, the header and the side menu). Opened only by a link to `/?look=1`
  (checklist, Learn); the marker leaves the address at once. Ends with Done, Close,
  Esc or when the person opens a page or panel. Not for the `employee` role or the AI mode.
- **Learn** (`pages/learn/`, `/learn`): how the app works in five pictures, then every guide of the website
  with one line about it (`GET /help`). The guides open on the website; write or correct them there.

Tests: `pages/onboarding/onboarding.test.tsx`, `pages/setup/*.test.ts(x)`, `components/flight/flight.test.tsx`, `components/setup/SetupChecklist.test.tsx`, `components/lookAround/LookAround.test.tsx`, `pages/learn/learn.test.tsx`,
`utils/gstin.test.ts`.

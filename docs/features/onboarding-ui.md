# Onboarding UI

First steps of a new owner, of someone who joins a business, and of every further business.
Backend rules (steps per role, flags, routes): `bill-pro-max-backend-v2/docs/features/onboarding.md`.

## Routes (`src/pages/onboarding/`)

| Route | Page | Who |
|---|---|---|
| `/welcome` | `WelcomePage`: own, work for, or do accounts for a business | no business yet |
| `/welcome/join` | `JoinPage`: ready WhatsApp message for the owner, Check again | no business yet |
| `/welcome/team` | `TeamWelcomePage`: role, what it can do, name and phone | once, after accepting an invitation |
| `/setup/business` | `BusinessStep`: GST number, name, address, phone. Saves the business | owner, step 1 |
| `/setup/billing` | `BillingStep`: GST, cycle, due days, logo, beside a sample bill | owner, step 2 |
| `/setup/items` | `ItemsStep`: ready item lists. `?from=home` when opened from the checklist | owner, step 3 |
| `/setup/parties` | `PartiesStep`: import a list, or later by hand | owner, step 4 |
| `/setup/ready` | `ReadyStep` | owner |
| `/business/new` | `AddBusinessPage`, inside the app shell | has a business |

`/welcome` and `/setup` pages are full screen (`SetupFrame`), outside `Layout`.

## Rules

- `RequireBusiness` wraps the app's pages. No business → `/welcome`; welcome pending → `/welcome/team`.
  `/profile` stays open (a deleted business is restored there), and a list that failed to load shows
  an error, never setup.
- Nothing is kept in the browser. Each step saves when left, so a reload goes on from the saved
  business, and `/setup/business` with a business goes to the next step.
- Create a business only through `useAddBusiness`: it joins double taps, puts the new business in
  the cached list before the next page looks at it, and opens it.
- Only the name is required. The GST number gives state and PAN offline (`utils/gstin.ts`); the
  online lookup only fills empty boxes and says nothing when it fails.
- Another business copies how the open one bills (`copiedSettings`), never what it prints.
- An invitation is accepted only from the link in the email. `GET /invitations/mine` shows that one
  is waiting.

## Checklist on Home (`components/setup/SetupChecklist.tsx`)

- Steps come from `GET /businesses/:id/setup`, ticked by the backend from the records. `getSetup`
  provides the tags of those records, so any change to one updates the list.
- Shown above the numbers until all steps are done or the person hides it.
- A new step needs its text in `STEPS` and in the help topic `business/first-steps` (backend).

## What is at each site today

`/site-stock` (`pages/siteStock/`), opened from the checklist. Lists every site of the active customers,
those without an agreement first. "Add pieces" makes the site's agreement: only the items with pieces,
their usual rates, billing cycle and due days of the business, start date = the day to count rent from.
A site that has an agreement links to it, because changes there may touch a bill. "That is all" sets
`siteStockDone`. Changing is for owners and managers.

Tests: `pages/onboarding/onboarding.test.tsx`, `components/setup/SetupChecklist.test.tsx`,
`utils/gstin.test.ts`.

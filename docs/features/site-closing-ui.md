# Site closing (UI)

Close a site that will not pay: its unbilled days get no bill and no GST (the rent is listed as a
loss), the pieces at the site come back or are written off, and the money it holds is set against
its bills, refunded or kept. Rules: backend `docs/features/site-closing.md`.

## Where

- **Not billed tab** (`pages/bills/notBilled/NotBilledTab.tsx`): row More → "Close site" (owner and
  manager, `useCanManageEmployees`). A closed site's window is no longer listed.
- **Agreement page** (`AgreementDetailPage.tsx`): More → "Close site" (owner/manager, no closure,
  active or without a successor; danger, last). With a closure: the status chip reads `Closed`, a
  "Site closed" section (`ClosureSummary`) comes first on Overview, and More → "Reopen site"
  (confirm: "Refunds and adjustments stay. Undo them from Deposits."; toast `Site reopened`).
- **Challan page**: the closure's return challan is locked ("Made by closing the site: reopen the
  site to change it"), no Edit, no Cancel; written-off lines read "Written off".
- **Party deposits**: a closed site still holding money shows "Owed to client"
  (`DepositSiteSummary.closed`).

## Close site dialog (`pages/siteClosure/CloseSiteDialog.tsx`)

`FormDialog` (submit `Close site`). The close date (default today, IST) drives
`useGetClosurePreviewQuery`; a preview error (e.g. `CLOSE_DATE_BILLED`) shows as a danger `Notice`.
The form under it (`CloseSiteForm`, keyed by the preview) starts over for each preview:

- **Lost rent**: month, days, amount (no GST) and a total row; "Not billed, not counted in
  profit"; drafts that will be deleted.
- **Pieces at site**: item, at site, Returned (input, default all), Lost (= at site − returned),
  Value (lost × book value per piece, or "No cost set"). Zero or negative counts are read only.
  Phones: the row stacks (`Tr stackOnMobile`, header hidden).
- **Money held**, per purpose: held and what the bills owe, "Set against bills (₹)" (up to the
  smaller), Rest Keep / Refund (`SegmentedControl`, default Keep). One refund date, method,
  reference and account for all refunds.
- **Reason** (required) and a **Summary**.

Body: `toInput` (`closeSiteSchema.ts`). Toast `Site closed`; when a money action failed:
"Site closed. Security refund failed: record it from Deposits."

## API

`api/siteClosureApi.ts` (tag `SiteClosure`): `getClosurePreview`, `closeSite`,
`getSiteClosureByAgreement`, `reopenSite`. Close and reopen invalidate every tag they touch
(not billed, agreements, parties, challans, inventory, bills, deposits, payments, accounts,
dashboard, audit log, search).

# Quotations UI

A quotation is a draft agreement sent to a party before they confirm: items, rate per day, damage
and short charges, cartage and terms. It lives in its own collection; marking it **active** turns
it into an agreement (or hands over the site's live agreement). Backend rules:
`bill-pro-max-backend-v2/docs/features/quotations.md`. Spec:
`bill-pro-max-backend-v2/docs/superpowers/specs/2026-12-05-quotations-design.md`.

## Rules

- Status: stored `quotation | converted | declined`; `expired` is derived by the backend and sent
  as `displayStatus`. The UI never computes expiry, it reads `displayStatus`.
- Chips: `quotationChip` (`utils/quotationLabels.ts`) / `QuotationStatusChip`
  (`pages/agreement/QuotationsList.tsx`): open =
  "Quotation" (info), expired and declined from the status map, converted reads **"Active"**
  (success). Use them everywhere a quote status shows.
- Actions by `displayStatus` on the detail page:

  | State | Primary | Edit | More |
  |-------|---------|------|------|
  | `quotation` | Mark active | Edit page | Download PDF, Duplicate, Decline, Delete |
  | `expired` | Extend validity | — | Download PDF, Duplicate, Decline, Delete |
  | `declined` | — | — (locked) | Download PDF, Duplicate |
  | `converted` | — | — (locked) | Download PDF, Duplicate; agreement link in summary and Dates |

- Extend validity = PATCH with only `validUntil` (the one edit an expired quote takes); default
  today + 30 days, today or later.
- Decline: `FormDialog` with an optional reason (≤ 500). Delete: kit confirm (`useConfirm`), then
  back to `/agreements?tab=quotations`. Duplicate opens the new quote.
- Download PDF: `useLazyDownloadQuotationPdfQuery` with `quotationFileName(number)` (`utils/quotationLabels.ts`) =
  `quotation-QT-2026-27-0004.pdf` (same sanitising as the backend).
- Mark active (`pages/quotation/ConvertQuotationDialog.tsx`): start date (default the quote's
  `startDate`); when `siteHasActiveAgreement`, a notice "Replaces agreement ‹id› from ‹start›"
  (the id from the party's active agreement on the site, `getParty`); other open quotes on the site
  (`otherOpenQuotesOnSite`) are listed and stay open. The convert mutation is gated: it runs
  through `useChangeGate` (dry run → `ChangeImpactDialog` when bills or stock are touched → real
  save; see [change-gate-ui.md](change-gate-ui.md)). Server refusals (held items still at the site,
  start date, `QUOTATION_STATE`) show as the dialog's error. On success: toast and navigate to
  `/agreements/:agreementId`.

## Pages and routes (`src/App.tsx`)

| Route | Component | Notes |
|-------|-----------|-------|
| `/agreements?tab=quotations` | `AgreementsPage` → `QuotationsList` | list, server-paged, status/party/search filters; "New quotation" |
| `/quotations/new` | `QuotationFormPage` | create; `QuotationForm` with its own Cancel / Create |
| `/quotations/:id` | `QuotationDetailPage` | `DetailPageShell recordNoun="quotation"`; title `QT/…` (+ ` · Rev N` when N > 1) |
| `/quotations/:id/edit` | `QuotationFormPage` | edit (open quotes only; expired/declined/converted show a notice) |

No sidebar item. `QuotationFormPage` renders the form only after the quote (edit), parties and
inventory have loaded, because `QuotationForm` builds its defaults once from `initial`. An edit
with no changes submits `{}`: the page sends nothing and returns to the quote. It passes
`openQuotesBySite` from the open quotes list (first 100) so the form can list them.

The form pre-fills T&C from `businessSettings.quotationTerms`, else `defaultQuotationTerms`
(`src/utils/quotationTerms.ts`). The default validity line reads "This quotation is valid until
the date shown above." and never repeats the date, so Extend validity, Duplicate and edits cannot
leave a stale date in the T&C (quotes saved with the older dated line are not migrated).

Detail page Overview: Party and site, Dates (declined / marked active / agreement / replaced
agreement when set), Charges and terms, Items and rates (`DataTable`, item names from inventory,
damage/short `NotAdded` when absent), Terms and conditions (one numbered line per `termsText`
line), Record info (number, revision, internal notes, created). History tab:
`ChangeHistoryTable documentType="quotation"`.

The agreement page links back ("Created from QT/…") when `agreement.quotationId` is set.

## API (`src/api/quotationApi.ts`, tag `Quotation`)

`getQuotations` (paged), `getQuotation`, `createQuotation` / `updateQuotation` (also invalidate
`Party`, `SearchIndex`: a new party or site may be created), `duplicateQuotation`,
`declineQuotation`, `deleteQuotation`, `convertQuotation` (`withGate` + `gatedTags`: `Quotation`,
`Agreement`, `Party`, `Bill`, `BillNote`, `AuditLog`, `SearchIndex`, `Dashboard`),
`downloadQuotationPdf` (`downloadFile`, data `null`).

## Tests

`src/pages/QuotationDetailPage.test.tsx`, `src/pages/QuotationFormPage.test.tsx`,
`src/pages/quotation/ConvertQuotationDialog.test.tsx`, `src/components/forms/QuotationForm.test.tsx`,
`src/pages/AgreementsPage.test.tsx` (quotations tab).

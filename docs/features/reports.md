# Reports (UI)

Every report runs through one engine. The backend half is `bill-pro-max-backend-v2/docs/features/reports.md`
(registry, `/reports` routes, run history, RBAC per report).

## Where reports live

- **`/reports`** (`pages/ReportsPage.tsx`, sidebar "Reports" in the Business group, icon `reports`):
  - the list page frame (`ListPage`) with one tab per category of `GET /reports/catalog` (Parties,
    Inventory, Sales, Payments, Challans; a category with no reports has no tab), then **Recent**,
    the business's run history. The open tab is in the URL (`?tab=inventory`), so Back returns to it;
  - the search looks through every category, whichever tab is open; changing tab clears it.
  - The backend returns only the types the caller can read; the UI has no role checks of its own.
- **`/reports/:type`** (`pages/ReportPage.tsx`):
  - a `BackLink` "← All reports" above the title (same as the detail pages);
  - one report: filters, Preview, one download button per `ReportUiDef.formats` (Download PDF,
    Download CSV, and Download Excel for every business-wide report; party statements have no
    Excel), then that report's "Recent runs";
  - an unknown type shows "Report not found".
- **Party page, "Statements & share links" tab** (`pages/party/PartyStatementsTab.tsx`):
  - a `SegmentedControl` (Ledger / Bills / Items / Aging) and the same `ReportRunner`, locked to the
    party (no party picker);
  - "Open in Reports" (a deep link with the current filters);
  - "Statement history" (this party's runs);
  - `ShareLinkManager`, unchanged.
- **Contextual links** (`reports/useReportLinks.ts`): menu items that open `/reports/:type?…&run=1`
  with filters set. Only reports in the caller's catalog are offered, so a role without access sees
  none.
  - Inventory list ("Reports"): Stock summary, Material on rent (by item).
  - Item detail (More): Material on rent for this item.
  - Parties list ("Reports" menu): Receivables aging, Outstanding summary, Material on rent (by
    party).
  - Party detail (More): Material on rent, Sales register, Collections register, Challan register
    and Cartage summary (by site) for this party (its statements live in its tab). A
    non-statement run in the tab's history opens on its report page.
  - Agreement detail (More): the same four registers narrowed to the agreement's party and site
    (`reports/registerLinks.ts`).
  - Bills list ("Reports"): Sales register (GST), Revenue breakdown (by month).
  - Payments list ("Reports" menu): Collections register.
  - Challans list ("Reports" menu): Challan register, Cartage summary (by transporter).
  - Register links open this FY so far (1 April → today).

## Business-wide reports

| Type | Fields (`reports/BusinessReportFields.tsx`) | Defaults | Preview (`components/reports/previews/`) |
|---|---|---|---|
| `stock-summary` | Category (from the inventory) | none needed | `StockSummaryPreview`: owned, on rent, in yard (red below zero), damaged / lost in 12 months |
| `material-on-rent` | As of, Group by (Item / Party & site / Party × item), Item, Party, Site (after a party) | `asOf` today, `groupBy` item | `MaterialOnRentPreview`: a heading row per item (or party), or for `matrix` one row per party + site and one column per item (in a `ScrollArea`, totals both ways); `NegativeStockNotice` when a count is below zero |
| `receivables-aging` | As of | today | `ReceivablesAgingPreview`: buckets per party, 90+ in red |
| `outstanding-summary` | From, To | 1 April of this FY → today | `OutstandingSummaryPreview`: opening, billed, notes (`signedMoney`), received, paid out (column + card only when the period has a payout), purchases (column only when the period has one), outstanding |
| `sales-register` | From, To, Party, Site (`RegisterFields`) | 1 April of this FY → today | `SalesRegisterPreview`: Issued / Draft / Total cards, then number (notes labelled), date, status chip (Issued / Draft), party, GSTIN, taxable, CGST / SGST / IGST, total; credit notes negative |
| `revenue-breakdown` | period + Group by (Month / Party / Item) + party / site (`RevenueFields`) | same, `groupBy` month | `RevenueBreakdownPreview`: Issued / Draft / Net cards, then rent, damage, cartage, discount, notes (`signedMoney`), net, of which draft; party and item rows link |
| `collections-register` | `RegisterFields` | same | `CollectionsPreview`: date (links the payment), party · site, mode, reference, bill or "On account", amount; a stat card per mode |
| `challan-register` | period + Type (both / deliveries / returns) + party / site | same | `ChallanRegisterPreview`: number (links the challan), type, date, party · site, qty, damaged, vehicle, transporter, charges |
| `cartage-summary` | period + Group by (Party / Site / Transporter / Vehicle) + party / site (`CartageFields`) | same, `groupBy` party | `CartageSummaryPreview`: challans, cartage, loading, unloading, other (challans' other charges), total per group |
| `deposits-held` | "Include sites with nothing held" checkbox → `all=true` (`DepositsHeldFields`) | none (today) | `DepositsHeldPreview`: party, site, agreed, received, refunded, adjusted, held; Received / Refunded / Adjusted / Held cards |
| `rent-check` | party (required), period, site (`RentCheckFields`) | this FY to date | `RentCheckPreview`: charges and the bills covering the same days, Calculated beside Billed; Difference card; bills link, draft / approx chips; warning for days with more returned than delivered |
| `year-estimate` | As of (`AsOfFields`) | today | `YearEstimatePreview`: per party and site billed (of which draft), notes, earned not billed, not billed since, rest of year, estimated year; warning listing sites that could not be priced |

- Both estimates carry "Estimate for internal use. Not a tax invoice." (`InternalEstimate`). How the
  figures are worked out: backend `docs/features/reports.md` → Estimates.
- The party page's More menu opens `rent-check` through `rentCheckLink`: from the day after the last
  bill (earliest of the active sites; a never-billed site from its first agreement) to today.
- `ReportUiDef.defaults()` fills filters the URL leaves out (`ReportRunner` merges them; the party
  lock still wins). They only reach the URL when the user edits a filter.
- These need `read` on `report` (owner, manager, accountant, viewer). Staff see only the party
  statements.
- Previews reuse `StatementShell` (title without a party) and kit `Table`; numbers are computed by
  the backend, never in the UI. Headline cards go in `StatementShell summary` and render above the
  table, as on the PDF; the summary grid gives each card at least 260px so full amounts fit.
- "Group by" is a labelled `Select` (`GroupByField`), so it sits in the filter grid like the other
  fields.

## URL contract

- Filters are the report params as a query string: `/reports/party-ledger?partyId=…&from=2026-04-01&to=2026-04-30&siteCode=S1`.
- Dates are `YYYY-MM-DD`. Empty values are never written (`reports/params.ts`: `paramsFromSearch`,
  `paramsToSearch`).
- Editing a filter rewrites the URL with `replace`, so a copied link reopens the same report.
- `run=1` previews once on open. It is used by "Generate again" (`runUrl(run)`) and is not a report
  param.
- Without `run=1`, nothing runs until the user presses Preview, and nothing runs while a required
  filter is missing.

## Components

| File | Role |
|---|---|
| `src/reports/registry.ts` | `reportUi[type]`: `title`, `category`, `Fields`, `Preview` (`previewOf`), `defaults?`, `missing(params)`, `fileName(params, format)`; `isReportType` |
| `src/reports/types.ts` | `ReportUiDef`, `ReportFieldsProps` (`params`, `onChange`, `lockedPartyId?`) |
| `src/reports/params.ts` | URL ↔ params, `scopeValue` / `withScope` (exactly one of `siteCode` / `agreementId`), `runUrl`, `reportUrl`, `todayIso`, `fyStartIso` |
| `src/reports/BusinessReportFields.tsx` | fields of the 4 business-wide reports |
| `src/reports/useReportLinks.ts` | catalog-filtered deep-link menu items for list / detail pages |
| `src/components/reports/previews/*` | previews of the business-wide reports |
| `src/reports/PartyScopeFields.tsx` | Party (hidden when locked), From, To, Site or agreement (sites incl. `@default`, agreements) |
| `src/components/reports/ReportRunner.tsx` | controlled: `type`, `params`, `onParamsChange`, `lockedPartyId?`, `autoRun?`, `title?` |
| `src/components/reports/ReportHistory.tsx` | `partyId?`, `type?`, `onOpen(run)`, `title?` |
| `src/components/statements/*` | the 4 statement previews, reused as `Preview` |

- `ReportRunner`:
  - Buttons are disabled while `missing(params)` is non-empty, with the reason
    `Pick: From date, To date` (`aria-describedby`).
  - Preview errors render `ErrorMessage` (server message, Retry). Download errors show a toast.
  - `autoRun` previews once on mount. Callers remount it (`key`) to run a newly opened saved run.
- `ReportHistory`:
  - `DataTable` (Report, Details, Last run, By, Runs, Actions) with a `mobile` spec.
  - Row primary is **Generate again**. The More menu has Download PDF (one click, same params) and
    Remove from history (confirm; read-only roles can remove only their own runs, a 403 shows as a toast).
  - "No reports generated yet" when empty.

## API (`src/api/reportApi.ts`, tag `ReportRun`)

- `getReportCatalog({ businessId })`.
- `getReportData({ businessId, type, params })`: lazy; returns `StatementData` for the statement
  types.
- `downloadReport({ …, format: 'pdf' | 'csv' | 'xlsx', fileName })`: `downloadFile`, no Blob in
  the store. The catalog also returns each report's `formats`.
- `getReportRuns({ businessId, page, type?, partyId? })`: `PagedList<ReportRun>`; provides
  `ReportRun`.
- `deleteReportRun({ businessId, runId })`: invalidates `ReportRun`.
- A successful data or download request invalidates `ReportRun` (`onQueryStarted`), because the
  backend records every run. Deduped history: same report + same filters = one row with `runCount`.
- Types (`types/index.ts`): `ReportType`, `ReportCategory`, `ReportParams`, `ReportFormat`,
  `ReportCatalogEntry`, `ReportRun`. They mirror the backend `ReportCatalogEntry` and `ReportRunDTO`.

## Adding a report type

1. Backend: add a registry entry (see the backend doc).
2. Add the id to `ReportType`, and a data type if it is not a statement.
3. Add a `reportUi` entry: a `Fields` component (kit `Field`/`Input`/`Select`, layout-only CSS), a
   `Preview` component (kit `Table`/`Card`; amounts mono, right aligned), `missing` and `fileName`.
4. Add contextual links where the data lives (list/detail pages), as `/reports/<type>?<params>`.
5. Tests: registry (`missing`, `fileName`), a fields component test, and a preview render test.

## Tests

`src/api/reportApi.test.ts`, `src/reports/*.test.ts(x)`, `src/components/reports/*.test.tsx`,
`src/pages/ReportsPage.test.tsx`, `src/pages/ReportPage.test.tsx`, and the statements cases in
`src/pages/PartyDetailPage.test.tsx`. MSW default handlers return an empty history and catalog.

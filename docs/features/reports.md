# Reports (UI)

Every report runs through one engine. The backend half is `bill-pro-max-backend-v2/docs/features/reports.md`
(registry, `/reports` routes, run history, RBAC per report).

## Where reports live

- **`/reports`** (`pages/ReportsPage.tsx`, sidebar "Reports" in the Business group, icon `reports`):
  - the catalog from `GET /reports/catalog`, one table per category (Parties, Inventory, Sales,
    Payments, Challans), filtered by `SearchInput`;
  - "Recent reports": the business's run history.
  - The backend returns only the types the caller can read; the UI has no role checks of its own.
- **`/reports/:type`** (`pages/ReportPage.tsx`):
  - one report: filters, Preview, Download PDF, Download CSV, then that report's "Recent runs";
  - an unknown type shows "Report not found".
- **Party page, "Statements & share links" tab** (`pages/party/PartyStatementsTab.tsx`):
  - a `SegmentedControl` (Ledger / Bills / Items / Aging) and the same `ReportRunner`, locked to the
    party (no party picker);
  - "Open in Reports" (a deep link with the current filters);
  - "Statement history" (this party's runs);
  - `ShareLinkManager`, unchanged.
- Contextual links from other pages (inventory, bills, payments, challans) come with the next report
  types (fe#112, fe#113). Each one is a deep link to `/reports/:type?…`.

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
| `src/reports/registry.ts` | `reportUi[type]`: `title`, `category`, `Fields`, `Preview`, `missing(params)`, `fileName(params, format)`; `isReportType` |
| `src/reports/types.ts` | `ReportUiDef`, `ReportFieldsProps` (`params`, `onChange`, `lockedPartyId?`) |
| `src/reports/params.ts` | URL ↔ params, `scopeValue` / `withScope` (exactly one of `siteCode` / `agreementId`), `runUrl` |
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
- `downloadReport({ …, format: 'pdf' | 'csv', fileName })`: `downloadFile`, no Blob in the store.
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

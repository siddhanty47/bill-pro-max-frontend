# API layer (RTK Query)

Detail: `CLAUDE.md` "API Layer (RTK Query)".

- **FE-API-01** Each entity API injects endpoints into `baseApi` (`injectEndpoints`), following `partyApi.ts`. URLs for business data are `/businesses/${businessId}/...`.
- **FE-API-02** A new tag type is added to `tagTypes` in `baseApi.ts`. Queries `providesTags` and mutations `invalidatesTags` cover every list/detail the mutation changes, including side effects: `'AuditLog'` for tracked entities, `'Dashboard'`, `'SearchIndex'` for party/site/agreement/inventory, `'BillNote'` for gated changes, `'YearClose'` for bill/payment/business. Missing tags = stale screens.
- **FE-API-03** Gated challan/agreement mutations build body/params with `withGate` and use `gatedTags` so dry runs invalidate nothing.
- **FE-API-04** Whole-list queries use `queryFn` + `fetchAllPages` (backend caps `pageSize` at 100); server-paged lists send filters via `listParams` and return `{ rows, total }`.
- **FE-API-05** File downloads use `queryFn` + `downloadFile(url, fileName, baseQuery)`; no Blob ever enters the store.
- **FE-API-06** Errors are read with `getApiError` / `hasApiErrorCode`, never by matching message strings.
- **FE-API-07** Response types are optional where the backend omits keys (dashboard keys absent when the role can't read them).
- **FE-API-08** Removing or renaming a hook: grep every caller first.

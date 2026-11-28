# Global search and dashboard

Detail: DEEP `docs/features/global-search.md`, `docs/features/dashboard.md`.

- **FE-SRC-01** Parties/agreements/items search runs in the browser (MiniSearch over the versioned index); bills/challans query the server only with a ≥ 2-digit token. `Ctrl/⌘+K` opens it; `/` stays page-local.
- **FE-SRC-02** Mutations that change searchable data invalidate `'SearchIndex'`; `useSearchIndexSync` handles `search:index-changed` and also invalidates `'Dashboard'`.
- **FE-DSH-01** Every dashboard key is optional (absent when the role can't read it); a missing key hides its card, never shows 0.
- **FE-DSH-02** Charts are imported only with `React.lazy`, take colours from tokens (`useChartTheme`), carry an `ariaLabel`, and show negatives in tables/tooltips even if no bar is drawn.
- **FE-DSH-03** Range presets come from `useRangePreset`; ranges match the backend's allowed values per metric.

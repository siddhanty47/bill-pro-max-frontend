# Dashboard and sidebar counts

The home page shows KPIs, aging, stock, outstanding by party and charts (billing, utilization,
steel price index); the sidebar shows counts. Every backend key is optional: it is absent when the
role cannot read it, and the UI hides that tile.

## Rules

- `src/api/dashboardApi.ts`: `getNavCounts` (`/dashboard/nav-counts`), `getDashboardSummary`
  (`/summary`), `getDashboardSeries` (`/series?metric=&range=`); all provide `Dashboard`.
  `getMonthToDate` (`/month-to-date`, the running bill) provides no tag: it prices every live site,
  so edits do not re-price it; its users pass `refetchOnMountOrArgChange: MONTH_TO_DATE_MAX_AGE`
  (300 s) so opening the page refreshes a figure older than five minutes.
- `Dashboard` is invalidated by bill, payment, purchase, challan, inventory, party, agreement and note
  mutations, and by `useSearchIndexSync` on the `search:index-changed` socket event.
- Sidebar (`Layout.tsx`, `navGroups` item `count`): inventory, parties, agreements, draft challans,
  overdue bills (or, when none, last month's sites not billed: `notBilledLastMonth`), draft notes;
  polled every 5 minutes (`NAV_COUNTS_POLL_MS`). The dashboard shows `NotBilledNotice` while
  `notBilledLastMonth` > 0 (see `bill-generation-ui.md` → Not billed tab).
- Charts (`src/components/charts/*`, Recharts) load only via `React.lazy` (`pages/dashboard/DashboardCharts.tsx`)
  so Recharts stays out of the main bundle; colours from tokens via `useChartTheme`.
  `ScrollBarChart` = fixed-width vertical bar per row in a kit `ScrollArea` with a fixed y-axis
  (stock, outstanding by party).
- Chart range presets are remembered per chart in localStorage (`useRangePreset`).
- KPI tiles (`KpiTiles`, every tile `StatCard compact`, money as kit `FitAmount` so an amount that
  would be cut off shows `₹12.3Cr` with the full amount in its title): "Billed last month"
  (`billedLastMonth`, change "vs <month before>" via `istMonthLabel(-2)`; bills are dated at month
  end, so this month reads near zero until the last day) and "Running bill this month" (own query;
  note = day range "1–21 Dec", or "Some sites not counted" when `failedSites > 0`, or "Could not
  work out" on error); an older backend without `billedLastMonth` gets "Billed this month" and no
  running bill. Then "Collected this month", "Expenses this month" (`expenses.total` vs
  `lastMonthTotal`, salaries included when the role sees them; falls back to `expensesThisMonth`)
  shown only when this or last month had any, a rise reading negative. Grid
  `repeat(auto-fill, minmax(180px, 1fr))`, two a row on phones.
- `ExpensesCard` (above `AgingCard` when `summary.expenses`): this month by kind (Purchases →
  `/purchases`, Salaries "Earned from attendance" → `/team` (employees tab) only when `salaries` is present,
  Other payouts → `/payments`), total vs last month, then the latest purchases and payouts (supplier
  payments included) linking to their records.
- Bills page strip (`pages/bills/BillsSummary.tsx`) shows the same billed last month (with its
  change) and running bill as the dashboard.
- Payments page header (`pages/payments/PaymentsSummary.tsx`): received, paid out and net for the
  current financial year (`fyTotals`, completed payments, IST days via `fyOf`), then a "This month"
  bar vs last month (`monthTotals`) from the same payments, so "paid out" is every payment out,
  purchase payments included (the dashboard's `paidOutThisMonth` leaves those out).
- `AgingCard` ages customers only; what we owe suppliers (`aging.supplierDues`) is a line below it.
- Party page "Stock on site" (`pages/party/PartyStockSection.tsx`) uses `partyApi.getPartyStock`;
  a 403 hides it. Stock numbers come from the backend; never recompute them; negatives are shown
  with `stockTone`.

## Key files

| Path | Role |
|------|------|
| `src/pages/DashboardPage.tsx` | Page shell, overdue bills table |
| `src/pages/dashboard/*` | `DashboardInsights`, `KpiTiles`, `ExpensesCard`, `AgingCard`, `StockPanel`, `PartiesPanel`, `DashboardCharts`, `dashboardFormat` |
| `src/components/charts/*` | `BarLineChart`, `LineChart`, `ScrollBarChart`, `ChartFrame`, `chartTheme` |
| `src/components/ui` | `StatCard` (`compact`), `FitAmount`, `Meter*`, `ChartCard`, `ScrollArea`, `NavCount`, `SummaryStrip` |
| `src/hooks/useRangePreset.ts` | Range memory |

## Changing it safely

- New summary key: optional in `DashboardSummary` (`src/types/index.ts`, mirrors backend
  `DashboardService.ts`), rendered only when present.
- New mutation that changes dashboard numbers: add `'Dashboard'` to its `invalidatesTags`.
- Keep chart imports lazy.
- Tests: `DashboardPage.test.tsx`, `pages/dashboard/panels.test.tsx`, `components/charts/*.test.tsx`,
  `api/dashboardApi.test.ts`, `Layout.test.tsx`, `PartyStockSection.test.tsx`.

## Related

- Backend: `bill-pro-max-backend-v2/docs/features/dashboard.md`
- [design-system.md](design-system.md)

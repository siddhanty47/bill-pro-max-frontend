# Dashboard and sidebar counts

The home page is a high-level view of the business: last month's four headline numbers, monthly
profit and cash, money to collect and stock at work, then top clients and income and spending.
Every amount is
short (`formatMoneyCompact`, 3 significant digits: `₹10.6k`, `₹1.26L`, `₹3.25Cr`) with the exact
amount on hover (`ShortAmount`); bills, payments, purchases and reports keep exact amounts. The
sidebar shows counts. Every backend key is optional: it is absent when the role cannot read it,
and the UI hides that section.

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
  so Recharts stays out of the main bundle; colours from tokens via `useChartTheme`. One finger sliding
  along a chart reads its values (`useChartTouch`); the chart is `data-no-swipe`, so tabs are swiped
  from anywhere around it.
  `BarLineChart` takes one or two `bars` and a `line`, each with a `tone` (`positive`,
  `negative`, `neutral`, `info`), and draws a zero line when a value is below zero.
- Chart range presets are remembered per chart in localStorage (`useRangePreset`).
- Order (`DashboardInsights`): `HeadlineNumbers` → `ProfitSection` (Profit beside Profit %) →
  `CashChart` → `MoneyToCollect` → `StockAtWork` → `TopClients` beside `IncomeAndSpending`.
  Pairs are one column on phones. `MoneyToCollect` and `StockAtWork` are full width with their
  figures on the left and their chart on the right (`.split`; stacked on phones).
- `HeadlineNumbers` (`summary.lastMonth`): Profit (highlighted; green, red below zero; note "51%
  of billing · 46% in FY 26-27", the year from `summary.profitFy`, left out when it has no billing), Billed (note: the running bill "₹4.2L running in Dec", own query
  `getMonthToDate`), Collected, Cash kept (green/red; note "after ₹3.5L spent on new stock" when
  `stockBought` > 0). Labels name the last full month ("Profit · Nov"; bills are dated at month
  end); changes are vs the month before (`monthChange`, divided by the size of last month so a
  smaller loss reads as a rise). 4 a row, 2×2 on phones.
- Nothing to show: every chart and meter list shows a kit `ChartExample` (what it shows, what makes it appear). The text
  must be true for an old business with an empty range too. An error shows "Not available" instead. When last month's
  four numbers are all zero, `firstMonthNote` says they are for full months.
- `ProfitSection` (`metric=profit`, ends at the last full month): two cards sharing one
  `Monthly | Yearly` switch ("Profit by", remembered in `bpm.dash.profitView`) and one range.
  Yearly asks for `range=ALL` and adds months up per financial year (`byFinancialYear`, April to
  March, x labels "FY 26-27", years with no billing left out; headlines speak of the latest year,
  "so far" until its March); range presets hide. Profit % card: profit ÷ billed per month or
  year (`marginPct`; a month with no billing is a gap), dashed "Average N%" line in Monthly,
  headline "46% of billing in the last 12 months". Profit card: bars Billed (neutral) and Costs (running + wear, negative),
  line Profit; headline "₹69.9L profit in the last 12 months · 48% of what you billed"; footnote
  explains costs and wear (1/120 of a stock purchase each month), adds "Salaries not included."
  when `salariesIncluded` is false and a link to Inventory when `unvaluedItems` > 0.
  `CashChart` (`metric=cash`): bars Money in / Money out, line Kept; headline adds "₹17.7L went
  into new stock"; footnote mentions security deposits held. Both `6M | 1Y | 3Y | All`.
- `MoneyToCollect` (`aging`): headline outstanding (amber) · collection rate (`collectionRate12m`;
  ≥ 90% green, ≥ 75% amber, else red) · days to get paid; outstanding by age (61–90 amber, 90+
  red); `BillingTrend` (billed vs collected); links "Overdue bills →" (`/bills?status=overdue`,
  which `BillsPage` reads as its first status filter) and "Who owes most →"
  (`/reports/outstanding-summary?run=1`). `StockAtWork` (`onRentPct`): "64% on rent · earns 38%
  of cost a year · ₹4.8k rent a day · 12 active sites"; from `stockReturn` (hidden when null) the
  line "Stock earns 38% of its cost a year · pays for itself in about 2 yr 8 mo"
  (`stockReturnText`: 12 ÷ rate in months, rounded); "Top earning items · last 12 months"
  (`topItems`, each linked to its item, bars = share of all rent billed, or of the listed items
  when `stockReturn` is absent); `UtilizationTrend`; "All stock →".
- `TopClients` (`topClients` + `otherClients`): "Top 3 clients are 54% of your billing" (amber
  from 50%), "If one of them pays late, a large share of your income is late.", the top 5 linked
  to `/parties/:id` with share bars, "Others (n)", "All parties →". `IncomeAndSpending`
  (`incomeSplit` and/or `spendingLastMonth`): rent / transport / damage & loss over 12 months
  (before tax, with %), then last month's spending without GST: Salaries (only when present) →
  `/team`, Other payouts → `/transactions`, Expenses (expense entries) → `/transactions`, New stock (every purchase) "Counted in
  profit over 10 years". `summary.expenses` is no longer shown.
- Phones get their own Home (`pages/dashboard/home/`, `PhoneHome`), most-glanced first:
  `HomeHero` (one big number for last full month: Profit, Billed, Collected or Cash kept, picked
  by a switch remembered in `bpm.home.metric`; change pill vs the month before; one context line;
  a 12-month kit `Sparkline` of full months from the metric's `1Y` series, only that series is
  fetched; "Details" opens its Insights tab) → `QuickActions` (Delivery, Return, Bill, Payment
  from `createActions`) → `NeedsAttention` (nav counts as `MenuList` rows: sites not billed last
  month, overdue bills, draft challans and notes; hidden when nothing waits) → `GlanceTiles` (to
  collect with an age bar, stock on rent; a tap opens its tab) → `InsightTabs` (Profit, Cash, To
  collect, Stock, Clients: the sections above, one mounted at a time, tab in `bpm.home.tab`; only
  tabs the role can read). Loading shows kit `Skeleton`s (`HomeSkeleton.tsx`), on desktop too.
  The sections no longer collapse on phones.
- Bills page strip (`pages/bills/BillsSummary.tsx`) shows the same billed last month (with its
  change) and running bill as the dashboard.
- Payments page header (`pages/payments/PaymentsSummary.tsx`): received, paid out and net for the
  current financial year (`fyTotals`, completed payments, IST days via `fyOf`), then a "This month"
  bar vs last month (`monthTotals`) from the same payments, so "paid out" is every payment out,
  purchase payments included (the dashboard's `paidOutThisMonth` leaves those out).
- Outstanding ages customers only; what we owe suppliers (`aging.supplierDues`) is not shown on
  the dashboard.
- Party page "Stock on site" (`pages/party/PartyStockSection.tsx`) uses `partyApi.getPartyStock`;
  a 403 hides it. Stock numbers come from the backend; never recompute them; negatives are shown
  with `stockTone`.

## Key files

| Path | Role |
|------|------|
| `src/pages/DashboardPage.tsx` | Page shell (title switch, phone business card, shortcuts) |
| `src/pages/dashboard/*` | `DashboardInsights`, `HeadlineNumbers`, `DashboardCharts` (`ProfitSection`, `CashChart`, `BillingTrend`, `UtilizationTrend`), `MoneyToCollect`, `StockAtWork`, `TopClients`, `IncomeAndSpending`, `ShortAmount`, `dashboardFormat` |
| `src/components/charts/*` | `BarLineChart`, `LineChart`, `ScrollBarChart` (party stock), `ChartFrame`, `chartTheme` |
| `src/components/ui` | `StatCard`, `ChartCard` (`collapsible`, `footnote`), `MeterList`, `TextLink`, `NavCount`, `SummaryStrip` |
| `src/hooks/useRangePreset.ts` | Range memory |

## Changing it safely

- New summary key: optional in `DashboardSummary` (`src/types/index.ts`, mirrors backend
  `DashboardService.ts`), rendered only when present.
- New mutation that changes dashboard numbers: add `'Dashboard'` to its `invalidatesTags`.
- Keep chart imports lazy.
- Tests: `DashboardPage.test.tsx`, `pages/dashboard/*.test.tsx`, `components/charts/*.test.tsx`,
  `api/dashboardApi.test.ts`, `Layout.test.tsx`, `PartyStockSection.test.tsx`.

## Related

- Backend: `bill-pro-max-backend-v2/docs/features/dashboard.md`
- [design-system.md](design-system.md)

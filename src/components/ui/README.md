# ui kit

One component per UI pattern. Import from `components/ui` (status helpers from `components/ui/status`). Usage rules and props: `.claude/skills/frontend-design/SKILL.md`.

| Component | Use it for |
|---|---|
| `Button` | Every text button and button-styled link (`to` for routes, `href` for external, `loading` for submits, `aria-pressed` for toggles, `collapseLabel` for icon-only on phones, `dot` status-tone dot and `hint` shortcut kbd, `size="lg"` on auth forms, `variant="ai"` gradient-bordered style for AI features only) |
| `IconButton` | Icon-only buttons (close, menu, bell, mic) or an `Avatar` trigger; `size="sm"` (24px, 44px hit area on touch) for tight spots such as a thumbnail's remove; `tone="danger"` for an active hazard state such as recording; `variant="primary"` (round filled, e.g. send) or `"floating"` (round, over scrolling content); `label` becomes the accessible name |
| `Avatar` | Initials badge: `person` (account) or `business` (letter badge); non-interactive, put it in a trigger |
| `Notice` | Inline form/page message (sign-in error, "link sent"); `danger` is an alert, others a status |
| `Icon` | Every line icon; add new glyphs here, never inline an SVG in a page |
| `NotAdded` | The muted "Not added" placeholder for an empty value in a table cell or custom row (`DetailField` uses it for empty values); always the text font, even in a mono cell |
| `TextLink` | An in-content router link (party name in a detail field, payment date in a table): accent, medium weight, explicit hover colour; not for buttons (`Button to`) or document numbers (`DocNumber to`) |
| `BackLink` | Back to the previous screen, named after it (iOS style); up to `to` (`label`) when opened directly. Desktop: the small link above a detail or report title; phone shell: sets where the top bar back chevron goes (shown on every screen but Home). Pages without one get a default back from `PageHeader` (desktop) or the top bar (phone) |
| `Dot` | An 8px decorative status-tone dot (challan type in a cell or phone-list `leading`; used by `Button dot` and `SegmentedControl`) |
| `NavCount` | Right-aligned count pill at the end of a sidebar nav link (`value`, `label?` suffix, `tone` neutral/danger, `description?` for the hidden screen-reader text); renders nothing for 0/undefined, caps at "999+" |
| `Brand` | The Bill Pro Max mark + wordmark for headers (`size`: `md` default, `sm`; `collapseName` shows the mark only at ≤480, wordmark stays readable to assistive tech); placement-only `className` |
| `GoogleIcon` | The Google logo on sign-in buttons (brand colours, token-check allowlisted) |
| `SummaryStrip` | The 3–5 key facts under a detail page header (`items`: label, value, `mono`, `tone`, `to`/`href`, `hint`: text or a `TrendLabel`); 2×2 on phones |
| `ActionMenu` | The "More actions" (⋯) overflow: kit `Menu` on desktop, `BottomSheet` on phones; danger items last; `disabledReason` hints |
| `BottomSheet` | A modal panel from the bottom edge (phone action lists); catches Escape before a Modal underneath |
| `PhoneActionBar` | Fixed bottom bar for a page's main actions on phones (`PageHeader primary` when no `fab`, `DetailPageShell` Edit + primary); `reason` line; hides while a Modal or bulk bar is open; sits above the phone shell's bottom bar (`--phone-nav-height`) |
| `Fab` | Floating + create button on phones (`PageHeader fab`): `label` + `onClick` / `to` / `choices` (opens a sheet); above the bottom bar; hides while a Modal or bulk bar is open |
| `FormDialog` | Every create/edit form: pinned Cancel + specific Save (`formId`, `submitLabel`), "Discard changes?" guard (`isDirty`), `isSaving`, server `error` |
| `FormErrorSummary` | After a failed save: danger Notice listing every error; each line focuses its field |
| `ToastProvider` / `useToast` | Short self-dismissing feedback after a save (`show(message, tone?, { action? })`, an action such as Undo keeps it 6 s); polite, never takes focus. `pinned` holds `ToastCard`s that stay until dismissed (new version, offline) |
| `Card` | Any surface panel or section, with optional title, muted `subtitle` line, count pill and actions |
| `StatCard` | A single headline number with a label; `tone="highlight"` for the one key stat; `valueTone` (`positive`/`negative`/`warning`) colours the number; `note` (+ `noteTone`) is a short secondary line such as `<TrendLabel direction="up">12% vs last month</TrendLabel>`; `value` optional for a children-only card; `compact` for rows of many tiles (smaller padding, label and value, one-line note) |
| `FitAmount` | An amount that never gets cut off: `formatMoney` while it fits its box, `formatMoneyCompact` (`₹12.3Cr`) once it would not; full amount always in `title`/`aria-label`. Use as a compact `StatCard` value |
| `Meter` | A segmented bar with legend (e.g. available vs rented stock); `hideLegend` drops the legend, tone `muted` is a neutral segment. `MeterLegend` is the legend on its own (one shared legend for many bars) |
| `MeterList` | Rows of stacked bars (outstanding by age): each row a label (text or `TextLink`), right-aligned `detail`, a `hideLegend` Meter and a muted `note`; optional shared `legend`, muted `empty` line and `footnote` |
| `TrendLabel` | A change with a ▲/▼ arrow (`direction` `up`/`down`, children = the change text): the arrow is `aria-hidden` and screen readers hear "up"/"down". Use it for trends in `StatCard` notes and `ChartCard` headlines |
| `Sparkline` | A small trend line with a soft fill, no axes (`values`, `label`, `tone` accent/danger/info): the shape of a series beside a headline number (phone Home) |
| `Skeleton` / `SkeletonGroup` | Shimmering placeholders (`shape` line/title/block/circle, sized by `className`) inside one `role="status"` group: a screen's layout while its data loads |
| `ChartCard` | A card around one chart: title, optional muted `subtitle` (data source), headline line, chart body (spinner / empty message) and range presets under it; header `actions` (e.g. "All stock →"); `fitContent` for a non-chart (list) body that should not keep the chart height; `footnote` for muted line(s) under the chart; `collapsible={{ id }}` makes it start closed on phones (title + headline as a summary, a tap opens it, open state kept per id), always open on desktop. Chart bodies live in `components/charts/` and are loaded with `React.lazy`; `ScrollBarChart` there draws one fixed-width vertical bar per row (stacked via `stacks`), scrolling sideways inside a `ScrollArea` with the y-axis kept fixed (party stock); `BarLineChart` takes one or two `bars` plus a `line`, each with a `tone`, and adds a zero line when a value is below zero |
| `ScrollArea` | Horizontal scroll container (`label`, optional `onScroll(scrollLeft)`) with an affordance: edge fades and ‹ › `IconButton`s only on the side with hidden content (an ended one stays mounted, hidden and inert, so focus is kept) (a press scrolls 80% of the width), one nudge the first time it comes into view (none under reduced motion or when it fits); a focusable `role="region"` named by `label`, so arrow keys scroll it |
| `Switch` | On/off switch (`role="switch"`): `label` (accessible name + tooltip), `checked`, `onChange`, thumb `icon`, `tone` `accent` or `ai` (AI features only) |
| `ResizeHandle` | Vertical drag bar between two panels (`value`, `min`, `max`, `defaultValue`, `onChange(px)`, `edge` = side of the resized panel it sits on, `label`). Pointer drag (captured; `body[data-resizing]` turns off iframe pointer events and text selection while dragging), ←/→ 16px, Shift 64px, Home/End min/max, Enter or double-click resets. A `role="separator"` with aria values; hidden at ≤768px. Keep the width with `usePanelWidth` (localStorage, clamped) and apply it with `useCssVarWidth` |
| `ProgressBar` | A determinate progress bar for a running job (takes the surrounding text colour, e.g. inside a `Notice`) |
| `PageHeader` | The title row at the top of every page, with optional `actions` (secondary), `primary` (create action; bottom bar on phones), a `badge` beside the title and a muted `subtitle` under it (only for context shown nowhere else); `titleContent` replaces the title text in the header (not the phone top bar), e.g. the dashboard's business switch menu |
| `EmptyState` | "Nothing here" states: one short title and at most one action |
| `StatusChip` | Every status badge; tone comes from `status.ts` |
| `DocNumber` | Bill, challan and other document numbers, optionally linked; `wrap` lets a long code wrap in a narrow sidebar |
| `DataTable` | Read-only list data from an array of rows (column flags `align`, `mono`, `nowrap`, `hideOnMobile`; `tone(row)` colours that row's cell like `Td tone`, e.g. a negative stock count); `mobile` spec turns it into a two-line list on phones (`actionsPlacement: 'trailing'` puts row actions top-right instead of below). Pages its rows 25 at a time (`pageSize` to change; `page` + `onPageChange` make that page controlled, e.g. so a page can scope its bulk selection to the visible rows while Prev/Next still covers every row); pass `pagination={{ page, pageSize, total, onPageChange }}` when the server already returned one page. `rowLink={row => path}` makes rows clickable (overrides `onRowClick`) and makes the detail page's Prev/Next step through this table: the row and any `DocNumber`/`TextLink` in it pointing at that path carry the nav state. Server-paged challan/bill tables also pass `pagination.navSource` (their list args) so Prev/Next can fetch neighbouring pages. `selection={{ selected, onChange, isSelectable?, label? }}` adds a checkbox column (header selects/clears the selectable rows on the current page, partial state when some are) and a leading checkbox on phone items; selected rows get the accent-muted background; checkbox clicks never open the row |
| `BulkActionBar` | The bar for acting on selected rows (`count`, `noun` already in the right number, `onClear`, action `Button`s as children): "{count} {noun} selected", the actions and Clear. Renders nothing at 0. Sticky at the bottom of the content on desktop, fixed bottom bar (safe-area padded) on phones, with a spacer kept at the bar's measured height (ResizeObserver) so it never covers the last row; `role="region"` "Bulk actions". Pair it with `DataTable selection` and run the actions with `utils/runBulk` |
| `Pagination` | The pager under a table ("Showing 26–50 of 132", Previous, page numbers, Next; "Page 2 of 6" on phones). Hidden when everything fits on one page. `DataTable` renders it for you |
| `Table`, `THead`, `TBody`, `Tr`, `Th`, `Td` | Hand-built tables and editable grids (challan/bill item rows); `aria-label`/`caption` name the table; `Table dense` tightens cell padding for wide statement tables; `Tr variant="total"` marks a totals/balance row (top rule, heavier weight); `Tr stackOnMobile` stacks an editable grid row on phones (one divider per row; the page places cells with grid areas); `Td`/`Th` `tone` colours a value (balance due); `Table detail` uses DetailSection row insets (bill summary) |
| `Field` | Label + control + hint + error wrapper for one form control; `labelAction` for a link on the label row |
| `Input`, `Select`, `Textarea` | Form controls (forwardRef, work with `register()`); `size="lg"` on Input/Select for auth forms; `Input uppercase` for codes/GSTIN (display only); a number Input (`type="number"` or `inputMode` numeric/decimal) selects its value on focus so typing replaces it; Select draws the kit chevron |
| `DateInput` | Every date field: typed `DD/MM/YYYY` box + calendar (popover on desktop, bottom sheet with Done on phones); `value`/`onChange` IST day keys, `min`/`max`, `clearable`, `sheetTitle`; auto-wired by `Field`. In react-hook-form use `forms/FormDateInput`; in tests fill it with `test/pickDate`. Never `type="date"` |
| `MonthInput` | A month field (`YYYY-MM`): shows `December 2026`, opens the calendar's month grid; `min`/`max`; auto-wired by `Field`. Never `type="month"` |
| `Checkbox` | A checkbox with its own label |
| `Fieldset` | A titled group of related fields or checkboxes |
| `SearchInput` | The search box of a list page (icon, optional shortcut hint such as `/`); forwards its ref; content-sized outside a `FilterBar` (no fixed flex basis) |
| `FilterBar` | The wrapping row of search and filter controls above a list |
| `SegmentedControl` | A 2–6 option single-choice filter shown inline (All / Delivery / Return); radio group; `size="sm"` for a compact control under a chart |
| `RowActions` | A table/phone row's actions: one primary `Button` + a "More actions" menu for the rest (danger items supported; an item's `hint` shows a muted line under its label, e.g. why it's disabled); clicks never open the row |
| `Menu`, `MenuItem`, `MenuLabel`, `MenuDivider` | Dropdown menus (business switcher, profile, row actions, notifications; `Menu width="wide"` for notifications; `MenuItem unread` tints new items, `MenuItem tone="danger"` for Delete) |
| `Modal` | Dialogs; full-screen on phones |
| `Tabs`, `TabPanel` | Tab navigation within a page; optional `count` per tab; one sliding accent underline; `idPrefix` + `TabPanel` wire tab ↔ panel |
| `SwipeTabs` | The default for page tabs: `Tabs` + the active panel, which slides in the direction of travel and moves to the next/previous tab on a touch swipe (`idPrefix`, `panelClassName`, children = active content) |
| `SlideView`, `useSwipe`, `setSlideDrag` | The motion pieces behind them: a keyed slide between views (`viewKey`, `direction`, `dragRef`) and a touch swipe (`onPrev`, `onNext`, `onDrag`) for paged content such as weeks and months |
| `Spinner` | Loading state for a page or panel |
| `ErrorMessage` | API/load errors with optional retry |

Detail pages are composed from `components/DetailPageShell` (`DetailPageShell`, `DetailSection`, `DetailField`), which is built on this kit — see "Detail page" in the skill.

```tsx
<DetailPageShell title="Mehta Builders" status="active"
  backTo="/parties" backLabel="Parties" tabs={TABS} activeTab={tab} onTabChange={setTab} idPrefix="party"
  summary={[{ label: 'Code', value: 'MEHT', mono: true }]}
  actions={{ edit: { onClick: openEdit } }}>
  <DetailSection title="Contact"><DetailField label="Email" value={undefined} /></DetailSection>
</DetailPageShell>
```

Formatters for amounts and dates live in `src/utils/format.ts` (`formatMoney`, `formatDate`, `formatDateTime`, `formatMonth`, `formatMoneyCompact`), not in the kit. The muted "Not added" placeholder for a table cell is the kit `NotAdded`.

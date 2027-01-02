# List pages

Every list (parties, bills, challans, inventory, transactions, purchases, agreements, quotations,
notes, team, year close) is built from the same frame, toolbar and rows, so search, filters,
figures, tools and paging are always in the same place. Phones first; desktop keeps its table.

## Anatomy

| Part | Phones (≤768px) | Desktop | Code |
|---|---|---|---|
| Create | "New" in the top bar (one tap, or a sheet with `choices`) | Create button(s), last in the header | `ListPage create` / `primary` → `PageHeader`, `CreateButton` |
| Tabs | List tab(s) first, **Overview** last (`?tab=overview`) | The page's own tabs, if any | `ListPage tabs` |
| Figures | On Overview | Above the list | `ListPage figures` (a `SummaryStrip` or cards) |
| Tools, reports | Written out as rows on Overview (`ActionList`) | Labelled menus "Tools", "Reports" | `ListPage menus` |
| Search + filters | Pinned: search + filter button, then one row of chips | One `FilterBar` row | `ListToolbar` |
| Rows | Edge to edge, three lines | Table | `DataTable mobile` in `Card padded={false} flush` |
| Selection | "Select" on the count line, then checkboxes and the bulk bar | Checkbox column | `DataTable selection`, [bulk-actions.md](bulk-actions.md) |

No ⋯ in the phone top bar and none on phone rows: a row opens the record, where every action is
([detail-pages-ui.md](detail-pages-ui.md)). A row keeps a button only for its next step (Send on a draft
bill, Confirm on a draft challan). Desktop rows keep their `RowActions` menu.

## Search and filters (`ListToolbar`)

- `filters` is one list for both layouts. A choice filter's first option means "no filter".
- `quick` (one per list): the filter used most, usually status. Phones show its options as chips.
- The others open from the filter button in a sheet. Filters apply as they are picked; the sheet's
  button counts what is left ("Show 12 bills"). "Clear all" clears the sheet's filters.
- A sheet filter in use shows as a chip with ✕ in front of the quick ones, and in the button's badge.
- `kind: 'dates'`: a from/to range. `required`: always set (a month, a year), its chip opens the sheet.
- A filter that narrows the list now is always in the accent colour: its chip on phones, its Select or
  date box on desktop. A `required` one always is.
- **Sort** is a choice filter too, last in the list, from `useListSort` (`hooks/useListSort.ts`). Its
  first option is the list's own order. Build the options with `dateSorts`, `numberSorts`,
  `nameSorts`, `amountSorts` and `updatedSort`, so they read the same everywhere, and offer only
  what the list shows. Rows with no value come last. Put `sort.value` in the filters key.
  - Server-paged (challans, bills, purchases, quotations): give the backend field name and spread
    `sort.args` into the page request (fields: backend `global-search.md`).
  - Loaded in full (parties, inventory, transactions, notes, agreements, employees, not billed):
    give a function that reads the row and pass the filtered rows through `sort.apply`.
  - Headings (desktop): pass `useListSort` a second argument, column key → field name or function, and
    `sort={sort.header}` to the table. A click sorts, another reverses; numbers start with the
    biggest. Give a column that has a Sort option the same field or function as the option, so both
    show one sort. Leave out actions and columns with nothing to compare.
  - Phones: rows with a `date` block need nothing more. A list with a day `group` keeps it
    only while `sort.byDate`; otherwise show the date in `meta`.
  - Year close sorts by its headings only. No sort on holidays, assistant feedback and reports: short or fixed-order lists.
- `count` and `noun` feed the sheet button; leave `count` undefined while loading.

## Rows (`DataTable mobile`)

1. `title` (who or what) with `value` on the right (the one figure people scan for, mono)
2. `subtitle`, with `badge` on the right
3. `meta` parts joined by " · ", with `actions` on the right

`date` puts the row's own date in a block left of the lines (big day, month, and the year when it is
not this one): challans, bills, transactions and purchases. It works in any sort order. Don't repeat it in `meta`.

`group` puts rows under a heading while its text stays the same (a day, a month); the rows must
already be sorted by it. Use `date` or a day `group`, not both. `noun` gives the count line ("62 bills").

## Loading

- The frame, tabs, search and filters show at once; only the rows are bones (`DataTable loading`).
- `refreshing`: while a new page, search or filter loads, the old rows stay, dimmed.
- A name that comes from another request (a challan's party) is `<Skeleton shape="text" />` until it
  is here, never "Unknown".
- A detail page opened from a list shows the list's row straight away (`useListedRecord`) and
  swaps in the full record when it arrives.
- Sections and tabs without a `DataTable loading` use `SkeletonRows`.

## Adding a list

`ListPage` → `ListToolbar` → `ErrorMessage` or `Card padded={false} flush` with a `DataTable`
(`noun`, `loading`, `refreshing`, `rowLink`, `mobile`, `empty`) → `BulkActionBar` if it has bulk
actions. Copy `pages/PurchasesPage.tsx` (small) or `pages/BillsPage.tsx` (tabs, bulk, server paging).

## Tests

`components/ListPage.test.tsx`, `ui/ListToolbar.test.tsx`, `ui/ActionList.test.tsx`,
`ui/DataTable.test.tsx`, `ui/CreateButton.test.tsx`, `hooks/useListedRecord.test.tsx`, and each page's test.

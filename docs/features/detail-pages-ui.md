# Detail pages, forms and actions

One skeleton, one action model and one edit model for every detail page (party, agreement, challan, bill, note, item, employee, payment, business). Every page is on it (epic fe#63); the old `headerActions`, `sidebar`, `DetailField editable` and `EditableField` are gone.

## Page skeleton

1. Top row: back link + Prev/Next (`recordNoun`).
2. Header: title, status chip, **one primary action**, **Edit**, **More** (`ActionMenu`).
3. **Summary strip** (`summary`): 3–5 read-only key facts; 2×2 on phones.
4. Tabs, fixed order: **Overview** (most-used sections first, "Record info" — IDs, created/updated, created by — last) → related lists with counts → **History** (always last).
5. No sidebar: its content moves to the summary strip or Overview, so phones read in the same order as desktop.

```tsx
<DetailPageShell
  title={bill.billNumber} status={bill.status} recordNoun="bill" backTo="/bills" backLabel="Bills"
  summary={[
    { label: 'Total', value: formatMoney(total), mono: true },
    { label: 'Balance due', value: formatMoney(due), mono: true, tone: due > 0 ? 'negative' : undefined },
  ]}
  actions={{
    primary: { label: 'Record payment', onClick: () => setRecording(true) },
    edit: { onClick: () => setEditing(true) },
    more: [{ id: 'delete', label: 'Delete', tone: 'danger', onSelect: remove }],
  }}
  locked={issued ? 'Issued bills change only through notes' : undefined}
  tabs={tabs} activeTab={tab} onTabChange={setTab} idPrefix="bill"
>
```

## Moving through a list (`RecordDeck`)

Every "3 of 25 ‹ ›" page is wrapped in one component at its route (`App.tsx`); the page only renders its content:

```tsx
<RecordDeck param="challanId" noun="challan"><ChallanDetailPage /></RecordDeck>
```

- The page reads its id with `useRecordParam('challanId')` (`components/recordCard.ts`), never `useParams`: on phones the next and previous records are real pages behind the open one, each with its own id. They load 400 ms after the open record.
- **Phones**: a slide on the top of the page (`RecordSwipeZone`: the counter row, title, summary, tiles) moves the card and uncovers the neighbour behind it, which grows and clears from its blur the further the finger goes. The neighbour then becomes the open page without mounting again, and the one just left waits behind. The arrows use the same slide. The counter row and the bottom action bar do not move. The tabs below keep their own slide (tab to tab).
- **First and last record**: the card stretches, uncovers "That’s the last challan", waits 0.9 s and springs back.
- Past the loaded page of a server-paged list, the adjacent list page is fetched (`hooks/useRecordStep.ts`, shared with `RecordPager`).
- Only the open card (`useCardActive()`) may touch what the whole screen shares: page title, back target, bottom bar (`PhoneActionBar` draws in the deck's slot, outside the cards), assistant context, tab ids. A new page-level side effect in a detail page needs the same check.
- Transforms and stacking apply only while a card moves (`data-moving`): at rest they would trap the page's dialogs. The open card moves with `left`, and the blur is a veil that fades out over it: a transform, filter, clip or `will-change` still on the card (or under it) when it stops makes Safari redraw its text up to a pixel off, seen as a jitter. Check changes here with a screen video in WebKit; screenshots do not show it.
- Desktop, reduced motion, or a record not opened from a list: the record changes at once; the page still remounts per record.

## Action model

- `actions.primary`: the one most-used action for the record's state (Confirm, Record payment, Issue, Adjust stock). `disabled` + `disabledReason` keeps it focusable and shows why.
- `actions.edit`: opens the record's form in a `FormDialog`. Omitted on records that are never edited (bills).
- `actions.more`: everything else (`ActionItem[]`). Destructive items (`tone: 'danger'`) are always listed last.
- `locked`: why the record cannot change (issued, cancelled, closed year). Shows a "Locked" chip and the reason under the title, and hides Edit.
- **Phones** (`PHONE_QUERY`, ≤ 768px): the primary sits in a fixed bottom bar (`role="toolbar"`, "Actions"). Edit, Call (`actions.call`, a phone number) and `more` are a row of labelled tiles under the summary (`ActionTiles`): up to four; past that three and a "More" tile that opens the rest in a sheet. Danger items come last, unavailable ones go to the sheet where the reason fits. `ActionItem.icon` and `short` (one or two words) are for the tile. The top bar holds only back and the title. The bottom bar hides while any `Modal` is open (`body[data-modal-open]`) and sets `body[data-action-bar]` so toasts sit above it.
- **Phones, order**: the "‹ 3 of 25 ›" row (only when opened from a list), status chips, the locked reason, the summary (its `lead` fact large on its own row, else the first), the tiles, tabs. `DetailField` puts label and value side by side.
- **Loading**: a record opened from a list shows the list's row at once (`useListedRecord`); without one the shell draws the page's shape in bones.

## Edit model

- No inline click-to-edit. One Edit opens the entity's form, prefilled, in `FormDialog` (dialog on desktop, full screen on phones).
- Gated entities (challan, agreement) save through `useChangeGate` (dry run → `ChangeImpactDialog` → write).
- Bills have no Edit (drafts: Refresh; issued: notes). Business edits per section (contact and address, billing settings, document text), each a short form.
- Non-field actions (status changes, Adjust stock, Change rates, Add site, downloads, send) are actions, not Edit.

## Forms

- `FormDialog` (`components/ui`): `formId` (Save is `type="submit" form={formId}`), `submitLabel` ("Save party"), `isSaving`, `isDirty`, `error`. Any close of a dirty form asks "Discard changes?" (Keep editing / Discard); closing is ignored while saving. `onSkip` adds Skip for a run of forms (same dirty check). The form renders no Cancel/Save of its own.
- `FORM_MODE` (`components/forms/formUx.ts`, spread into `useForm`): validate on blur, re-validate on change once a field has an error. Never disable Save.
- Failed submit: `handleSubmit(onValid, e => focusFirstError(e, setFocus))` and `<FormErrorSummary errors labels show={submitCount > 0} setFocus />` at the top of the form.
- Layout: one column; short related fields share a row (dates, qty + unit); a long form groups its fields in `Fieldset`s with a one- or two-word legend; required first, optional in a closed `MoreDetails` section.
- `MoreDetails` (`components/forms`): full-width button with an arrow. `items` (label + shown value of each field inside) makes the line under its name: the field names, or the values once something is filled. Never put a required field inside. A failed save, or a line of the error summary, opens it (`openSectionOf` in `formUx.ts`, by the field's `name`).
- Units sit in the box, not in the label: `<Input money>` (₹, commas after you leave the box), `suffix="%"`, `suffix="days"`. The form value stays a plain number.
- Small counts (days, hours): `<Input stepper>` for − and +. Two to four short choices: `FormChoice` tap buttons; longer or changing lists stay a `Select`.
- An amount or count that may be left out: `register(name, BLANK_IS_ZERO)` with a grey `placeholder="0"`.
- Rules without their own message get a plain one from `src/lib/zodMessages.ts` ("Fill this in", "Must be 0 or more").
- Phones: `inputMode` (`decimal`, `numeric`, `tel`, `email`), `autoComplete`, 16px inputs, 44px targets.
- After a successful save: `useToast().show('Party saved')`.

## Per-page structure

| Page | Summary | Primary | More | Tabs |
|---|---|---|---|---|
| Party | Outstanding · Credit score · Active sites · Phone | Record payment | Pay out, New site, New agreement, Download statement, Share link | Overview · Sites & agreements · Bills & notes · Payments · Statements & share links · History |
| Agreement | Party (site address under it, else site code) · Period · Rate items · Pieces at site | Change rates (active) | Set status | Overview · Site items · Challans · History |
| Challan | Type · Date · Party · Agreement · Pieces | Draft: Confirm; confirmed: Download PDF | Draft: Download, Delete draft; confirmed: Cancel challan | Overview (items first) · History. Edit = `ChallanEditForm` (date, items, loss lines, transport, notes) in one gated `PUT /challans/:id`; locked when cancelled or in a closed year. Half of a site transfer uses `useChallanTransfer` instead ([site-transfer-ui.md](site-transfer-ui.md)) |
| Bill | Total · Balance due · Due date · Period | Draft: Send; issued and unpaid: Record payment (`PaymentForm defaultBillId`); else Download invoice | Download, Email, Mark as sent / Cancel (draft), New credit/debit note | Overview · Payments ("For this bill" = this bill's share of each payment) · Notes · History |
| Note | Amount (±) · Bill · Type · Note date | Draft: Issue; issued: Send | Download, Cancel | Overview · History |
| Item | Available · Rented out · Total · Rate per day | Adjust stock | Delete | Overview · Quantity timeline (`pages/inventory/StockTimeline.tsx` over `GET /inventory/:id/timeline`: date, movement, party · site link, challan link, in/out of the yard signed and coloured, yard balance after the row, note; from/to date filter) · History |
| Employee | Designation · Phone · Salary · Days present this month | — | Delete | Overview · Attendance · Salary · History |
| Payment | Amount · Party · Bill (one-bill payments) or Site · Date · Method | — | Delete payment | Overview (Payment with Site + Split "Automatic"/"Set by hand", "Applied to" table + Advance) · History. Edit = `PaymentEditForm` (amount capped at bill balance + this payment only for a one-bill payment, date, method, reference, notes, site) via `PATCH /payments/:id`; locked when that bill is cancelled or the date is in a closed year of its site. See `payment-allocation-ui.md` |
| Purchase | Total · Supplier · Bill date · Stock (added or not) | — | Delete purchase | Overview (items, charges, GST) · History. Edit = `PurchaseDialog` (`PurchaseForm`); Edit and More show to owner, manager and accountant only |
| Business | GSTIN · State code · Billing cycle | — | — | Overview (section Edits) · History |

## List pages

- Frame, toolbar, rows and loading: [list-pages-ui.md](list-pages-ui.md).
- The phone bar steps aside while a bulk selection bar is showing (`body[data-bulk-bar]`) or a Modal is open.
- Summary strips: Bills (`BillsSummary`: outstanding, overdue bills, billed and collected this month) and Challans (`ChallansSummary`: drafts to confirm), read from the dashboard summary / nav-count queries; facts the role cannot read are left out.
- Every create flow is a `FormDialog` (party, agreement, item, payment, bill, challan with its delivery/return `variant`). Bulk generate stays a `Modal`: its submit label counts the selected agreements.
- The dashboard keeps `StatCard` for its KPI tiles (icons, meters, highlight); `SummaryStrip` is for compact facts on list and detail pages.

## Kit pieces

`SummaryStrip`, `ActionMenu` (+ `ActionItem`), `ActionTiles`, `BottomSheet`, `PhoneActionBar`, `FormDialog`, `FormErrorSummary`, `ToastProvider` / `useToast`, `Modal footer`, `Icon "edit"`; hook `useMediaQuery` + `PHONE_QUERY` (`src/hooks/useMediaQuery.ts`).

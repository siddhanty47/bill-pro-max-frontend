# Bill generation UI

Single and bulk bill forms on the Bills page, and the "Not billed" tab. Bulk generate is under Tools
on desktop and under **New** on phones (also under Tools on Overview). `BulkBillProgress` shows each
batch: one that ends without failures closes after 5 s, one with failures stays until dismissed.

## GST (tax mode)

GST follows the site (place of supply): same state as the business → CGST + SGST, another state →
IGST. Business state = `business.stateCode`, else its GSTIN; site state = the site's `stateCode`,
else the party GSTIN.

- **Single bill** (`components/forms/BillForm.tsx`): picks the mode from the chosen agreement's site
  and shows it in the "Tax mode" select; the user can override it, and the form sends `taxMode`.
- **Bulk** (`components/forms/BulkBillForm.tsx`): no tax mode select. It shows SGST, CGST, IGST and
  discount fields (prefilled from business defaults) and sends all three rates **without**
  `taxMode`; the backend derives the mode per agreement (`bill-pro-max-backend-v2/docs/features/gst-tax-mode.md`).
  Each agreement row shows the GST it will get: "CGST + SGST", "IGST", or
  "CGST + SGST (state not set)" when either state is missing.

## Not billed tab

Bills page tabs "All bills" / "Not billed" (`?tab=not-billed`, `month=YYYY-MM` in the URL;
`pages/bills/notBilled/`). For an ended month (picker: last 12 ended months, default last IST month)
it lists `GET /bills/not-billed` rows: party, site, days not billed (`1–30 Nov`, "+N more gaps"
when there is a hole between bills), why (No bill / Part-billed / Could not price, Closed tag,
Skipped + reason), estimate (or the pricing error). Filter All / To bill / Skipped.

- **Generate bill** on a row → `POST /bills/generate` for the row's range, bill date = range end.
  Ticked rows → **Generate N bills** → `bulk-generate` with each agreement's own `billingPeriod`.
  **Generate all N** (two or more rows that can be billed, none ticked) asks first, then sends every
  row the filter shows that can be billed. Failed and skipped rows can't be ticked. Generation is queued; the page's `BulkBillProgress`
  shows it, the queued rows stay disabled, and the list reloads when the batch ends (own
  `NotBilled` tag: every load prices each site, so it never follows the `Bill` tag).
- A row whose first day already has a **cancelled** bill can't be generated until that bill is
  deleted; it names and links the bill (`blockedBy`).
- **Skip** (row menu) asks for a reason (`SkipDialog`, ≤ 200) and hides the site for that month
  only; a skipped row shows **Undo**. Skip/undo invalidate `NotBilled`, `Dashboard`, `AuditLog`.
- Reminder: the tab count, the Bills nav pill ("N to bill" when nothing is overdue; overdue wins)
  and the dashboard `NotBilledNotice` ("N sites not billed for November · Review") all read
  `notBilledLastMonth` from nav counts (the same rows the tab counts, without pricing them). Backend rules: `bill-pro-max-backend-v2/docs/features/bill-integrity.md` → Not billed.

## Tests

`BillForm.test.tsx`, `BulkBillForm.test.tsx` (payload has no `taxMode` and all three rates; per-row
GST labels), `pages/bills/notBilled/*.test.ts(x)` (rows, filters, generate one / ticked, skip and
undo, months), `BillsPage.test.tsx` (tab), `pages/dashboard/NotBilledNotice.test.tsx`.

# Payment allocation (UI)

A receipt pays the party's dues by itself: the old balance first, then bills oldest due date
first, one bill at a time. A receipt tagged to a site pays that site's dues first, then the
party's other dues. Nobody marks a bill paid or partial by hand.
Money left over is shown as "Left for later bills": it pays them when they are issued. Money the
user marks as an **advance** is not a payment: it is held in the party's deposits and never pays
bills (`security-deposits-ui.md`). Backend rules (order, frozen years, locks, when it re-runs):
backend `docs/features/payment-allocation.md`.

## Data

- `Payment.allocations?: PaymentAllocation[]` — `{ billId?, billNumber?, openingSite?, siteCode?, amount, source: 'auto' | 'manual' }`. A row pays either a bill (`billId`) or an old balance (`openingSite`, `null` = the party's own address). `billNumber`/`siteCode` come only on a single payment.
- `Payment.allocationMode?: 'auto' | 'manual'`, `Payment.unapplied?` (left for later bills; on lists and single payments).
- `CreatePaymentInput.allocations` / `UpdatePaymentInput.allocations` send a hand-set split (`PaymentAllocationInput`); `UpdatePaymentInput.allocationMode: 'auto'` goes back to automatic.
- A legacy payment with only `billId` reads as one hand-set row; the backend saves it as a split on its next run.

## API (`src/api/paymentApi.ts`)

| Hook | Endpoint | Use |
|---|---|---|
| `usePreviewAllocationMutation` | `POST /payments/allocation-preview` | "Applies to" in the payment form (saves nothing; `{ rows, unapplied }`) |
| `useGetOpenDuesQuery` | `GET /payments/open-dues?partyId=` | Change split rows; party page old-balance paid hint. Tags `Payment`, `Bill`, `Party` |

Create, update and delete invalidate `Bill` as before, so bill statuses refresh after any receipt.

## Screens

- **Payment form** (`components/forms/PaymentForm.tsx`): no bill picker. For a receipt with a party and amount it shows `AllocationPreview` ("Applies to": Pays / Site / Due / Amount / Covers Full or Part, plus a "Left for later bills" row), refreshed 300 ms after the last change. "Change split" opens `AllocationEditor` (one amount box per open due, "Assigned ₹x of ₹y", "Back to automatic"; over the payment → danger notice and the form does not save). Paid out (`payable`) never has a split. `defaultBillId` (from a bill page) locks the site to the bill's site and sends `billId`, which pays that bill only.
- **Payment page**: Site always shown; "Split" = Automatic / Set by hand (receipts); "Applied to" section (bill number linked to the bill, or "Old balance"; site; amount; "Left for later bills" row). The summary names a Bill only for a one-bill payment (legacy `billId`, or one hand-set bill row); that bill caps the edit amount and drives the cancelled-bill and closed-year locks.
- **Bill page**: an unpaid issued bill's primary action is **Record payment** (`FormDialog` + `PaymentForm defaultBillId`). The Payments tab shows "For this bill" (this bill's share of each payment) beside the full payment amount.
- **Bills list**: no Mark paid. Status menus offer only draft → sent / cancelled (`canChangeStatus`).
- **Site money**: site statements carry transfer rows ("Used for bill B-1, site B" / "From site A: bill B-1", ledger `kind: 'transfer'`); "Outstanding by site" adds a **Moved between sites** column (`SiteMoney.transferred`) when any site has some.
- **Party page**: the Opening balance field hints "₹x paid" (Σ amount − left of the open-dues opening rows).

## Files

| File | What |
|---|---|
| `src/components/payments/allocationLabels.ts` | `dueKey`, `dueName`, `siteName`, `SplitDraft`, `splitTotal`, `SPLIT_TOO_BIG` |
| `src/components/payments/AllocationPreview.tsx` | Read-only "Applies to" table |
| `src/components/payments/AllocationEditor.tsx` | "Change split" table |
| `src/pages/PaymentDetailPage.tsx` | Applied to, Split, one-bill rule (`soleBillId`) |
| `src/pages/BillDetailPage.tsx` | Record payment primary, For this bill column |
| `src/utils/billStatus.ts` | `canChangeStatus` (draft → sent / cancelled only) |

## Tests

`AllocationEditor.test.tsx`, `PaymentForm.test.tsx`, `paymentApi.test.ts`, `PaymentDetailPage.test.tsx` (split, one bill, several bills), `BillDetailPage.test.tsx` (Record payment, share), `BillsPage.test.tsx` (no Mark paid), `PartyDetailPage.test.tsx` (old balance paid), `billStatus.test.ts`.

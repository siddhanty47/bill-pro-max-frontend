# Security deposits (UI)

Money a client hands over per site and that is held apart from billing: a **security deposit** or an **advance** (`purpose`), recorded, refunded, or adjusted against dues. Held money is **never** part of outstanding and never pays bills by itself; an adjustment becomes a normal payment ("From deposit"). Backend rules: `bill-pro-max-backend-v2/docs/features/security-deposits.md`.

## API (`src/api/depositApi.ts`, tag `Deposit`)

Base `/businesses/:businessId/parties/:partyId/deposits`.

| Hook | Call | Invalidates |
|---|---|---|
| `useGetPartyDepositsQuery` | `GET /` → `PartyDeposits` (`entries`, `summary.sites[]` one row per site and purpose, `summary.totalHeld` (security), `summary.advanceHeld`) | provides `Deposit` (+ `{ Deposit, id: partyId }`) |
| `useRecordDepositMutation` | `POST /` (`kind: 'received' \| 'refunded'`, `purpose?`) | `Deposit`, `AuditLog`, `Dashboard` |
| `useAdjustDepositMutation` | `POST /adjust` → `{ deposit, payment }` | `Deposit`, `Payment`, `Bill`, `Party`, `AuditLog`, `Dashboard`, `YearClose` |
| `useUpdateDepositMutation` / `useDeleteDepositMutation` | `PATCH` / `DELETE /:depositId` | same as adjust (an adjusted entry moves its payment) |

Types in `src/types/index.ts`: `Deposit`, `DepositKind`, `DepositPurpose`, `DepositSiteSummary`, `DepositSummary`, `PartyDeposits`, `RecordDepositInput`, `AdjustDepositInput`, `UpdateDepositInput`; `Payment.depositId?`, `PortalSummary.depositHeld?` / `advanceHeld?`, `PortalPayment.fromDeposit?`, `LedgerStatementData.depositHeld?` / `advanceHeld?`, `DashboardSummary.depositsHeld?`, `DepositsHeldData`.

## Party page

- **More → Record deposit** switches to Overview and opens the form (the dialog lives in the section).
- `pages/party/PartyDepositsSection.tsx` (Overview, after "Outstanding by site"): card **Deposits** (site, held as Security deposit / Advance, agreed, received, refunded, adjusted, held, short; subtitle "Total held ₹X · Advances ₹Y") and card **Deposit history**. Hidden while the party has no entries and no agreed amount. Rows with held > 0 have **Refund** and **Adjust against dues** (an advance row refunds / adjusts the advance: "Refund advance", "Adjust advance against dues", `purpose: 'advance'` sent); history entries of an advance read "Received, advance"; entries have **Edit** (with the entry's change history) and **Delete** (confirm; an adjusted entry deletes its payment).
- The section renders one stable tree (cards + dialog), so a dialog opened before the list loads never remounts and keeps what was typed.
- `components/forms/DepositForm.tsx` (inside `FormDialog`): site (locked when opened from a row or editing), amount, date, method + reference (not for adjustments), notes. Refund/adjust amount ≤ held (edit: held + the entry's own amount), message `Only ₹X held for this site`. Refund shows **Refund all**; adjust shows held + site dues, the note "Lowers what the party owes on this site." and "This leaves the party in credit." when the amount exceeds dues. One submit at a time (a ref guard), so a double tap sends one request.
- Dues per site come from the page's outstanding-by-site query (`duesBySite`, key = site code, `''` = default site).

## Elsewhere

- **Recording an advance**: the payment form (Payments page, party page Record payment) shows **Record as: Payment / Advance** for money received (`PaymentForm onSubmitAdvance`; not on a bill page). Advance posts `POST /deposits` with `kind: 'received', purpose: 'advance'` and shows no "Applies to" preview.

- **Payments**: `typeLabel` reads "From deposit" for a payment with `depositId` (list, party list, CSV, detail). The payment detail page is `locked` ("Made from a security deposit: change it from the party's deposits": no Edit, Delete disabled) with a link "Manage in party deposits".
- **Ledger preview**: rows "Security deposit held (not in balance)" and "Advance held (not in balance)" under the closing balance when > 0 (held at the period end). Deposits-held report: "Held as" column.
- **Share portal**: stats "Security deposit held" and "Advance held" when > 0; adjusted payments read "From your deposit".
- **Dashboard**: tile "Deposits held" (amount, "N parties") when > 0.
- **Reports**: `deposits-held` (payments category): checkbox "Include sites with nothing held" (`all=true`), preview `DepositsHeldPreview`, PDF/CSV/Excel.

## Tests

`api/depositApi.test.ts`, `components/forms/DepositForm.test.tsx`, `pages/party/PartyDepositsSection.test.tsx`, plus cases in `PartyDetailPage`, `PaymentDetailPage`, `PaymentsPage`, `SharedPortalPage`, `DashboardPage`, `LedgerPreview`, report registry / fields / previews tests.

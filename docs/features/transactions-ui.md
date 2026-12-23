# Transactions UI

"Payments" is shown as **Transactions**: every rupee in or out, with its kind and money account.
Backend rules (kinds, ledger kinds, balance formula, access): backend
`docs/features/transactions.md`.

## Routes

- `/transactions` (list, `PaymentsPage`) and `/transactions/:paymentId` (`PaymentDetailPage`,
  back link "Transactions", Prev/Next noun "transaction").
- `/payments` and `/payments/:paymentId` redirect there (`PaymentRedirect` in `App.tsx`), keeping
  the query, so old bookmarks, shared links and assistant links still open.
- The API stays `/businesses/:id/payments`.

## Kinds

- `utils/transactionKind.ts`: `KIND_LABEL` (Receipt, Deposit received, Deposit refunded, Deposit
  adjusted, Supplier payment, Client payout, Expense, Salary, Other income, Owner money, Transfer)
  and `kindOfPayment(p)` (a row saved before kinds existed: deposit → Deposit adjusted, money in →
  Receipt, money out for a purchase → Supplier payment, else Client payout).
- The list's Type column, Type filter (kinds present in the list), phone meta and CSV use the
  kind label (`typeLabel` in `pages/payments/paymentsCsv.ts`).

## Accounts

- `api/accountApi.ts`: `getAccounts({ businessId, includeArchived? })` (tags `Account` and
  `Payment`, so balances refresh after any payment change), `createAccount`, `updateAccount`,
  `archiveAccount` (invalidate `Account`, `AuditLog`). Tag `Account` is in `baseApi`.
- **Balance strip** (`pages/payments/AccountBalances.tsx`): one compact `StatCard` per active
  account (`FitAmount` balance, note Cash/Bank), region "Balance". Hidden when accounts can't be
  read (staff, viewer: 403), and then the Account filter and column are hidden too.
- **Account field** on Record payment (`PaymentForm`) and Edit payment (`PaymentEditForm`), via
  `components/accounts/useAccountChoice.ts` + `AccountSelect.tsx`:
  - New payment: the last account used in this browser for the business
    (`hooks/useLastAccount.ts`, localStorage `bpm:lastAccount:<businessId>`), else the default
    account for the method (cash → default cash, else default bank). After a method change it
    follows the method until the user picks an account. Saving remembers the account.
  - Edit: starts on the payment's account; an archived one is listed as "Name (archived)" only
    for that payment. A payment saved before accounts shows "Choose account" and sends no
    `accountId` unless one is picked. A deposit adjustment has no account field.
  - Hidden when accounts can't be read; the backend then picks by method.
  - Deposits received/refunded (party deposits, an advance from the payment form, agreement "Received now") carry an account and show on Transactions as "Deposit received" / "Deposit refunded"; they are changed only from the party's deposits (`security-deposits-ui.md`).
- **Business settings → Accounts** (`components/accounts/AccountsSection.tsx`): table of name
  (default marked), kind, opening, from, balance. Owner only: New account, Edit (name, opening
  balance, opening date; kind fixed), Make default, Archive (backend refuses a default account;
  the message shows in a `Notice`). Form: `AccountForm.tsx` in a `FormDialog` ("Save account").

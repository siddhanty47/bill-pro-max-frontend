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

## Entries with no party (expense, other income, owner money, transfer)

- **New entry** menu (`ActionMenu` "New entry" beside Record payment on `PaymentsPage`): Expense,
  Other income, Owner money (owner only), Transfer. Shown to owner, manager and accountant
  (`hooks/useBusinessRole.ts`); staff and viewers see none. `?new=expense` (also the phone "+"
  sheet tile "Expense", `requires: 'editMoney'`) and the other entry kinds open the form once the
  role is known. Saving toasts "Expense saved" (the kind label).
- **Form** `components/forms/CashEntryForm.tsx` in a `FormDialog` ("New expense" / "Save
  expense"; edit "Edit expense"):
  - Expense / other income: Category (business list via `utils/categories.ts` `categoriesOf`,
    defaults when unset; an edited entry keeps a category that left the list), Amount, Date,
    Method, Account, Payee, Reference, Notes.
  - Owner money: `SegmentedControl` "Direction" (Money in / Money out; new only), Amount, Date,
    Method, Account, Reference, Notes.
  - Transfer: From account (default cash), To account (default bank), Amount, Date, Reference,
    Notes; one account twice → "Pick two different accounts".
  - New: `useCreateCashEntryMutation` (`POST /payments/entries`); edit:
    `useUpdateCashEntryMutation` (`PATCH /payments/entries/:id`, no kind/direction). Both
    invalidate `Payment`, `Account`, `Dashboard`, `AuditLog`.
- **List**: the Party column (and phone subtitle, CSV) shows `Category · Payee` for an expense or
  other income, `From → To` for a transfer, "Owner" for owner money. Type Expense or Other income
  adds a Category filter (categories in the list). Search also matches category and payee.
- **Detail**: summary Amount, Category / Direction / `From → To`, Date, Method; section "Entry"
  (Type, Category, Payee, Direction, From/To or Account, Reference). Edit opens `CashEntryForm`;
  Delete under More ("Delete expense"). Owner money: Edit and Delete for the owner only.
- **Business settings → Expense categories / Income categories**
  (`components/accounts/CategoriesSection.tsx`, below Accounts): each list (defaults when unset).
  Owner: each category is a ghost `Button` with a close icon ("Remove Rent"; the last one can't be
  removed) and "Add category" (Input + Button; a case-insensitive duplicate → "Each category
  once"). Each change PATCHes only `settings.expenseCategories` or `settings.incomeCategories`.
  Managers and accountants see the lists; staff and viewers see nothing.
- **Page totals** (`pages/payments/fyTotals.ts`: "Received" / "Paid out" / "Net" this FY and the
  month bar) leave out transfers (money only moved between accounts) and owner money.

## Salary

Backend rules: `docs/features/transactions.md` → "Salary" (month status, advances carry forward,
owner/manager only).

- **Employee Salary tab** (`pages/EmployeeDetailPage.tsx`, below Breakdown, for the month in
  `MonthNav`): `pages/employee/SalaryPayments.tsx` over `api/salaryApi.ts`
  (`GET /employees/:id/salary?month=YYYY-MM`, tags `Attendance:<id>`, `Employee:<id>` (a rate
  edit changes what was earned) and `Payment`). It shows even with no salary type, so payments
  already made stay correctable.
  - "Salary status" section: `StatusChip` Paid / Part paid / Due (`due` is danger in
    `ui/status.ts`) / Nothing earned, then Earned, Carried from last month (only when an earlier
    overpayment carried in), Paid, Due, Carries to next month (only when paid beyond what was
    earned). A failed load shows `ErrorMessage` with Try again.
  - "Salary payments" card: date, type (Salary or an `Advance` chip), account, amount; row
    actions Edit (`PATCH /salary/payments/:id`) and Delete (confirm, then the generic
    `DELETE /payments/:id`).
  - Active employees with a salary type get **Pay salary** (Amount starts at Due; disabled with "Nothing due" at 0)
    and **Salary advance** (Amount starts empty, sends `advance: true`). Form
    `components/forms/SalaryPaymentForm.tsx`: Amount, Date, Method, Account, Reference, Notes.
    Toasts "Salary saved" / "Advance saved". Saves invalidate `Payment`, `Account`,
    `Dashboard`, `AuditLog`.
  - `?tab=salary&month=YYYY-MM` opens the Salary tab on that month.
- **Transactions list**: a salary row is named `Ramesh · November 2026`, an advance
  `Ramesh · advance, November 2026` (`utils/transactionKind.ts` `salaryRowName`; the name is the
  row's `payee`, so it shows for accountants and for removed employees).
- **Detail**: summary Amount, Month, Date, Method; section "Salary" (Employee, Month, Advance,
  Account, Reference). Locked: "Paid from the employee's salary: change it from the employee's
  month"; no Edit or Delete. Owner and manager see the employee as a link to
  `/team/employees/:id?tab=salary&month=…`; others see the name only.

# Billing UI: bill integrity, change gate, notes, year close, bulk, stock

Detail lives in the DEEP docs `match.mjs` lists and `CLAUDE.md` "Bill Integrity", "Credit/Debit Notes", "Year Close". Money and locking bugs default to **important**.

- **FE-BIL-01** Issued bills (status ∉ {draft, cancelled}) are frozen in the UI: no delete, regenerate, refresh or back-to-draft action offered. Row menus show only allowed moves.
- **FE-BIL-02** Every bill amount, balance and note total goes through `utils/billMoney.ts` (`effectiveAmount`, `balanceDue`, `signedMoney`, `noteSign`); no `bill.totalAmount - bill.amountPaid` math in components.
- **FE-BIL-03** Backend-gated challan/agreement mutations are called through `useChangeGate` (dry run → `ChangeImpactDialog` → reason / `confirmNegative`), with `withGate` + `gatedTags` on the endpoint. A new gated call site without it is a finding.
- **FE-BIL-04** Issuing goes through `useBillIssueGate` (blocks out-of-date drafts, confirms negative stock, retries with `acknowledgeNegative`).
- **FE-BIL-05** Year-close locks: dated-in-closed-year challans/agreements are read only; `YEAR_CLOSED` / dry-run `blocked: 'closedYear'` shows the closed-year dialog. FY math only via `utils/financialYear.ts` (`fyOf`, `effectiveEndDate`, IST days), never local time.
- **FE-BIL-06** Credit-note deadline: "New credit note" and credit Issue disabled with the shared notice once past (`isPastCreditDeadline`); the server's `CREDIT_NOTE_DEADLINE_PASSED` shows its message. Debits have no limit.
- **FE-BIL-07** Notes tables are always `components/billing/BillNotesTable`; auto drafts and full-value credits edit only the reason.
- **FE-BIL-08** Bulk actions use `useBulkSelection` + kit `BulkActionBar` + `useBulkOutcome` + `runBulk`; ineligible items and failures are reported as skipped in the "Done" dialog and stay selected; selection resets on page/filter/search/business change; confirms via kit `Modal`. Actions whose server effect must run one at a time (e.g. gated cancels needing a dialog each) use concurrency 1.
- **FE-BIL-09** Stock counts come from the backend as is: negatives shown (coloured with `stockTone`, `NegativeStockNotice`), never recomputed, filtered or clamped in the UI.
- **FE-BIL-10** Statement previews match the backend PDF columns (Notes + Effective shown only when a bill has notes).

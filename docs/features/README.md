# Frontend feature docs

One doc per feature: pages, components, hooks, API files, tag invalidation, UX rules and tests.
`CLAUDE.md` is the short pointer layer; detail lives here. Backend rules for the same features:
`bill-pro-max-backend-v2/docs/features/README.md`.

**Rule:** a new doc here (and its line in this index) only for a major architecture change (new
subsystem, cross-cutting pattern, data-model or flow redesign). Small features, fixes and UI tweaks
get no new doc; when they change behaviour an existing doc describes, update that doc.

- [change-gate-ui.md](change-gate-ui.md) — dry-run preview, `ChangeImpactDialog`, `useChangeGate`, `withGate` / `gatedTags`
- [bill-integrity-ui.md](bill-integrity-ui.md) — frozen bills, out-of-date drafts, draft auto notes, negative stock, `useBillIssueGate`
- [notes-ui.md](notes-ui.md) — credit/debit notes pages, form, tables, money helpers, PDFs
- [quotations-ui.md](quotations-ui.md) — quotations tab, new/edit page, detail page actions by state, Mark active through the change gate, PDF
- [year-close-ui.md](year-close-ui.md) — `/year-close`, `useSiteLock`, closed-year locks, credit-note deadline
- [business-settings.md](business-settings.md) — `/business` fields: contact, PAN, tax defaults, credit-note deadline, document terms and signatory
- [bill-generation-ui.md](bill-generation-ui.md) — single and bulk bill forms, GST mode per site
- [bulk-actions.md](bulk-actions.md) — multi-select, bulk bar, "Done" dialog with skip reasons, CSV export
- [payment-allocation-ui.md](payment-allocation-ui.md) — receipts pay old balance then oldest bills automatically: Applies to preview, Change split, Applied to on the payment page, no Mark paid
- [security-deposits-ui.md](security-deposits-ui.md) — party Deposits section (record / refund / adjust against dues), deposit payments locked, portal/statement/dashboard/report lines
- [party-credit-score-ui.md](party-credit-score-ui.md) — credit score section on the party page (score, band, unpaid by age)
- [reports.md](reports.md) — Reports page, report page, shared `ReportRunner` + history (generate again), party statements tab, URL contract
- [dashboard.md](dashboard.md) — insights dashboard, charts, sidebar counts, party stock section
- [challan-delete-cancel-ui.md](challan-delete-cancel-ui.md) — delete a draft, cancel a confirmed challan (gated), bulk delete drafts
- [site-transfer-ui.md](site-transfer-ui.md) — site-to-site transfer: form, who pays for the day, both halves act together on the list and challan page
- [challan-item-edits-ui.md](challan-item-edits-ui.md) — change a challan line to another item in place, delete lines
- [challan-photo-scan-ui.md](challan-photo-scan-ui.md) — scan a challan photo: camera vs gallery inputs, auto-fill, review panel
- [global-search.md](global-search.md) — header search (MiniSearch + document search), live index sync
- [agreement-pickers.md](agreement-pickers.md) — agreement selects/checkboxes are labelled by site code + full address (`siteLabel`), not agreement id
- [roles-ui.md](roles-ui.md) — what each role sees: menus, homes (yard, GST desk), `useAccess`, page rules, hide or disable
- [employee-access-ui.md](employee-access-ui.md) — Team page employee controls for owners and managers; challan transporter picker from the slim transporter list
- [attendance-ui.md](attendance-ui.md) — pay policies and holidays tabs, employee form policy picker and overrides, salary breakdown lines, marking screens (team day, employee month, desktop keys), attendance requests and approvals, my attendance, employee role
- [theme.md](theme.md) — light / dark / same-as-device theme saved on the account, tokens per theme, no-flash startup
- [mobile-shell.md](mobile-shell.md) — phone shell: top bar, bottom bar, `?panel=` sheets/panels (`usePhonePanel`), + sheet, Menu, search page
- [detail-pages-ui.md](detail-pages-ui.md) — detail page skeleton, action model (primary / Edit / More, phone bottom bar), edit model, `FormDialog` and form rules
- [assistant.md](assistant.md) — AI assistant chat: parts model, display blocks, link policy, buttons, confirm cards
- [pwa.md](pwa.md) — installable app: service worker caching rules, Reload bar, offline banner, Install app entry, home-screen shortcuts
- [transactions-ui.md](transactions-ui.md) — Payments shown as Transactions: kinds, accounts, balance strip, account field, Accounts settings
- [design-system.md](design-system.md) — pointers to the `frontend-design` skill and the `ui/` kit
- [site-closing-ui.md](site-closing-ui.md) — Close site dialog (lost rent, pieces returned or written off, money), closed agreement summary, reopen, Owed to client
- [list-pages-ui.md](list-pages-ui.md) — the one frame of every list: tabs + Overview, search and filters, rows, selection, loading
- [import-ui.md](import-ui.md) — import parties or items from Excel or CSV: file, columns, check, undo
- [onboarding-ui.md](onboarding-ui.md) — first steps: welcome, owner setup, joining a business, checklist on Home, add another business
- [navigation.md](navigation.md) — back like a native app: previous screen, named after it; fallback to the parent; scroll restore; iPhone edge swipe

Testing: `TESTING.md` (repo root).

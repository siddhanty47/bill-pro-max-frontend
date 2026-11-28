# Utils, entry, tooling, CI

- **FE-PLT-01** Shared helpers live in `src/utils/` with tests; reuse existing ones (`format.ts`, `billMoney.ts`, `financialYear.ts`, `apiError.ts`, `csv.ts`, `runBulk.ts`, `recordNav.ts`) instead of re-implementing.
- **FE-PLT-02** Formatting is `en-IN`; money via `formatMoney`, dates via `formatDate`/`formatDateTime` (IST calendar days stored as UTC midnight).
- **FE-PLT-03** `globals.css` token changes keep both light and dark themes defined, and every existing token name (renames break the kit).
- **FE-PLT-04** Tooling scripts (`scripts/*.mjs`) keep their CLI contract (CI calls them) and have tests.
- **FE-PLT-05** Workflows use least-privilege `permissions:`, never expose secrets to fork PR code, and never use `pull_request_target` with a checkout of PR code. This repo is public.
- **FE-PLT-06** New env vars are `VITE_`-prefixed only when safe to ship to the browser; never a secret.

# Core rules (every review)

Apply to every changed file. Area rules add to these, never replace them.

## Correctness first
- **CORE-01** Find real bugs: wrong condition, off-by-one, `undefined` path (optional API keys, empty lists, loading/error states), stale closure, missing effect cleanup, wrong timezone (business days are IST; never local-time FY math).
- **CORE-02** A changed component, hook or util's callers still work: props, return shape, hook order. Grep the callers before you flag or clear it.
- **CORE-03** Async work: promises handled (`.unwrap()` in try/catch or the mutation's error state), no state update after unmount, no double submit (disable while loading / `useInFlightGuard`).

## Security
- **CORE-04** No secret, token or personal data in code, logs, fixtures, URLs or `localStorage` beyond what auth already stores. Only `VITE_` public config in the bundle.
- **CORE-05** No `dangerouslySetInnerHTML` with user data; links built from data are relative app routes or validated URLs.

## Change hygiene
- **CORE-06** Behaviour changes have tests in the same change (see `rules/tests.md`); every changed source file must reach ≥ 80% line coverage (`npm run coverage:changed`).
- **CORE-07** Docs: a change to behaviour an existing `docs/features/*.md` describes updates that doc in the same change; a new doc only for a major architecture change. Code wins when they disagree, so fix the doc.
- **CORE-08** No dead code, commented-out blocks, stray `console.log`, or TODO without an owner/issue.
- **CORE-09** No dev planning files in the change: design specs, implementation plans or agent workspaces (`docs/superpowers/`, `.superpowers/`) are local-only and never committed; `docs/features/` must not link to them.
- **CORE-10** App help: the assistant answers how-to questions from topics in the backend repo (`src/services/assistant/kb/app/<area>.ts`). A change to what a person can see or do here (screen, button name or place, menu, role, limit, message) needs its topic added, edited or removed there. Check the sibling repo's topic for that area when it is checked out (`grep` the button name); otherwise the PR's Docs section must name the backend PR or say "Help: none" with a reason. Missing or now wrong → `important`. Not for styling or internal changes.

## Do not report
- Formatting, import order, lint, type or design-token findings: prettier, eslint, `tsc` and `check-design-tokens --strict` already gate these.
- Style preferences with no failure scenario.
- Code the diff did not touch, unless the change makes it break (then it is the change's bug).

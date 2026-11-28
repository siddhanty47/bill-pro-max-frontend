# Tests

Detail: `TESTING.md` (vitest + jsdom + Testing Library, MSW, `renderWithProviders` in `src/test/render.tsx`).

- **FE-TST-01** Right layer: pure util → unit; component behaviour → Testing Library (query by role/label/text, not class names); API-backed screens → MSW handlers, never real network.
- **FE-TST-02** Tests never read `.env` or reach Supabase or the real backend.
- **FE-TST-03** A bug fix includes a test that fails without the fix.
- **FE-TST-04** Assertions check what the user sees or what is sent (request body, URL), not implementation details; async UI uses `findBy*`/`waitFor`, no fixed sleeps.
- **FE-TST-05** No `.only` / `.skip`; time-dependent logic (FY, deadlines) fixes "today" explicitly.
- **FE-TST-06** Coverage floor in `vitest.config.ts` only goes up.

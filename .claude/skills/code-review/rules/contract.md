# Cross-repo contract (frontend → backend)

The frontend mirrors backend models, routes, Zod schemas, error codes and WebSocket events. Use the `SIBLING` path from `match.mjs`; if it is "not found", list these checks as **not verified** instead of guessing.

- **FE-CON-01** A type change in `src/types/index.ts` matches the backend model / service type (mapping table in the root `CLAUDE.md`). A field the backend does not send must be optional.
- **FE-CON-02** An API call's URL, method, params and body match the backend route (`src/routes/v1/*`) and its Zod schema (`src/types/api.ts`). Grep the backend route file to confirm.
- **FE-CON-03** Error codes checked with `hasApiErrorCode` exist in the backend codes table with the same status.
- **FE-CON-04** WebSocket event names and payloads match backend emitters (`src/websocket/*`).
- **FE-CON-05** A frontend change that needs a backend change not yet merged: report as **important**, name the backend file, and state the order (backend deploys first; the frontend must not call an endpoint or param an old backend ignores in a harmful way, e.g. `?dryRun=true` saving on preview).
- **FE-CON-06** Form Zod constraints match the backend schema (required, min/max, regex) — see `rules/forms.md`.

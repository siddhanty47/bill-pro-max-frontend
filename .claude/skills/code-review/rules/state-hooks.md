# Hooks, context and store

Detail: `CLAUDE.md` "Custom Hooks", "WebSocket Integration".

- **FE-HK-01** Rules of hooks: no conditional hooks; effect dependency arrays are complete (or the omission is deliberate and commented); effects clean up subscriptions, timers, sockets and listeners.
- **FE-HK-02** Derived data is computed (or memoised), not mirrored into state that can go stale; no `useEffect` that only copies props to state.
- **FE-HK-03** Server data lives in RTK Query, not duplicated in Redux slices or context.
- **FE-HK-04** WebSocket handlers subscribe through `useWebSocket` / `WebSocketContext` and unsubscribe on unmount; event names match the backend.
- **FE-HK-05** `localStorage` access is wrapped (can throw / be empty) and holds only conveniences (range preset, theme) or what auth already stores.
- **FE-HK-06** Shared hooks (`useChangeGate`, `useBillIssueGate`, `useBulkSelection`, `useListPage`) keep their contracts; callers are checked when the signature changes.
- **FE-HK-07** `authSlice` shape changes are checked against `App.tsx`, `baseApi.ts`, `useAuth.ts` and `ProtectedRoute.tsx`.

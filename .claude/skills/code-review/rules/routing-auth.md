# Routing, auth and app shell

Detail: `CLAUDE.md` "Auth Flow", "Routing", "Regression Risks".

- **FE-RT-01** Business pages sit under `<ProtectedRoute>` + `<Layout>`; only `/login`, `/register`, `/forgot-password`, `/invitations/:token`, `/share/:token` are public.
- **FE-RT-02** A changed route path updates every `Link to`, `navigate()`, `useParams()` and record-nav source that used it (grep the old path).
- **FE-RT-03** New list/detail pages are routed in `App.tsx` and, if top-level, added to `navGroups` in `Layout.tsx` with an `Icon` name.
- **FE-RT-04** Auth: token comes fresh from Supabase in `prepareHeaders`; 401 logs out via `baseQueryWithReauth`; invitation token survives the OAuth redirect. Supabase config changes need the login flow (email + Google) tested.
- **FE-RT-05** The public portal (`/share/:token`) shows only issued, party-scoped data and never calls authenticated endpoints.
- **FE-RT-06** `Layout.tsx` changes affect every protected page (sidebar, header, business switcher, notification bell, nav counts): check mobile drawer and keyboard shortcuts (`useHotkey`) too.
- **FE-RT-07** Pages that hold business-scoped state reset it on business switch (`useCurrentBusiness`), including selections and paging.
- **FE-RT-08** Roles (`docs/features/roles-ui.md`): a button, shortcut or `?new=` that changes data asks `useAccess().can(...)` with its route's permission; an amount shown asks `seesMoney`; a new page has a rule in `src/access/pages.ts`; `permissions.ts` matches the backend's `rbac.ts`.

# UI and design system

Detail: DEEP `.claude/skills/frontend-design/SKILL.md` (kit props, tokens, copy, mobile) and `docs/features/design-system.md`. The token linter catches literal colours/radii/shadows/fonts and inline `style={`; review what it cannot see.

- **FE-UI-01** Use the `components/ui` kit for every pattern it covers (Button, Card, DataTable, Field/Input/Select, Modal, Menu, StatusChip, Notice, EmptyState, Tabs…). A hand-built equivalent, or a page class that restyles a kit component (colour, border, font, radius on kit-owned elements), is a finding. `className` on a kit component is placement only.
- **FE-UI-02** Page CSS modules are layout only (grid/flex/gap/margins/widths with `--space-*`). Missing token for a real need → add it to `:root` in `globals.css`.
- **FE-UI-03** Status badges are `<StatusChip status={...} />`; no `tone` at a call site for a lifecycle status (change `ui/status.ts`).
- **FE-UI-04** Empty values render `NotAdded`; money uses `formatMoney` (bill amounts via `utils/billMoney.ts`), dates `formatDate`; monospace only for numbers/codes/document numbers.
- **FE-UI-05** Icons only via `Icon`/`IconButton`/`Button icon`; no inline SVG in pages, no emoji. Icon-only controls have `label`/`aria-label`.
- **FE-UI-06** Confirmations and messages use kit `Modal` / `useConfirm` / `Notice`, never `window.confirm`/`alert`.
- **FE-UI-07** Copy: sentence case, no filler (taglines, helper prose repeating the label), no AI tropes. A button disabled until the user acts says why (muted line + `aria-describedby`).
- **FE-UI-08** Mobile (≤768 / ≤480): no page-level horizontal scroll (wide content in `ScrollArea` or the table wrapper), tables pass a `mobile` spec, tap targets ≥ 44px, inputs 16px font, full-height surfaces use `dvh` and safe-area padding.
- **FE-UI-09** Accessibility: interactive rows/cards are keyboard reachable (kit handles it when used), forms label every control, live regions for async status, focus returns after dialogs.
- **FE-UI-10** Loading and error states exist for every query the screen depends on (`Spinner`, `ErrorMessage` with retry); a 403 on an optional section hides it instead of erroring the page.
- **FE-UI-11** Kit changes (`components/ui/**`) keep the documented props working, update `components/ui/README.md` and the frontend-design skill when props change, and keep the kit token-only.

---
name: frontend-design
description: BillProMax frontend design system. Use before building, restyling or migrating any component, page or stylesheet in bill-pro-max-frontend. Covers tokens, the src/components/ui kit, page recipes, copy rules and mobile rules.
---

# Frontend Design System (BillProMax frontend)

Apply whenever you add or edit a component, page or stylesheet in `bill-pro-max-frontend`. The app has one visual language, and every pattern in it has exactly one implementation in `src/components/ui/`. Pages compose those components; they never restyle them.

## The look in one breath

The same look as billpromax.com, friendly and clean. **Light:** white chrome and cards on a soft green page, deep green buttons. **Dark:** deep green surfaces, yellow buttons (like a green panel on the website). Teal green for text accents, icons and charts, one sunny yellow for highlights, Figtree for everything including numbers. Round shapes (pill buttons and segments, 12px fields, 18px cards and tables, 24px modals), flat surfaces with a shadow only on things that float (menus, popovers, modals), restrained motion (a small hover lift, a one-time rise on mount). Dense data screens stay dense. Many users are not fluent in English or used to software: short, everyday words.

## Non-negotiables

1. **Tokens only.** Every colour, font, radius, shadow, space and z-index is a `var(--…)` from `src/globals.css` `:root`. A literal hex, `rgb()`, `white`, raw font name or raw `box-shadow` is a bug. Missing a token for a real new need → add it to `:root`, don't hardcode.
2. **Use the `ui/` kit; never restyle it.** If a pattern exists in `components/ui` (button, card, table, field, chip, menu, modal, …), use it. Don't wrap it to change its look and don't override its classes from a page. Need a different look → change the kit file (see "Changing the design").
3. **Page CSS modules are layout only:** grid, flex, gap, margins, widths, placement, using `--space-*` tokens. No colour, font, border, radius or shadow on anything the kit owns. A `className` passed to a kit component is for placement only.
4. **No inline `style={}`.** CSS modules or global classes. (Data-driven widths use SVG attributes, as `Meter` does.)
5. **Number style only for numbers:** amounts, quantities, counts, codes, phone/GST, document numbers use `mono` / `.mono` / `--font-mono`, always with `tabular-nums` so digits line up (the token is Figtree today, so it looks the same as text). Never on labels, body, headings, dates (cells, phone meta, date inputs) or the "Not added" placeholder.
6. **Sentence case everywhere.** Labels, buttons, headings, table headers, menu items. No UPPERCASE label rows, no Title Case Buttons.
7. **Icons only via `Icon`** (or `IconButton` / `Button icon=…`). No inline SVGs in pages, no emoji, no icon library. New glyph → add it to `ui/Icon.tsx` (18-unit viewBox, stroke 1.5, round caps/joins, `currentColor`).
8. **No filler copy.** A screen shows only what is necessary, useful and important. No taglines, descriptive subtitles, "Welcome back!" lines, helper prose that repeats the label, or explanations of the obvious.
9. **No AI tropes:** ✦ sparkles, gradient-shimmer text, glow blobs, pill "New" badges, emoji, decorative icon-card grids. One owner-approved exception: AI features (the assistant, photo scan) are marked with the multicolour `--ai-gradient` through `Button variant="ai"` / `Switch tone="ai"` and the `spark` icon. Nothing else gets the gradient or the spark.
10. **No terminal leftovers:** `[BRACKETS]`, UPPERCASE small caps, `_` cursors, `>` prompts, ghost-everything buttons, monospace body text, 2px corners.

## Token cheat-sheet (`src/globals.css` `:root`)

**Surfaces** (dark / light): `--bg-deepest #061513 / #ffffff` (header, sidebar, phone bars) · `--bg-surface #0a1f1c / #f0f8f6` (page) · `--bg-elevated #12302c / #ffffff` (inputs, popovers) · `--bg-card #0f2925 / #ffffff` · `--bg-hover #1a3d38 / #e3f2ef` · `--bg-input` (= elevated) · `--bg-header` + `--glass-blur` (frosted header and phone top bar; pages scroll behind them, `--header-space` is their height) · `--bg-table-head` · `--bg-overlay` (modal backdrop).

**Borders** (green-tinted): `--border-subtle` (cards, table rows) · `--border-default` (controls, hover) · `--border-medium` (emphasis).

**Text** (dark / light): `--text-primary #d3e3e0 / #24423f` (body) · `--text-heading #fff / #0e2b29` · `--text-secondary #9ab5b1 / #4f6663` (labels, meta) · `--text-muted #6f8d88 / #728a86` (placeholder, disabled only: under 4.5:1) · `--text-on-accent #3d2c00 / #fff` (text on `--accent-solid`) · `--text-inverse`.

**Accent** (dark / light): `--accent #4fd1c0 / #00766f` and `--accent-hover` for text, icons, lines, dots, meters and charts · `--accent-solid #ffd166 / #004c47` and `--accent-solid-hover` for anything filled with `--text-on-accent` on it (primary button, current segment or chip, switch, picked day, phone New) · `--accent-muted` (soft fill: active nav, selected rows, focus ring) · `--accent-line` (accent borders). Never put text on a plain `--accent` fill. **Yellow highlight:** `--highlight #ffd166` + `--text-on-highlight` (count badges, unread dot, text selection), same in both themes. **Charts:** `--chart-cost` for costs (danger red means something is wrong).

**Menu tints:** `--tint-{teal,blue,amber}` + `-bg` (15% wash; darker in light theme). Phone Menu group chips only (Yard, Paperwork, Business), through `shell/MenuList`; nowhere else.

**AI:** `--ai-gradient` (the brand green → teal → indigo) · `--ai-gradient-soft` (same stops, ~15% alpha: hover/pressed/on wash) · `--ai-ink` (teal glyph; darker in light theme) · `--text-on-ai` (glyph on the gradient thumb) · `--shadow-ai` (hover). The look stays calm: a surface with a gradient hairline border and a tinted icon, never a big solid gradient block. AI features only, via the kit (`Button variant="ai"`, `Switch tone="ai"`).

**Status:** `--status-{success,warning,danger,info,neutral}-{bg,text,border}`; delivery/return: `--delivery-{accent,bg,border}`, `--return-{accent,bg,border}`. There is no `--danger` token. Status meaning only via these, and normally only through `StatusChip`.

**Fonts:** `--font-sans`, `--font-display` and `--font-mono` are all Figtree (keep using the right token for the role) · `--font-brand` (DM Serif Display) for the sign-in title only.

**Type scale:** `--text-xs 13` · `--text-sm 14` (labels) · `--text-base 15` (body) · `--text-md 17` (card titles) · `--text-lg 20` · `--text-xl 28` · `--text-2xl 36` (page title) · `--text-ui-lg 16` (large controls only: `size="lg"` buttons and inputs).

**Space:** `--space-1 4` · `-2 8` · `-3 12` · `-4 16` · `-5 20` · `-6 24` · `-8 32` · `-10 40` · `-14 56`.

**Radius:** `--radius-sm 6` (kbd hints, tiny inline chips) · `--radius-md 12` (icon buttons, inputs/selects/textareas, menu items) · `--radius-lg 18` (cards, tables) · `--radius-xl 24` (modals, sign-in panel) · `--radius-full` (buttons, segments, chips, avatars, pills).

**Elevation:** `--shadow-sm/md/lg` are `none` (surfaces are flat) · `--shadow-pop` (menus, popovers, modals only) · `--shadow-accent` (primary button hover, none today) · `--ring-focus` (3px accent-muted ring on inputs) · `--mask-solid` (opaque stop for CSS masks; only its alpha matters).

**Frosted headers:** every header that content scrolls behind uses `--bg-header` + `backdrop-filter: var(--glass-blur)` (and the `-webkit-` one): app header, phone top bar, `FullScreenPanel`, assistant, `Modal`, `BottomSheet`. The kit and shell do it; a new scrolling surface with its own header must too, with the scroller starting behind it.

**Motion:** `--ease-out` · `--transition-fast .15s` · `--transition-default .2s` · `--transition-slide 260ms` (paged content sliding, with `--ease-out`) · `--duration-enter .45s` · `--animate-rise` (the one-time entrance: `animation: var(--animate-rise);`, keyframes `rise` live once in `globals.css`; a CSS module can't name a global keyframe directly, so never redeclare `@keyframes rise` in a module — override `animation-duration`/`-delay` after the shorthand). Entrance animations use fill-mode `backwards` (so hover transforms still work). Everything is disabled under `prefers-reduced-motion` (global rule). No scroll-driven animation.

**Layout:** `--header-height 56` · `--sidebar-width 232` · `--content-max 1200` · `--page-pad 40` (16 at ≤768).

**Z-index:** `--z-sticky 10` · `--z-sidebar-overlay 99` · `--z-sidebar 100` · `--z-popover 150` · `--z-panel 200` · `--z-modal 300` · `--z-menu 400` (portalled Menu panels, above Modal). Use the token, never a raw number.

## Motion

Motion shows where something came from or went; it is never decoration.
- Animate only a change of place or view: a new week, month or tab slides in from the side it comes from (`SlideView`), a popover drops from its field, a tab underline slides to the new tab. Nothing loops, bounces or animates on scroll. The one exception is waiting: the coins and shimmers roll until the work is done (below).
- 200–300ms with `--ease-out` (`--transition-fast`, `--transition-default`, `--transition-slide`). Nothing longer except the one-time `--animate-rise` entrance.
- Paged content (weeks, months, tab panels) also follows a touch swipe: build it with `SlideView` + `useSwipe` (tabs: `TabPanel` does it), never hand-rolled pointer code. Swipes are touch only, sideways only, and never start inside a form control, a sideways scroller or a `[data-no-swipe]` element; give the swipe root `touch-action: pan-y pinch-zoom`. A sideways swipe is claimed on its first few pixels (the page stops scrolling under it), commits at 50px or on a quick flick, and never starts at the left screen edge (iOS back).
- A steady `transform` traps fixed popovers inside it: only transform while something moves.
- Everything is off under `prefers-reduced-motion` (global rule; `SlideView` swaps instantly). Never rely on `animationend` alone to finish a state change.
- **Waiting always shows, and always the same way:** the brand's coins with a slow wave (`CoinLoader`, `CoinChart`, `CoinProgress`), or a shimmer in the shape of what is coming (`Skeleton`, `DataTable loading`). One pace (`--loader-pace`), and nothing for the first `--loader-wait`, so quick work never flickers. Never draw a ring or another spinner. A button that starts something passes `loading`; work with no button left on screen (a menu item) is caught by `components/WorkingPill`, which reads pending requests from the API store. A list or tab that is still loading must never say it is empty: pass `DataTable loading`, `SkeletonRows` or `SummaryStrip loading` until the first answer.

## Component catalogue (`src/components/ui`)

Import from the barrel: `import { Button, Card, DataTable } from '../components/ui';`. Non-component helpers come from their module: `import { statusTone, statusLabel } from '../components/ui/status';`. These accept and spread their native element's props (`id`, `aria-*`, `data-*`, handlers; `className` is merged): `Button`, `IconButton`, the `Field` family (`Field`, `Input`, `Select`, `Textarea`, `Checkbox`, `Fieldset`), the `Table` primitives (`Tr`, `Th`, `Td`), `FilterBar`, and the `Menu` parts (`Menu`, `MenuItem`, `MenuLabel`, `MenuDivider`). The others take only the props listed below. The one-line "when to use" table is `src/components/ui/README.md`.

### Actions

- **`Button`** — every text button and button-styled link. `variant`: `'primary' | 'secondary' | 'ghost' | 'danger' | 'ai'` (default `secondary`; `ai` = surface + gradient hairline border + teal glyph, AI features only: header "Assistant", "Take photo", "Scan photo") · `size`: `'sm' | 'md' | 'lg'` (`lg` = 44px / `--text-ui-lg` 16px, auth forms only) · `icon?: IconName` (leading) · `loading?` (disables; the coins and "Saving…" take the label's place, worded from its first word in `ui/busyLabel.ts`: add a new verb there; keeps the accessible name, sets `aria-busy`) · `collapseLabel?` (with `icon`: at ≤768 the label is visually hidden but stays the accessible name, and the button becomes a 44px square — e.g. the header "Assistant") · `dot?: 'info' | 'warning' | 'success' | 'danger'` (8px status dot before the label) · `hint?: string` (shortcut kbd after the label, hidden at ≤768; decorative — wire the key with `useHotkey`) · `to?` (renders a router `Link`) · `href?` (renders `<a>`) · native button props. Default `type="button"`; pass `type="submit"` in forms. `disabled`/`loading` links are inert (`aria-disabled`, `tabIndex -1`, click prevented). One primary per view. A button disabled until the user does something says why: a short muted line beside it (e.g. "Pick both dates", `--text-xs` `--text-muted`) linked from the button with `aria-describedby` while disabled (`hint` is the shortcut kbd, not a reason).
  - Toggle buttons: pass `aria-pressed`. Pressed reads as accent in every variant (secondary: accent-muted fill + accent border/text; ghost: `--bg-elevated` + accent text; primary: `--accent-hover`). Never restyle the pressed state from a page.
  ```tsx
  <Button variant="primary" type="submit" loading={isSaving}>Save bill</Button>
  <Button icon="plus" to="/challans/new">New challan</Button>
  ```
- **`IconButton`** — icon-only buttons. `label` (required → `aria-label`) · `icon: IconName` **or** `children` (a non-interactive glyph such as an `Avatar`, e.g. the account menu trigger) · `badge?: boolean` (accent dot) · `size?: 'sm'` (24px with a 14px icon; keeps a 44px invisible hit area at ≤768; for tight spots like a thumbnail corner) · `tone?: 'danger'` (danger tint for an active hazard state, e.g. recording; pair with a changed icon/label) · `variant?: 'primary' | 'floating'` (round 36px: filled main action such as send / raised over scrolling content such as "Go to latest") · native button props. 36px, 44px at ≤768.
- **`Avatar`** — picture or initials badge. `initials` · `src?` (photo or logo URL; the initials show until there is one, or when it fails to load; logos sit on a white plate, `--logo-plate`) · `size?: 'sm' | 'md' | 'lg'` (24 / 32 / 72px, default `md`) · `variant?: 'person' | 'business'` (`person` = round neutral, default; `business` = 6px-radius accent-muted letter badge) · `className?`. A non-interactive `aria-hidden` span: put it inside an `IconButton` or `Button`, which owns the accessible name and the 44px tap area.
  In the app's own chrome use `BusinessAvatar` / `UserAvatar` (`components/shell/avatars`), which pick the logo, photo or initials.
  ```tsx
  <Menu trigger={p => <IconButton label="Account" {...p}><Avatar initials="SY" /></IconButton>}>…</Menu>
  ```
- **`Icon`** — `name: IconName` · `size?` (default 16) · `className?`. Always `aria-hidden`; put the accessible name on the control. Names: `dashboard inventory parties agreements challans bills notes payments team search bell chat chevron-down plus close menu more arrow-left arrow-right rupee settings logout theme brand paperclip mic stop lock warning reports thumb-up thumb-down spark` (`spark`: AI features only).
- **`NotAdded`** — the muted "Not added" placeholder for an empty value outside a `DetailField` (table cell, custom row). `children?: string` (default "Not added"). Always the text font, never mono. `DetailField` renders it for empty values.
- **`TextLink`** — an in-content router link: `to` + router `Link` props · `className?` (placement). Accent colour, medium weight, no underline, explicit accent-hover colour. Use it for a party name in a `DetailField` value or a date linking to a payment; button-styled links are `Button to`, document numbers `DocNumber to`. Never a global `link-accent` class.
- **`BackLink`** — the one back control (`DetailPageShell` renders it; standalone pages such as a report put it above their `PageHeader`). Works like a native app: goes to the screen the user came from (`navigation/navHistory` `useBack`) and is named after it ("← Acme Builders", accessible name "Back to …"); when the page was opened directly (deep link, refresh) it goes up to `to` with replace and shows `label`. `href` stays `to`, so open-in-new-tab works. In the phone shell it renders nothing: the top bar's back chevron (on every screen but Home) uses its `to`/`label`. Pages without one (list pages) still get back: `PageHeader` draws a default link above the title on desktop (up one level when opened directly), the top bar on phones; never add a `BackLink` just for that. `to` · `label` · `className?` (placement). Never a ghost `Button` in the header actions for going back, and never `navigate('/list')` after a delete or a form save: call `useBack(list).back()`.
- **`NavCount`** — count pill at the end of a sidebar nav link. `value?` (hidden when 0/undefined; >999 shows "999+") · `label?` (suffix like "draft") · `tone?: 'neutral' | 'danger'` · `description?` (hidden screen-reader text, e.g. "overdue bills"). Mono number, `aria-hidden` pill; only used in `Layout` nav.
- **`Dot`** — 8px decorative status-tone dot. `tone: 'info' | 'warning' | 'success' | 'danger'` · `className?` (placement). `aria-hidden`; the meaning must also be in text. Use it for a challan type dot (`delivery` = info, `return` = warning) in a cell or a phone-list `leading`; `Button dot` and `SegmentedControl` option `dot` render it. Never draw a dot in page CSS.
- **`Skeleton`** — shimmering loading placeholder. `shape?: 'line' | 'title' | 'block' | 'circle'` (default `line`) · `className?` (size and placement only). `aria-hidden`; wrap a screen's skeletons in **`SkeletonGroup`** (`label`, e.g. "Loading dashboard" · `className?` layout) — one `role="status"` `aria-busy` region. Use it where the layout is known (dashboard, phone Home) instead of a `Spinner`; the shimmer stops under reduced motion.
- **`Sparkline`** — a small trend line with a fading fill, no axes or tooltip. `values: number[]` (two or more, else nothing renders) · `label` (the `role="img"` name, e.g. "Profit, last 12 months") · `tone?: 'accent' | 'danger' | 'info'` · `className?` (height; default 48px, full width). A series crossing zero gets a dashed zero line. Beside a headline number only; real charts stay `ChartCard` + recharts.
- **`Brand`** — the brand mark (`Icon name="brand"`: three coin stacks of 2, 3 and 5, filled accent; the coins stack once on mount, still under reduced motion) plus the "Bill Pro Max" wordmark in the display font. `size?: 'sm' | 'md'` (default `md`, 15px/20px mark; `sm` 13px/16px) · `collapseName?` (mark only at ≤480, wordmark stays readable to assistive tech) · `rolls?` (the logo is a button: count its presses and it rolls once each) · `className?` (placement only). Use it for every header/wordmark; never rebuild it from `Icon` + text in a page.
- **`GoogleIcon`** — Google's multi-colour logo for sign-in buttons only. `size?` (default 18) · `className?`. The only file allowed literal colours (token-check allowlist).

### Surfaces and page structure

- **`PageHeader`** — top of every page. `title` · `actions?: ReactNode` · `badge?: ReactNode` (beside the title, e.g. the detail page's `StatusChip`) · `subtitle?: ReactNode` (muted line under the title — only for context the page shows nowhere else, e.g. the sending business on the public portal). No line above the title: entity type, code, party and dates already live in the page or its Details sidebar, so repeating them there is filler.
- **`Card`** — any panel or section. `title?` · `subtitle?: string` (muted second line under the title, e.g. a statement period; never colour one from a page) · `count?: number` (pill after the title) · `countTone?: 'neutral' | 'danger'` · `actions?: ReactNode` (right of the title, e.g. an "All bills" link) · `padded?` (default `true`; pass `padded={false}` when the body is a table) · `to?` (whole card becomes a link with hover lift; then don't put links or buttons inside it) · `className?`.
- **`StatCard`** — one headline number. `label` · `value?: ReactNode` (rendered mono; omit for a children-only card) · `valueTone?: 'positive' | 'negative' | 'warning'` (colour the number: money in / money out or owed / needs attention; `signTone(n)` from `ui/status` picks positive/negative/none by sign, e.g. a net) · `icon?` · `tone?: 'default' | 'highlight'` (accent tint; at most one per screen) · `note?: ReactNode` (short secondary line under the value in the text font, e.g. `<TrendLabel direction="up">12% vs last month</TrendLabel>` or "Not enough data" on a card without a value) · `noteTone?` (same tones as `valueTone`) · `to?` · `compact?` (rows of many tiles: smaller padding, label and value, one-line note) · `children?` (e.g. a `Meter`).
- **`FitAmount`** — `value: number`: full `formatMoney` while it fits its box, `formatMoneyCompact` once it would be cut off; full amount in `title`/`aria-label`. The value of a compact `StatCard` holding money.
- **`TrendLabel`** — a change with a ▲/▼ arrow: `direction: 'up' | 'down'` · `children: string` (the change without the arrow, e.g. "6.0% over 1Y"). The arrow is `aria-hidden` and screen readers hear "up"/"down". Every trend arrow (StatCard notes, ChartCard headlines) goes through it; never type ▲/▼ into a string.
- **`ChartCard`** — card around one chart. `title` · `subtitle?: string` (muted line under the title: the data source / cadence, e.g. the steel index) · `headline?: ReactNode` (a line above the chart; a stacked chart puts its `MeterLegend` here) · `actions?: ReactNode` (header action, e.g. `<Button variant="ghost" size="sm" to="/inventory">All stock →</Button>`) · `presets?: RangeKey[]` + `range?` + `onRangeChange?` (SegmentedControl `sm`, group "Chart range", `ALL` shown as "All") · `empty?: string` (muted text instead of the chart) · `loading?` (the rolling `CoinChart` in place of the chart) · `fitContent?` (body sized to its content instead of the chart height: for a list body such as the aging `MeterList`, so an empty card does not leave a tall blank) · `children` (the chart). Recharts charts (`components/charts/BarLineChart`, `LineChart`) take colours from tokens via `chartTheme.ts` and are imported only with `React.lazy`. Each chart takes a required `ariaLabel` (plain text: title, then the headline, e.g. "Steel price index: up 6.0% over 1Y"); `ChartFrame` renders it as one `role="img"`.
- **`ScrollBarChart`** (`components/charts/ScrollBarChart`, lazy like the others) — vertical bars, one fixed slot per row, for ranked lists that can be long (dashboard stock: every item; outstanding by party: every party that owes). `data: T[]` · `xKey` (the code under each bar; over 7 characters cut to 6 + "…", missing → initials of `nameKey`) · `nameKey` · `stacks: { key; label; tone: 'accent' | 'muted' | 'info' | 'danger' }[]` (bottom first; one entry = plain bars; only the top segment gets the rounded end) · `format` (y-axis, compact: `formatCountCompact` / `formatMoneyCompact`) · `tooltip(row) → { title; rows: { label; value }[]; hint? }` (title = full name with the code; values in full: `fmtCount`, `formatMoney`; `hint` e.g. "Open party →" when a bar navigates) · `onBarClick?(row)` (the whole slot is the hit target; on touch screens, `(hover: none)`, the first tap previews the bar with the hint "Tap again to open" and a second tap on it calls this) · `title` (names the scroll region "<title>, scrollable") · `ariaLabel` (the chart image) · `slotWidth?` (56) · `height?` (220). The plot is `max(card width, rows × slotWidth)` wide inside a `ScrollArea`; the y-axis is drawn as a separate narrow chart with the same ticks, so it stays put. The card is drawn over the frame (not inside the scrolling plot), right of the bar or flipped left of it, so the visible edge never clips it. A single series keeps tiny values at least 3px tall. A visually hidden list (named by `title`) repeats each bar's tooltip facts for screen readers. The charts are memoised on data and size: hover, tap and scroll re-render only the card. Two or more stacks need a `MeterLegend` in the card headline; one series needs none (the title names it).
- **`ScrollArea`** — horizontal scroll with an affordance. `label` (accessible name of the focusable `role="region"`; arrow keys scroll it natively) · `className?` (placement) · `onScroll?(scrollLeft)` · `children`. Edge fades (`--bg-card` into transparent) and ‹ › `IconButton`s appear only on the side with hidden content (an ended button stays mounted but hidden, disabled and `aria-hidden`; a focused one hands focus to the region) (re-measured on scroll and resize); a press scrolls 80% of the visible width (smooth, instant under reduced motion). One 24px nudge the first time it enters view (IntersectionObserver), skipped under `prefers-reduced-motion` and when everything fits. Use it for any wide content that must scroll inside a card; never a page-level horizontal scroll.
- **`Switch`** — on/off switch (`role="switch"`, `aria-checked`). `label` (accessible name and hover tooltip; no visible text) · `checked` · `onChange(checked)` · `icon?: IconName` (glyph in the thumb) · `tone?: 'accent' | 'ai'` (on: accent green track, or for AI features a gradient-bordered track with a gradient thumb) · `className?` (placement). 52×30 pill. E.g. the header "Assistant mode" switch beside the brand.
- **`ResizeHandle`** — vertical drag bar between two panels. `value` · `min` · `max` · `defaultValue` · `onChange(px)` · `edge: 'left' | 'right'` (side of the resized panel the bar sits on; `left` = dragging left grows it) · `label` (accessible name, e.g. "Resize assistant") · `className?` (placement). `role="separator"` with `aria-valuenow/min/max`, focusable: ←/→ 16px, Shift 64px, Home/End min/max, Enter or double-click resets to the default. Pointer drag is captured and sets `body[data-resizing]` (a global rule turns off iframe pointer events and text selection). 8px hit area, 1px `--border-subtle` line, `--accent-line` on hover/drag. Hidden at ≤768px. Keep the width with `usePanelWidth(key, { defaultValue, min, max })` (`hooks/usePanelWidth.ts`; localStorage, clamped, `key#field` shares one JSON object) and apply it with `useCssVarWidth(ref, '--…-w', px)` (CSS reads `width: var(--…-w)`), never inline style.
- **`Meter`** — segmented bar + legend. `segments: { value: number; tone: 'accent' | 'info' | 'warning' | 'danger' | 'muted'; label: string }[]` · `hideLegend?: boolean` (bar only; keeps its aria-label). Values formatted `en-IN`; bar has an `aria-label` summary. Widths are rounded once and laid end to end (the last takes the remainder), so there are no hairline gaps. **`MeterLegend`** — `items: { tone; label; value? }[]`: the legend on its own, for one legend shared by several bars.
- **`MeterList`** — rows of stacked bars (outstanding by age). `rows: { key; label: ReactNode (text or `TextLink`); segments; detail?: ReactNode (right of the label, numbers in `.mono`); note?: ReactNode (muted line under the bar) }[]` · `legend?: MeterLegendItem[]` (one shared legend above the rows) · `empty?: string` (muted line instead of the rows) · `footnote?` (muted line after them) · `aria-label?` (names the list). Rows stack label/bar/note at every width; on phones the label line is 44px tall so a linked name is tappable.
- **`CoinProgress`** — how far a running job is: the ten coins of the logo fill one by one. `value` · `max` · `label` (accessible name) · `className?` (placement). Takes the surrounding text colour; put it at the left of the "6 of 10 done" text.
- **`Steps`** — the steps of a short flow, e.g. Scan / Review / Create on the scan card. `steps: string[]` (one or two words each) · `current` (index; `steps.length` = all done) · `label` (accessible name) · `className?` (placement). Done ones get a tick, the current one the accent.
- **`EmptyState`** — `title` (one short line saying what's missing) · `action?: ReactNode` (at most one, usually a `Button`). No prose paragraph.
- **`Tabs`** — `tabs: { id; label; count?: number }[]` (`count` renders muted mono after the label; the tab's accessible name becomes e.g. "Bills 12"). The row scrolls sideways with no visible scrollbar; while it overflows and isn't scrolled to the end, the trailing edge fades (mask with `--mask-solid`). The row scrolls itself to keep the active tab in view. · `activeTab` · `onChange(id)` · `idPrefix?: string` (unique per page; tabs get `id="{prefix}-tab-{id}"` + `aria-controls="{prefix}-panel-{id}"`). One accent underline that slides to the active tab. Keyboard: Left/Right move between tabs (roving tabindex), Home/End jump to first/last. With `idPrefix`, wrap the active tab's content in **`TabPanel`** — `idPrefix` · `tabId` · `className?` (placement) · `swipe?` (default `true`) · `children`; renders `role="tabpanel"`, labelled by its tab, focusable. Render one `TabPanel` with the active `tabId`: it slides in the direction of travel and a touch swipe on it, or on the blank page below it, moves to the next or previous tab (no wrap; the panel follows the finger, resisting past the ends; the new panel slides in from where the finger let go, a short drag springs back). Only the active panel is mounted; during the slide the outgoing one is the same instance. A sideways scroller or a `[data-no-swipe]` area inside keeps its own gesture. Pass `swipe={false}` only where swiping makes no sense (tabs inside a dialog).
  ```tsx
  <Tabs idPrefix="party" tabs={TABS} activeTab={tab} onChange={setTab} />
  <TabPanel idPrefix="party" tabId={tab}>{tab === 'bills' ? <BillsTab /> : <ChallansTab />}</TabPanel>
  ```
- **`SlideView`** — keyed slide between views. `viewKey` (a change slides) · `direction: 'next' | 'prev'` · `children` · `className?` (placement) · `dragRef?(el)` (the track; pass it to `setSlideDrag(el, dx)` to follow a finger). The old view stays mounted (same instance) until the new one has slid in, then is dropped; instant under reduced motion.
- **`useSwipe({ onPrev?, onNext?, threshold? = 50, onDrag?(dx) })`** — handlers to spread on a swipe root (with `touch-action: pan-y`). Left calls `onNext`, right `onPrev`; `onDrag` reports the offset while dragging and 0 at the end. `setSlideDrag(track, dx)` (same file) moves a `SlideView` track with the finger.
- **`Modal`** — `isOpen` · `onClose` · `title` · `children` · `size?: 'default' | 'form' | 'wide'` (`form` wider, for forms; `wide` = up to 1040px, two columns: a dialog with a side panel open, e.g. the change dialog's bill preview) · `variant?: 'delivery' | 'return'` (challan flows only; coloured top edge). Autofocuses the first field once per open, a frame after mount (skips `tabindex="-1"` fields such as a hidden file input; never steals focus the user already moved into the dialog); Escape and overlay click close (an Escape a nested widget already handled with `preventDefault`, e.g. an open `Menu`, is ignored); full-screen with safe-area padding at ≤768. Never build an ad-hoc overlay.
- **`Spinner`** — `message?` (default "Loading…"; `""` hides the line when an adjacent title already says what is loading). The rolling coins + message in a `role="status"` region; static under reduced motion. Page/panel loading.
- **`CoinLoader`** — the rolling coins on their own: `size?: 'sm' | 'md' | 'lg' | 'xl'` (inside a button, beside a line of text such as the assistant's status, a page, opening the app) · `className?`. Decorative: the text beside it says what is happening. **`CoinChart`** — a chart that is loading (`Suspense` fallback, `ChartCard loading` draws it). **`CoinMark`** — the logo as a button, one roll per press (`rolls`, `size`): the phone Home tab and the header logo only.
- **`ErrorMessage`** — `error: unknown` (run through `getErrorMessage`) · `onRetry?`. Load/API errors.
- **`Notice`** — inline message inside a form or panel. `tone: 'success' | 'info' | 'warning' | 'danger'` · `title?` · `children` · `className?` (placement). `danger` renders `role="alert"`, the others `role="status"`. Use it for a failed submit ("Invalid login credentials") or a confirmation ("Reset link sent"); never a bare `<p role="status">`. Page load failures with retry stay `ErrorMessage`.

### Data

- **`DataTable<T>`** — list data from an array. `columns: Column<T>[]` where `Column = { key; header; render?(row); align?: 'left' | 'right'; mono?; nowrap?; hideOnMobile?; tone?(row): 'positive' | 'negative' | 'warning' | undefined }` (`tone` colours that row's cell, as `Td tone`; stock counts use `stockTone(q)` from `utils/stock`) · `rows: T[]` · `rowKey(row): string` · `onRowClick?(row)` (rows become focusable, Enter activates) · `empty?: ReactNode` (defaults to `EmptyState title="Nothing here yet"`; pass a specific one) · `aria-label?` (names the table and the phone list) · `mobile?: DataTableMobile<T>`. Without `render`, the cell shows `row[key]`. Owns the horizontal-scroll wrapper.
  - **`mobile`** (phone list mode) — `{ title(row); date?(row) (the row's date as a block on the left; lists of dated records); leading?(row); badge?(row); subtitle?(row); meta?(row): ReactNode[]; actions?(row); actionsPlacement?: 'below' | 'trailing' }`, each returning a `ReactNode`. At ≤768 the table is hidden and a `<ul>` renders instead, one item per row: **line 1** = `leading` + `title` (heading colour, medium weight: the most prominent line), `badge` pushed right; **line 2** = `subtitle` (body colour, regular weight, secondary to the title), then `meta` parts joined with " · " (the dots are `aria-hidden`; null/undefined/false/'' parts are skipped); **`actions`** below (e.g. a `Button size="sm"` Confirm); `actionsPlacement: 'trailing'` instead puts the actions top-right on line 1 after any badge (use for a lone `RowActions` menu with no primary button). Tapping an item (or Enter or Space on it) calls `onRowClick`; buttons/links/controls inside never do. Above 768 nothing changes. Without `mobile`, phones keep the scrolling table with `hideOnMobile` columns dropped. Both views are in the DOM (CSS picks one), so tests see table cells and list items.
  - What goes where: `title` = the row's identity (doc number via `DocNumber`, or party/item name) · `leading` = a type dot or icon · `badge` = `StatusChip` · `subtitle` = the second identity (party name under a doc number) · `meta` = short facts (site code, `formatDate(…)`, "4 items", `formatMoney(…)`) · `actions` = the row's inline action buttons, if the desktop row has them. Every fact needed to identify the row and act on it must appear somewhere in the spec.
  - **`sort`** (opt-in, controlled; `useListSort().header`) — headings of the named columns become buttons: click to sort, again to reverse, an arrow and `aria-sort` on the one in use. Every list page passes it.
  - **`selection`** (opt-in, controlled) — `{ selected: ReadonlySet<string> (row keys); onChange(next: Set<string>); isSelectable?(row) (default all; others get no checkbox); label?(row) (checkbox name, e.g. "Select INV-0012"; default "Select row") }`. Adds a first checkbox column: the header ("Select all on this page") selects or clears every selectable row **on the current page** (indeterminate when only some are, disabled when none can be), keeping keys from other pages. Phone items get a leading checkbox with a 44px hit area. Selected rows/items get `--accent-muted` and `data-selected`. Clicking a checkbox, its label or the rest of its cell never fires the row click or `rowLink`. The page owns the set: clear it when the page, filters, search or business change (server-paged lists).
- **`BulkActionBar`** — `count` · `noun` (already singular/plural for `count`, e.g. `count === 1 ? 'bill' : 'bills'`) · `onClear` · `children` (the action `Button`s; label each with how many it applies to, e.g. "Mark 3 as sent", disabled at 0) · `className?` (placement). Renders "{count} {noun} selected" (count mono, `aria-live`), the actions and a ghost "Clear"; nothing at 0. A floating elevated bar sticky at the bottom of the content area; at ≤768 a fixed full-width bottom bar padded with `env(safe-area-inset-bottom)`, actions wrapping, plus a spacer so it never covers the last row. `role="region"` named "Bulk actions". Run the actions with `runBulk(items, fn, { concurrency? })` from `utils/runBulk` (default 3 in flight, input order kept, never rejects: `{ item, ok: true } | { item, ok: false, error }`).
- **`Table`, `THead`, `TBody`, `Tr`, `Th`, `Td`** — hand-built tables and editable grids (challan/bill item rows). `Th`/`Td`: `align?: 'left' | 'right' | 'center'` · `mono?` · `nowrap?` · `hideOnMobile?` · native cell props. `Tr`: `onClick?: (e: MouseEvent | KeyboardEvent) => void` makes the row clickable (focusable; fires on click and on Enter; only clickable rows get the hover highlight). `stackOnMobile?` (editable grids, e.g. challan items): at ≤768 the row becomes a CSS grid with a single divider under the whole row and compact cells without their own dividers; the page module only places cells (`grid-template-areas` on the row's class, `grid-area` on cell classes) and hides the header row, so the grid never scrolls sideways on a phone. `Tr variant="total"` = totals/balance row (top rule, heavier weight, raised background). `Th`/`Td` `tone?: 'positive' | 'negative' | 'warning'` colours a value (e.g. a balance due: owed = `negative`, settled = `positive`). `Table`: `dense?` (8px 12px cell padding, for wide statement tables) · `detail?` (DetailSection row insets, 12px 20px, for a label/amount table such as a bill summary inside a detail page) · `className?` (placement) · `aria-label?` · `caption?: ReactNode` (visually hidden `<caption>`). Name a table with one of them when no visible heading does.
- **Stock counts** (pieces with a party: item statement, items at site, share link running items, party stock): show the backend number as is, negatives included; colour a negative with `stockTone` and put `<NegativeStockNotice quantities={…} />` (`components/stock`) above the list. Never filter out or clamp a negative count (a chart may draw no bar below zero; the table and tooltip still show it).
- Table rules: amounts and quantities `mono` + `align="right"`; codes and doc numbers `mono`; dates and periods are **not** mono (text font); short fixed-width columns (doc number, date, period, status) `nowrap` so they never break onto two lines (`DocNumber` is always nowrap); secondary columns (`Due`, `Site`, `Created by`) `hideOnMobile`. Buttons, links, inputs, selects and labels inside a clickable row handle their own click and **do not** trigger the row click — put row actions (a `Menu`, a `Button`) straight in a cell. Tables have no frame of their own: put them in `Card padded={false}`.
- **`RowActions`** — `primary?: ReactNode` (the one contextual action, a `Button size="sm"`) · `items: { label; onClick; tone?: 'danger'; disabled?; icon?; hint? }[]` (`hint` = a muted second line under the label, also the item's accessible description — use it to say why an item is disabled) (rendered in a "More actions" `Menu`; omitted when empty). Right-aligned, no wrapping, stops click propagation so the row click never fires. Use it in an `Actions` column (`align: 'right'`, `nowrap: true`) and as the `mobile.actions` of the same table; don't line up 3+ buttons per row.
- **`StatusChip`** — every status badge, always `<StatusChip status={bill.status} />`. Tone comes from the single map in `ui/status.ts` (`paid/active/confirmed/completed/accepted/present` → success · `sent/issued/delivery/leave` → info · `partial/pending/return/half-day` → warning · `created` (audit) → success · `updated` (audit) → warning · `deleted` (audit) → danger · `overdue/failed/cancelled/terminated/declined/absent/revoked/suspended` → danger · anything else, e.g. `draft/expired/inactive`, → neutral; case-insensitive, never throws). Label is the status in sentence case (`partially_paid` → "Partially paid"); `children` overrides it (e.g. `"12 days"`). To change a status colour, edit the map in `ui/status.ts` — never pass `tone` at a call site for a lifecycle status. `title?` adds a native tooltip. `tone?: 'success' | 'info' | 'warning' | 'danger' | 'neutral'` is only for chips that are not lifecycle statuses, e.g. team roles: `<StatusChip status={role} tone={roleTone(role)} />` (`roleTone` in `ui/status`: owner success, manager info, accountant warning, others neutral).
- **`DocNumber`** — bill/challan/agreement numbers. `value` · `to?` (link to the document) · `wrap?` (let a long code wrap in a narrow sidebar `DetailField`; default nowrap). Mono.

### Forms

- **`Field`** — label + control + hint + error. `label` · `hint?` · `error?` · `required?` · `htmlFor?` · `labelAction?: ReactNode` (right-aligned on the label row, outside the `<label>`, e.g. a "Forgot?" link; links in it are styled by the kit) · div props. 
  - Auto-wiring: when its **single child** is `Input`, `Select`, `Textarea`, `Checkbox`, a native `input/select/textarea` or a kit control marked `fieldControl` (`DateInput`, `MonthInput`, `FormDateInput`), Field gives it an id (keeps an existing one), links the label, and sets `aria-describedby` (hint + error). For wrapper children (an input + button row, a custom autocomplete) pass `htmlFor` and put that id on the inner input yourself.
  - Pass the message as `error` on Field once; it renders a `role="alert"` line and sets `aria-invalid` on an auto-wired child. Don't also pass `invalid` or render your own error text.
  - Use the `required` prop (adds an `aria-hidden` marker and sets `required` + `aria-required="true"` on the auto-wired control). Never write a literal `*` in label text.
- **`Input`, `Select`, `Textarea`** — `forwardRef` (work with `register()`), native props plus `mono?` (numeric/amount/code inputs) and `invalid?` (only when not inside a `Field` with `error`). `Input` also takes `uppercase?` (codes, GSTIN, vehicle numbers: the typed value shows in capitals, the placeholder keeps its case; display only, the value is sent as typed — never `text-transform` from a page). `Input`/`Select` also take `size?: 'md' | 'lg'` (`lg` = 44px / 15px, auth forms; replaces the native numeric `size` attribute). 44px / 16px font at ≤768. `Select` draws a token chevron (`appearance: none`; never add your own arrow). `readOnly` inputs render as a quiet card-coloured box (value readable, no focus ring); `disabled` dims to 60% with a not-allowed cursor.
- **`Input` extras** — units and numbers live in the box, never in the label ("Amount", not "Amount (₹)"): `money?` (₹ in front, Indian commas once you leave the box, decimal keypad, `step="0.01"`, mono) · `prefix?` / `suffix?` (short fixed text: "×", "%", "days", "/ day"; read out as the field's description) · `grouped?` (commas without ₹: quantities) · `stepper?` (− and + buttons, for small counts such as days and hours; min 0; `step="0.5"` for halves) · `align="right"` (table columns). The value stays a plain number. With any of them `className` places the whole box. Scrolling over a focused number box never changes it.
- **`FormChoice`** (`components/forms/FormChoice`) — tap buttons for two to four short, fixed options in a react-hook-form form, instead of a `Select`: `control` · `name` · `options` · `disabled?` · `onPick?(value)`. The single child of a `Field`, which names it. `BILLING_CYCLES` are in `components/forms/billingCycles`. Tests: `pickChoice(user, label, option)` / `choice(label, option)` from `src/test/pickChoice`.
- **`MoreDetails`** (`components/forms/MoreDetails`) — a closed section for optional fields: `items: { label; value? }[]` (what is inside, `value` as shown, e.g. `formatMoney(x)`) · `label?`. Rules: `docs/features/detail-pages-ui.md` "Forms".
- **`DateInput`** — every date field. `value` (IST day key `YYYY-MM-DD`, or `''`) · `onChange(iso)` · `min?` · `max?` (day keys, inclusive) · `clearable?` (emptying sends `''`; otherwise it reverts) · `disabled?` · `sheetTitle?` (phone sheet title; inside a `Field` with a text label it is that label, else "Choose date") · `size?` · `id?`/`name?`/`onBlur?`/aria props · `className?` (placement) · `ref` (the text box). A typed `DD/MM/YYYY` box (accepts `2412`, `24/12/26`, `24-12-2026` and a pasted `2026-12-24`; a complete date counts as soon as it is typed, the rest on blur or Enter; a day that doesn't exist or is out of range goes back to the last good value; ↑/↓ move a day; Enter on a committed value submits the form). A "Choose date" calendar button sits beside the box. Form fields that are required still pass `clearable`, so the form's own required message shows instead of the box snapping back (leave it off only where an empty value would lose work, e.g. Close date). Desktop: the calendar drops down under the field (arrow keys, PageUp/PageDown months, month name opens the month grid, Today / Yesterday). Phone: tapping the box opens a bottom sheet (typed box + calendar + `Done`). Auto-wired by `Field`. Text font, not mono.
- **`MonthInput`** — a month field. `value`/`onChange` month keys (`YYYY-MM`) · `min?` · `max?` · `disabled?` · `sheetTitle?` · `id?`/aria props · `className?`. Shows `December 2026`; opens the calendar's month grid (popover / phone sheet). Auto-wired by `Field`.
- **`FormDateInput`** (`components/forms/FormDateInput`) — `DateInput` for react-hook-form: `control` · `name` + the `DateInput` props except `value`/`onChange`/`onBlur`/`name`. The single child of a `Field`; the field's error focuses it. Tests fill it with `pickDate(user, label, iso)` from `src/test/pickDate` (types `DD/MM/YYYY`, no Enter), or `fireEvent.change` with the full date; to empty it, change to `''` then blur. Its value shows as `DD/MM/YYYY` (`toHaveValue('24/12/2026')`). `onValueChange?(iso)` runs a side effect after a change (e.g. period end from start).
- **Never `type="date"` or `type="month"`** on an `Input` or native input: use `DateInput` / `FormDateInput` / `MonthInput`, so every date looks and behaves the same. `npm run lint` (design-token check) fails on them.
- **`Checkbox`** — `label?` + native input props (forwardRef). Use it bare: `<Checkbox label="Include GST" {...register('gst')} />`, not inside `Field`. Several related checkboxes → group them in a `Fieldset`.
- **`Fieldset`** — `legend` + native fieldset props. Titled group of fields or checkboxes; looks like a card (card background, 12px radius, muted legend).
- **`FilterBar`** — wrapping row above a list for search and filter controls (children stack full width at ≤480; it sets `--search-flex: 1 1 240px` so a `SearchInput` inside grows to fill the row, while outside a `FilterBar` the input is content-sized). Div props.
- **`SearchInput`** — the search box of a list page. `label: string` (required → `aria-label`) · `hint?: string` (shortcut kbd at the right, e.g. `/`, hidden at ≤768) · native input props (`value`, `onChange`, `placeholder`…) · forwards `ref` to the `<input type="search">`; `className` goes on the wrapper (placement only). 38px, 44px / 16px font at ≤768. Place it first inside `FilterBar`, which sizes it (grows from 240px, max 360); anywhere else it is content-sized, so it is safe in a column container too.
- **`SegmentedControl<V extends string>`** — single-choice filter with 2–6 short options shown inline. `size?: 'md' | 'sm'` (`sm` is compact, for under a chart) · `fill?` (full width, in a form) · `disabled?` · `options: { value: V; label: ReactNode; dot?: 'info' | 'warning' | 'success' | 'danger' }[]` · `value: V` · `onChange(v: V)` · `label: string` (accessible group name). A `role="radiogroup"` of `role="radio"` buttons with `aria-checked`; arrow keys (and Home/End) move and select, only the checked option is tabbable. Stretches full width at ≤768 (44px options, `sm` included: compact only above 768). Use it for a type/state switch everyone uses (All / Delivery / Return); longer or rarer option lists stay a `Select`.
  ```tsx
  <SegmentedControl label="Type" value={type} onChange={setType}
    options={[{ value: 'all', label: 'All' }, { value: 'delivery', label: 'Delivery', dot: 'info' }, { value: 'return', label: 'Return', dot: 'warning' }]} />
  ```

### Menus

- **`Menu`** — `trigger: (props) => ReactNode` (spread `props` onto a `Button` or `IconButton`; it carries `onClick`, `aria-expanded`, `aria-haspopup`, `aria-controls` and the ref) · `align?: 'start' | 'end'` (default `end`) · `width?: 'default' | 'wide'` (`wide` = 340px for rich items such as notifications; full width at ≤480 like every menu; never size the panel from a page) · `className?` (on the root wrapper around trigger + panel — placement only) · `menuClassName?` (on the `role="menu"` panel) · other native div props (go to the panel, e.g. `aria-label`) · `children`. The panel is portalled to `document.body` and fixed-positioned from the trigger (flips above when there is no room below; closes on scroll, repositions on resize), so table wrappers and cards never clip it; its z-index is `--z-menu` (above `--z-modal`, so a menu opened inside a Modal shows over it). Closes on outside click, Escape and Tab; returns focus to the trigger; arrow keys, Home and End move between items (ArrowUp with nothing focused → last item). Escape is `preventDefault`ed, so a Menu inside a `Modal` closes only the Menu. At ≤480 the panel spans the viewport width (16px gutters) under the trigger.
- **`MenuItem`** — `onSelect?` (or `to?` for a router link) · `unread?` (accent tint + leading bar, e.g. unread notifications; sets `data-unread`) · `tone?: 'danger'` (destructive item, danger text while enabled, e.g. a header menu's Delete) · native button props. Closes the menu after select. `aria-disabled` items never run `onClick`/`onSelect` and never navigate. **`MenuLabel`** (small heading inside a menu), **`MenuDivider`**.
  ```tsx
  <Menu trigger={p => <IconButton label="More actions" icon="menu" {...p} />}>
    <MenuItem to={`/bills/${bill._id}`}>Open</MenuItem>
    <MenuDivider />
    <MenuItem onSelect={() => setDeleting(bill)}>Delete</MenuItem>
  </Menu>
  ```
- Never build a dropdown with your own state and absolute positioning.

## Recipes

**List page (`docs/features/list-pages-ui.md`)** = `ListPage` (title, `create`, `primary`, `menus`, `figures`, tabs) + `ListToolbar` + `Card padded={false} flush` holding a `DataTable` with a `mobile` spec. Same frame on every list; no ⋯ in the phone top bar or on phone rows.
- **Paging:** every `DataTable` pages itself 25 rows at a time and shows the kit `Pagination` bar only when there are more rows; it returns to page 1 when the rows change. Never build a pager by hand.
- **Lists that grow without bound (challans, bills)** page on the server: `useGet…PageQuery({ businessId, page, pageSize: LIST_PAGE_SIZE, search, status, … })` returns `{ rows, total }`; keep `page` in `useListPage(filtersKey, total)` (resets on filter change, clamps when the total shrinks), debounce search with `useDebouncedValue`, and pass `pagination={{ page, pageSize, total, onPageChange: setPage }}` to `DataTable`. Filters and search must then be sent to the backend, never applied to the page in the browser.
- Whole-list queries (`useGet…Query`) load every backend page via `fetchAllPages`; there is no 100-row cap.
```tsx
import { formatDate, formatMoney } from '../utils/format';

<ListPage title="Bills" idPrefix="bills" create={{ label: 'Generate bill', onClick: openCreate }}
  primary={<Button variant="primary" icon="plus" onClick={openCreate}>Generate bill</Button>}
  menus={[{ label: 'Tools', items: tools }, { label: 'Reports', items: reports }]}
  figures={<BillsSummary />}>
<ListToolbar noun={NOUN} count={total}
  search={{ label: 'Search bills', placeholder: 'Bill no. or party', value: q, onChange: setQ }}
  filters={[{ id: 'status', label: 'Status', quick: true, value: status, onChange: setStatus, options: STATUS }]} />
<Card padded={false} flush>
  <DataTable
    aria-label="Bills"
    noun={NOUN} loading={isLoading && 'Loading bills…'} refreshing={isFetching && !currentData}
    columns={[
      { key: 'billNumber', header: 'Bill', render: b => <DocNumber value={b.billNumber} /> },
      { key: 'party', header: 'Party', render: b => b.partyName },
      { key: 'dueDate', header: 'Due', mono: true, hideOnMobile: true, render: b => formatDate(b.dueDate) },
      { key: 'total', header: 'Amount', mono: true, align: 'right', render: b => formatMoney(b.total) },
      { key: 'status', header: 'Status', render: b => <StatusChip status={b.status} /> },
    ]}
    mobile={{
      title: b => b.partyName,
      value: b => formatMoney(b.total),
      subtitle: b => b.siteName,
      badge: b => <StatusChip status={b.status} />,
      meta: b => [<DocNumber key="no" value={b.billNumber} />, formatDate(b.billDate)],
      actions: b => b.status === 'draft' && <Button size="sm" onClick={() => send(b)}>Send</Button>,
    }}
    rows={bills}
    rowKey={b => b._id}
    rowLink={b => `/bills/${b._id}`}
    empty={<EmptyState title="No bills yet" action={<Button onClick={openCreate}>New bill</Button>} />}
  />
</Card>
</ListPage>
```
Tables that open records use `rowLink`, not `onRowClick` + `navigate`; the matching detail page passes `recordNoun` to `DetailPageShell` for Prev/Next. Its route in `App.tsx` is wrapped in `RecordDeck` (`param`, `noun`) and the page reads its id with `useRecordParam`: that gives the "2 of 100" row, the card slide between records on phones and the end-of-list note. Never build another "n of m" pager.
Loading → `DataTable loading`, elsewhere `SkeletonRows` or the page's own bones (never a lone `Spinner` for page content); a record opened from a list shows at once through `useListedRecord`; error → `ErrorMessage onRetry={refetch}`.

**Dashboard** = `PageHeader` + a layout grid (page CSS) of `StatCard`s and `Card`s. Sections are `Card title=… count=… actions=…`; lists inside are `DataTable` in `Card padded={false}`.

**Detail page (`docs/features/detail-pages-ui.md`)** = `DetailPageShell` + `DetailSection` + `DetailField` from `components/DetailPageShell`, built on `PageHeader`, `StatusChip`, `SummaryStrip`, `ActionMenu`, `Tabs`/`TabPanel` and `Card`.
- `DetailPageShell` — `title` · `status?` (one `StatusChip` beside the title) · `statusTone?` (non-lifecycle chips only) · `backTo` + `backLabel` (back link "← Parties", accessible name "Back to Parties") · `recordNoun?` (Prev/Next) · `isLoading?` + `loadingLabel?` · `error?` + `onRetry?` · `summary?` (3–5 key facts) · `actions?: { primary?, edit?, more? }` (`primary` — the one most-used action for the record's state, `disabled` + `disabledReason` keep it focusable; `edit` — opens the record's form in `FormDialog`; `more` — `ActionItem[]`, danger last) · `locked?` (reason; Locked chip, no Edit) · `tabs?` + `activeTab?` + `onTabChange?` + `idPrefix?`. Tabs: Overview (most-used first, "Record info" last) → related lists → History. No inline editing and no buttons inside sections. Phones: primary in the fixed bottom bar; Edit, `call` and `more` as labelled `ActionTiles` under the summary (give each `ActionItem` an `icon`, and a `short` label when it is long) — automatic.
- `DetailSection` — a `Card`: `title` · `count?` · `actions?` · `padded?` (default `true`, sized for `DetailField` rows; `false` when the body is a `DataTable`). When every child is a labelled `DetailField` (fragments are fine), the body is one `<dl>` with a `<div>` per row; otherwise each field is its own `<dl>`. Rows have dividers between them, never after the last.
- `DetailField` — one read-only label/value row: `label` (sentence case; `""` = full-width value, e.g. notes) · `value?: ReactNode` · `mono?` (codes, phone, GST, amounts, quantities) · `emptyText?` (default "Not added", muted, always text font even on a `mono` field) · `hint?`. Values wrap long text/codes (`overflow-wrap: anywhere`).
```tsx
<DetailPageShell
  title={party.name} status={party.isActive ? 'active' : 'inactive'} recordNoun="party"
  backTo="/parties" backLabel="Parties" isLoading={isLoading} error={error} onRetry={refetch}
  summary={[{ label: 'Outstanding', value: formatMoney(due), mono: true }]}
  actions={{ primary: { label: 'Record payment', onClick: openPayment }, edit: { onClick: openEdit } }}
  tabs={[{ id: 'overview', label: 'Overview' }, { id: 'history', label: 'History' }]}
  activeTab={tab} onTabChange={setTab} idPrefix="party"
>
  {tab === 'overview' && (
    <DetailSection title="Contact">
      <DetailField label="Phone" value={party.contact.phone} mono />
    </DetailSection>
  )}
</DetailPageShell>
```

**Create/edit form** = the form inside kit `FormDialog` (`formId`, `submitLabel` "Save party", `isSaving`, `isDirty` = `formState.isDirty`, server `error`); the form has `id={formId}` and no Cancel/Save of its own. `useForm({ ...FORM_MODE, … })` (`components/forms/formUx.ts`: blur, then change), `handleSubmit(onValid, e => focusFirstError(e, setFocus))`, `<FormErrorSummary errors labels show={submitCount > 0} setFocus />` first in the form. One column; short related fields share a row; required first, optional in a closed `MoreDetails`. `inputMode` + `autoComplete` on every input. Never disable Save. After success `useToast().show('<Thing> saved')`.

**Form (other places: auth, inline panels)** = `Field` + control + `Button`, inside a `Modal size="form"` or a `Card`. A `size="form"` modal keeps its header fixed and scrolls its body, so a form never adds its own outer scroll area; its actions row sits at the end of the form.
```tsx
<form onSubmit={handleSubmit(onSubmit)}>
  <Field label="Party name" required error={errors.name?.message}>
    <Input {...register('name')} />
  </Field>
  <Field label="Rate per day" hint="Per piece" error={errors.rate?.message}>
    <Input mono inputMode="decimal" {...register('rate')} />
  </Field>
  <Field label="Item code" htmlFor="code">
    <div className={styles.codeRow}><Input id="code" {...register('code')} /><Button>Lookup</Button></div>
  </Field>
  <Checkbox label="Include GST" {...register('gst')} />
  <div className={styles.actions}>
    <Button onClick={onCancel}>Cancel</Button>
    <Button variant="primary" type="submit" loading={isSubmitting}>Save</Button>
  </div>
</form>
```
`styles.codeRow` / `styles.actions` are layout only (`display: flex; gap: var(--space-2)`).

**Auth page** (sign in, register, reset, invitation) = `AuthLayout` (`components/auth`: brand, `title` as the h1, optional `footer`; a deep green panel (`--brand-panel`) with `DeviceMorph` (`components/auth/DeviceMorph`, a phone that turns into a desktop monitor, played once; same timeline as the landing home page) fills the right side, hidden at ≤768; follows the app theme (the app drawn inside the device is pinned with `data-theme="light"`); `children` optional) + a form laid out with `components/auth/AuthForm.module.css` (`.form` column, `.full` full-width buttons, `.divider` "or" rule). Every control is `size="lg"` (`Input`, `Button`); errors from the submit are `<Notice tone="danger">`, confirmations `<Notice tone="success">`; the switch link ("New here? Create account", "Back to sign in") goes in `footer`. All fields are required, so no `required` asterisks: put `aria-required="true"` on the inputs instead. Secondary links on a label row use `Field labelAction`.
```tsx
<AuthLayout title="Sign in" footer={<>New here? <Link to="/register">Create account</Link></>}>
  <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
    <Field label="Email" error={errors.email?.message}>
      <Input size="lg" type="email" autoComplete="email" aria-required="true" {...register('email')} />
    </Field>
    <Field label="Password" error={errors.password?.message} labelAction={<Link to="/forgot-password">Forgot?</Link>}>
      <Input size="lg" type="password" aria-required="true" {...register('password')} />
    </Field>
    {error && <Notice tone="danger">{error}</Notice>}
    <Button size="lg" variant="primary" type="submit" loading={isLoading} className={styles.full}>Sign in</Button>
  </form>
  <div className={styles.divider}>or</div>
  <Button size="lg" className={styles.full} onClick={google}><GoogleIcon />Continue with Google</Button>
</AuthLayout>
```

**Status** = `<StatusChip status={x} />`. Overdue-by-days: `<StatusChip status="overdue">{days} days</StatusChip>`.

**Amounts** = mono, right-aligned, `formatMoney(n)` from `src/utils/format.ts` (₹ prefix, Indian grouping, decimals only when non-integer: `₹1,84,200`, `₹99.50`). In a sentence: `<span className="mono">{formatMoney(amount)}</span>`. Never `toLocaleString()` without `'en-IN'`. Where space is tight — `StatCard`/`ChartCard` headlines that sum a range and chart axes — use `formatMoneyCompact(n)` from the same file (`₹45k`, `₹38.4L`, `₹1.2Cr`; under ₹1,000 whole rupees); chart tooltips, tables and single-month tiles keep full `formatMoney`.

**Dates** = `formatDate(d)` from the same file: `16 Nov` this year, `16 Nov 2025` otherwise; a date-only `YYYY-MM-DD` string is that local day; `formatDate(d, FULL_DATE)` (or `{ year: 'always' }`) always keeps the year: use it on financial documents (statements, invoices) where every date must be unambiguous; missing/invalid → `''` (a `DetailField` then shows "Not added"). `formatDateTime(d)` → `16 Nov, 3:05 pm`. Month headings (calendars, salary) → `formatMonth(year, month1to12)` → `November 2026`. An empty value outside a `DetailField` (a table cell) → `<NotAdded />` from the kit. Known debt: several older list pages still print `—` for empty cells; new code uses `NotAdded`. `formatMoney` never shows `-₹0`. Dates are text font everywhere: table cells, phone-list meta, `DateInput` (no `mono`).

## Copy rules

- Sentence case; short; verbs on buttons ("Save bill", "New challan", "Try again").
- Every line must earn its place: no subtitles under page titles, no hint that repeats the label, no "Manage your …" prose. Empty states: one line + one action.
- No ✦, emoji, exclamation marks, "AI-powered", "magic", "seamless".
- No terminal idioms: no `[STATUS]`, `>`, `_`, `//`, `$`, UPPERCASE labels, "Loading..." with ellipsis theatre.
- Never remove data, columns, fields or actions while trimming copy without asking.

## Mobile is part of every change (not a follow-up)

Staff use the app on site on phones, so a desktop-only change is incomplete. Check every change at 1280, 768 and 375.

**Breakpoints** (don't invent others): `max-width: 768px` = mobile (sidebar becomes a drawer, forms stack, modals go full-screen, `--page-pad` 16px); `max-width: 480px` = narrow phone (single-column grids, icon-only chrome).

1. Mobile overrides live in the **same module file**, in a `@media (max-width: 768px)` block at the bottom. Desktop styles are the base.
2. **Touch targets ≥ 44px** for buttons, inputs, tappable rows. The kit already does this for `Button`, `IconButton`, `Field` controls, `Checkbox`, `MenuItem`, `Tabs` and clickable table rows — don't undo it.
3. **Inputs/textarea `font-size: 16px` minimum** on mobile (iOS zooms otherwise). Kit controls already comply; any non-kit input must too.
4. Full-height surfaces use `100dvh` with a `100vh` fallback line before it.
5. Fixed/full-screen chrome pads with `env(safe-area-inset-top|bottom, 0px)` (`viewport-fit=cover` is set).
6. Side panels or docked surfaces that don't fit become full-screen overlays (`position: fixed; inset: 0`) with their own close control (see `Modal`, `components/assistant/AssistantPanel.module.css`). Z-index via the `--z-*` tokens.
7. No horizontal page scroll. Tables scroll inside their own wrapper (`DataTable`/`Table` do this); drop secondary columns with `hideOnMobile`; flex rows wrap or stack.
8. Stats grids go to 2 columns at ≤768; crowded toolbars collapse labels to icons at 480 (keep `aria-label`, use `IconButton`).

**When unsure, ask before building.** If the mobile treatment isn't obvious from these rules or an existing pattern (should this table become cards? should this go full-screen? what is hidden on a narrow phone?), stop and ask the user, with 2–3 concrete options and a short sketch. Obvious cases don't need a question.

## Changing the design

The design is meant to be changed in one place.

- **A value** (a colour, radius, spacing, font) → change the token in `src/globals.css` `:root`. Everything follows.
- **A pattern** (how all tables, buttons, chips, cards look) → change that component's `ui/X.module.css` (or `ui/X.tsx` for structure). Every page follows.
- **A status colour** → the map in `ui/status.ts`.
- **A new pattern** → add a new kit component: `ui/X.tsx` + `X.module.css` + `X.test.tsx`, tokens only, variants as props, native props spread, export it from `ui/index.ts`, add a row to `ui/README.md` and an entry in this skill.
- **Never fork a pattern**: no page-local table/button/badge/card CSS, no "slightly different" copy of a kit component, no overriding kit classes from a page module. If a page genuinely needs a variant, add it to the kit as a prop.
- There are no legacy global classes any more (`.btn`, `.data-table`, `.status`, `.card`, `.link-accent`, `.text-empty` were removed); every pattern comes from the kit.

## Token check

`npm run lint` runs `node scripts/check-design-tokens.mjs --strict` after ESLint: **any finding fails lint** (exit 1). Run it without `--strict` to just print findings (exit 0). It flags, outside `src/globals.css` (it defines the tokens), tests and the one allowlisted file (`GoogleIcon.tsx`, brand colours). The kit (`src/components/ui/**`) is scanned like everything else:

- hex colours, `rgb/rgba/hsl/hwb/lab/lch/oklab/oklch` colours and named colours (`white`, `red`, ...) in CSS values, and hex/rgb colours in `.ts/.tsx` string literals;
- `font-family` that isn't exactly one font token, and `font:` shorthand without a font token;
- `box-shadow` containing anything but `none` or `var(--…)` tokens (checked across multiple lines);
- `border-radius` with a literal px/rem/em value (use `--radius-*`; `0` and `%` are fine);
- `style={` in `.tsx`.

The kit is not excluded, so kit CSS must use `--radius-*`, `--shadow-*` and `--ring-*` tokens too. There is no directory exemption; if kit geometry ever truly needs a literal, add a narrow per-line escape to the script rather than excluding files.

Comments, `#id` selectors, URL fragments and JSX text like `Bill #123` are not findings. The scanner is exported and tested in `scripts/check-design-tokens.test.mjs`. Read the finding list, don't just check the exit code.

## Checklist for any UI change

- [ ] Used kit components for every pattern they cover; imported from `components/ui`.
- [ ] Page module CSS is layout only (grid/flex/gap/margins with `--space-*`); no colours, fonts, borders, radii or shadows on kit-owned patterns; no kit classes overridden.
- [ ] Zero inline `style={}`; every value a `var(--…)` token.
- [ ] Status via `StatusChip status={x}`; amounts/quantities `mono` + right-aligned; doc numbers via `DocNumber`.
- [ ] Forms: `Field` with `error` and `required` props, auto-wired child or `htmlFor` for wrappers, bare `Checkbox`, `Button loading` on submit.
- [ ] Icons via `Icon`/`IconButton`; no emoji, no inline SVG in pages.
- [ ] Dates through `DateInput`/`FormDateInput`/`MonthInput` (never `type="date"`/`"month"`); tabs through `Tabs` + `TabPanel`; paged views slide with `SlideView` + `useSwipe`, and nothing moves under reduced motion.
- [ ] Copy: sentence case, no filler, no AI tropes, no terminal leftovers; mono only for numbers.
- [ ] Mobile at 768 and 375: no horizontal scroll, ≥44px targets, 16px inputs, `hideOnMobile` on secondary columns, full-screen modals/panels, `dvh` + safe-area where fixed.
- [ ] `npm run lint` clean, including no new design-token findings in files you touched.
- [ ] Looks native beside the dashboard, a list page and a form — compare side by side.

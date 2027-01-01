# AI assistant (UI)

The assistant is a chat that answers in text and in display blocks (cards, tables, stats, guides,
confirm cards, draft forms) with buttons. Backend rules, events and tools: backend
`docs/features/assistant.md` (separate repo).

## Files

| File | Role |
|---|---|
| `AssistantChatProvider.tsx` | All chat state and actions (turn parts, send / confirm / card actions, voice, photos, page context, tag invalidation, business-switch reset). Mounted once in `Layout`, so every view shows the same conversation. Props: `pageContextOverride` (replaces the page provider's context) and `onInvalidate(tags)` (called after a write's local invalidation) |
| `assistantChatContext.ts` | The context, `useAssistantChat()`, `MAX_IMAGES`, `loadMarkdown` |
| `AssistantChat.tsx` | The chat view: messages, chip, staged photos, composer. `variant: 'panel' \| 'stage' \| 'phone'` (stage caps the column at `--chat-stage-max` and centres it; phone: see Phone chat). `onAppLink(to)`: a click on an in-app link in the messages goes there instead of the router (new-tab and other-origin links are left alone) |
| `AssistantPanel.tsx` | The docked side panel: header (New chat, close), resize bar, `AssistantChat variant="panel"` |
| `PhoneAssistant.tsx` | The phone's full-screen chat: header (☰ past chats in a drawer, ✎ New chat) and `AssistantChat variant="phone"` |
| `useMessageQueue.ts`, `MessageQueue.tsx` | Messages sent while it works, and their strip in the message box (see Queue and Stop) |
| `plainAnswer.ts` | Reads a typed reply to a question as a plain yes or no (English, Hindi, Hinglish) |
| `AnswerFeedback.tsx`, `feedbackReasons.ts` | Thumbs and form under an answer (see Feedback) |
| `usePhoneChatScroll.ts` | How the phone chat scrolls (below) |

## Phone chat

- One rounded message box holds the staged photos, page chip, text (one line, grows to six) and tools;
  the keyboard behaviour is in `mobile-shell.md`.
- Sending closes the keyboard and moves the question to the top; the last exchange is at least as
  tall as the list, so the answer fills in below without moving the question.
- Later output (card buttons, confirms) is followed only when the user is at the end; scrolled up,
  a ↓ button goes to the latest message. Dragging the chat down closes the keyboard.
- The screen stays mounted while closed; reopening restores the reading position.

## Parts model (`useAssistantTurn.ts`)

The chat is an ordered list of parts kept by a reducer:

| Part | Meaning |
|---|---|
| `user` | the user's message (and attached images) |
| `text` | the assistant's final answer |
| `display` | one tool's blocks, keyed by `toolCallId` |
| `confirm` | a proposed write, with an `outcome` (`confirmed` / `cancelled` / `failed` / `replaced`) once answered |

- A turn is added once, from the HTTP result (`result`): its `displays` (one part per
  `toolCallId`, de-duplicated) then the `message` as the `text` part, rendered through
  `AssistantMarkdown`. Nothing is rendered while the turn runs except the status line (`Thinking…`
  or the running tool's label from `assistant:tool`), so a shown answer never changes. The panel
  does not listen to `assistant:delta`, `assistant:step-end` or `assistant:display`. The backend
  sends only the displays that belong with the answer (last read step + write results).
- Layout is chat-style: the user's message is a right-aligned bubble (`.message.user`); the answer
  (`.answer`) is plain text across the column with no bubble, `--text-base`, and cards, tables,
  confirm cards and draft forms sit full width in the flow (`.part`).
- The markdown renderer (`AssistantMarkdown`, lazy) is preloaded when the panel opens, so an answer
  never flashes as plain text first.
- `result` with `awaiting_confirmation` adds a `confirm` part; `resolveConfirm` sets the outcome of
  the latest open one.
- `result` with `working`: a long change goes on in the background. The chat stays busy until
  `assistant:turn-done` brings the answer; every 5 s it also reads the conversation (`working:
  false` = done) in case the event is missed. New chat or another past chat can be opened meanwhile,
  and reopening a chat that still works waits the same way.
- A request that was cut off (network drop, 502/504/524) is not a failure when the chat's id is
  known (`assistant:started`): the chat waits as above. If the server never stored the message, the
  error shows and the message stays on screen; otherwise the app's data is refreshed, since what the
  turn changed is not known.
- Switching business (`currentBusinessId` changes, not on first render) starts a new conversation:
  the old cards, links and downloads belong to the previous business.
- New chat and a business switch bump a run token (`runRef`) and unlock the input: a request still
  in flight is ignored when it lands (no result, error or busy change in the new chat).
- Every chat, confirm and button request sends a fresh `turnId` (minted in `setBusyState(true)`);
  the backend echoes it on that request's socket events. `isOurs` ignores events while idle and,
  when an event has a `turnId`, any other turn's: the room is per user, so another tab's first turn
  (no `conversationId` yet) can't leak in. Events without one (older backend) fall back to the
  `conversationId` check.

## Feedback

- An answer with an `answerId` shows thumbs up / down (`AnswerFeedback`). A tap saves the rating at
  once and is put back if saving fails; the same thumb again takes it back.
- Thumbs down also opens a form (reasons, comment). Only **Send** shares the question, the answer,
  the page and the user's name, and the form says so: keep that line true when the backend stores
  more or less (`docs/features/assistant.md` → Feedback in the backend).
- Ratings live beside the parts (`ratings` / `setRating` in the chat context), not in them, because
  a change of `parts` scrolls the chat to the end.
- `/assistant-feedback` (`AssistantFeedbackPage`) lists every business's feedback for people with
  `user.platformAdmin` (from `/auth/sync`); its menu item is `platformOnly`.

## Queue and Stop

- The box is never locked. A message sent while a turn runs waits in `queue` with the page and photos
  it was sent with; the strip offers Send now, Edit and Remove. When the turn ends the first one
  goes by itself.
- It does not go while a question is open (it was written before the question was seen), nor after
  Stop or an error (`queuePaused`, "On hold") until a turn goes through again.
- **Stop** (`POST /assistant/stop`, by `conversationId` and `turnId`) shows "Stopping…" until the
  turn's own result arrives; the backend finishes the record in progress. While photos are still
  going up it also cancels the upload. "Send now" on a waiting message stops the work first.
- New chat, another chat or a business switch puts the text of unsent messages back in the box. The
  chat that was left goes on working on the server; its late answer only refreshes the app's data.
- **Answering a question by typing or voice:** a message of nothing but yes/no words presses the
  card's own button (`data-answer="yes"`, or Cancel), so a form is saved as it stands on screen and
  a missing reason still stops it. Anything else is sent with `answers` = the question's `runId`:
  the card reads "Replaced" and the assistant follows the message. A question without a `runId`
  (older backend) keeps the box locked.

## Block components (`components/assistant/blocks`)

Two or more record cards in a row (e.g. many edited challans) are drawn as one `RecordList`
(`recordRun` in `resultGroups.ts` finds the run): a line per record that opens to its full card, an
Open link, and the first 5 until "Show all".

`DisplayBlocks` switches on `block.type`: `card` (`CardBlock`), `table` (`TableBlock`), `stats`
(`StatsBlock`), `guide` (`GuideBlock`), `progress` (`ProgressBlock`, see Background jobs), `run` (`RunBlock`, see Changes). Unknown types render nothing (an older frontend stays safe
with newer blocks). `confirm` blocks are not rendered there: the panel renders them with
`ConfirmBlock`, wired to the pending action. Built from the `ui/` kit; CSS in `DisplayBlocks.module.css`
is layout only.

### Changes (`RunBlock`, `ConfirmBlock`)

- `RunBlock`: one small card per change, however many records it covers: the title ("Updated 46
  challans"), the change itself when it is the same for all, and lines that open to the records
  changed, put back, or not changed with the reason. **Undo** shows when the backend says a record
  can be put back. It reads the live run (`useAssistantRun`, tag `AssistantRun`, event
  `assistant:run`, polled while running).
- `ConfirmBlock` with `run`: one question for the whole job, records and left-out ones a tap away.
  `needsReason` adds `BillsTouched` (issued bills stay; a credit/debit note is drafted) and a
  required Reason, pre-filled with the user's own words. `tone: 'danger'` gives a red Confirm and
  "Keep as is" in place of Cancel (a card that cancels something must not have a Cancel button).
- After a write call `refresh(tags)` from the chat context, not `invalidateTags`: in AI mode it also
  reaches the app frame.
- Confirm sends the question's `runId`, so an answer on one device can't approve a newer question.
- Every chat, confirm and action request sends `client: 2`; without it the backend answers the way
  older apps understand.

### Value formatting (`ValueText`, `values.ts`)

Every cell or field is a typed value `{ kind, value }`:

| kind | Rendering |
|---|---|
| `money` | `formatMoney`, mono; a non-numeric string is shown as is |
| `date` | `formatDate` (empty result shows "Not added") |
| `docNumber` | kit `DocNumber` |
| `qty` | mono, `en-IN` grouping for numbers |
| `code` | mono |
| other | plain text |

`null`, missing or blank values render the kit `NotAdded`. Money and qty columns are right-aligned
(`alignOf`) unless the column sets `align`. The frontend only formats; values come from the backend
mappers, never from model text.

## Page context

- Each message carries the page it was sent from (`pageContext` form field, backend
  `assistantPageContextSchema`; type `AssistantPageContext`): the path, plus what the page
  registers with `useAssistantPageContext(part)` (`components/assistant/pageContext.ts`). The part is
  cleared when the page unmounts; `AssistantPageContextProvider` (mounted in `Layout` around the
  routes and the panel) holds it, and `useCurrentPageContext` returns it clipped to the backend
  limits (labels 120, ≤ 50 ticked rows, ≤ 10 non-empty filters).
- Detail pages (party, agreement, quotation, challan, bill, note, payment, item) register
  `{ tab, record: { type, id, label } }`; list pages (bills, challans, notes, payments, parties,
  inventory) register `list` (filters + search) and `selected` (ticked rows from `useBulkSelection`).
  A new page with a record or a bulk-select table registers the same way.
- The panel shows it as a chip above the composer (`pageContextLabel`: "Bill INV/1 · Payments",
  "3 bills selected", "Bills · overdue", else the page name). ✕ leaves it out of the next messages
  until the context changes.

## Link policy (`linkPolicy.ts`)

One helper module decides every link the assistant renders: `isInAppPath` (starts with `/`, not
`//`), `isAppRoute` (an in-app path matching one of `APP_ROUTE_PATTERNS`, query/hash allowed) and
`isDocsUrl` (starts with `https://billpromax.com/docs/`). Card and table links, a table's `moreLink`
(`blocks/BlockLink.tsx`) and `GuideBlock` use `isInAppPath` (the backend builds those from
`appLinks`); `AssistantMarkdown` uses `isAppRoute`, since the model writes those links itself. A link
that fails renders as plain text.

## Markdown (`AssistantMarkdown`)

Assistant text is markdown (GFM). Raw HTML is never rendered (`skipHtml`). The panel loads
`AssistantMarkdown` with `React.lazy` (`MarkdownText`), so `react-markdown` is its own chunk, fetched
with the first answer; until then the text shows as plain text.

Help guides: the backend's `search_guides` / `read_guide` tools return `guide` blocks
(`GuideBlock`), and the model may link a guide URL in its answer; both open in a new tab.

- Answers are text first: the model links the entity it names inline, e.g. `[Prop 2x2](/inventory/<id>)`,
  from a `link` value in its tool results (the backend also drops other links before saving).
- Paths of known app routes (`isAppRoute`) become router links (kit `TextLink`), then call
  `onNavigate`. Any other path (`/admin`, `/bills/x/y`, `//host`, `/\host`) is plain text.
- `https://billpromax.com/docs/...` is a kit `TextLink` that opens in a new tab (`noopener noreferrer`).
- Any other URL is shown as plain text, not a link.
- Images render their alt text only (no external fetches).
- Tables get a scroll wrapper.

In-app paths the assistant may use are `APP_ROUTE_PATTERNS` (`appRoutePatterns.ts`), copied from the
backend `links.ts`. It is a contract test only: `appRoutePatterns.test.ts` reads `App.tsx` and fails
if a pattern is not a route. At runtime answer links are checked against it (`isAppRoute`); block
links only by the `/` path rule, as the backend builds them from its own list. When you add or rename a route the assistant links
to, change both lists.

Report cards (`run_report`) link `/reports/:type?<filters>&run=1`: the report page previews on open and
offers PDF/CSV/Excel, so report figures are never drawn in chat. Settings cards link `/business`, team
and year close tables `/team` and `/year-close`. Share link cards link the portal
`/share/:token` (a public route).

## Buttons (`ActionButtons`, `AssistantChatProvider.onCardAction`)

- **`tool`**: calls `useRunAssistantActionMutation` (`POST .../assistant/action`) with `tool` and
  `input`: no model call. The result goes through `applyResult` like a chat turn. A write still
  returns a confirm card; nothing is saved before Confirm. Variant comes from `tone`, else secondary.
- **`download`**: not a tool call. Bills use `useLazyDownloadBillPdfQuery`, challans
  `useLazyDownloadChallanPdfQuery`, quotations `useLazyDownloadQuotationPdfQuery`, with the block's
  `fileName`.
- **Disabled rules:** `tool` buttons are disabled while a turn is running or a write is pending
  (the backend also answers 409). Downloads stay enabled. `onCardAction` re-checks the same guards.
- The backend drops `tool` buttons the user's role may not run, so the frontend shows what it gets.

## Confirm cards

`ConfirmBlock` shows title, fields (via `ValueText`) and Cancel / Confirm; both are disabled while
busy. Confirm or Cancel calls the confirm mutation; on success the part gets its `outcome` and the
card collapses to its title and a status chip. An approved write whose result is `status: 'error'`
with no `invalidate` saved nothing, so its outcome is `failed` (danger "Failed" chip), not
`confirmed`. A failed request leaves the card actionable. Older
backends send only a `summary`, so the panel builds a one-field card from it (`confirmCardOf`).

## Draft forms (`DraftBlock`)

When the pending action carries `draft` (`AssistantDraftBlock`: `form`, `toolName`, `toolCallId`,
`values`; only when the batch has one write whose tool has a draft), the panel renders `DraftBlock` (a dispatcher over the form components; shared footer and answered
state in `draftParts.tsx`) in
place of the confirm card. Forms:

- `challan` (`create_challan`): title "Delivery challan" / "Return challan", party name read-only;
  date (required), item quantities, remove a line (the last line stays), transporter
  (picked from the transporters list, or typed), vehicle, cartage, reason.
- `challanItems` (`update_challan_items`): title "Edit challan items", challan number read-only; item
  quantities, remove a line, reason.
- `bill` (`generate_bill`, `BillDraft.tsx`): title "New bill", party and agreement read-only; from
  and to (end on or after start), bill date, discount % (0 to 100), notes. Saves with "Generate bill".
- `party` (`update_party`, `PartyDrafts.tsx`): title "Edit party", code read-only; name, contact
  person and phone required, email (checked), GSTIN, notes. A field the draft had and the user
  empties is sent as `''` (clears it). Saves with "Save party".
- `site` (`add_site`): title "New site", party read-only; address required, state code (2 digits),
  site code. Saves with "Add site".
- `agreementRates` (`change_agreement_rates`): title "Change rates", party and agreement read-only;
  effective date, one line per item (current rate as the hint, new rate 0 or more), remove a line
  (the last stays), reason. Other line keys (damage/short rates) and `confirmNegative` pass through.
  Saves with "Save rates".
- `inventoryItem` (`create_inventory_item` / `update_inventory_item`, `StockPaymentDrafts.tsx`):
  title "New item" or "Edit item" (when `itemId` is set); code, name, category, unit required;
  quantity (whole number, new items only), rate/day and damage rate (0 or more), description. Saves
  with "Save item".
- `payment` (`record_payment`): title "Record payment", subtitle `party · bill`; amount above 0,
  date, type (received / paid out), method, reference, notes. Switching to paid out drops the bill (a payout never links to a bill). Saves with "Save payment".
- `employee` (`create_employee` / `update_employee`, `AdminDrafts.tsx`): title "New employee" or "Edit
  employee" (when `employeeId` is set); name and type required; a transporter needs a vehicle number;
  phone, designation, joining date, salary type with monthly salary or daily rate, notes. Saves with
  "Save employee".
- `businessSettings` (`update_business_settings`): signatory and title, credit-note deadline (MM-DD,
  checked with `creditNoteDeadlineSchema`), payment due days (0 to 365), invoice / challan / quotation
  terms. An emptied text setting the draft had is sent as `''`. Saves with "Save settings".
- `quotation` (`create_quotation` / `update_quotation`, `QuotationDraft.tsx`): title "New quotation"
  or "Edit quotation" (when `quotationId` is set), subtitle `number · party · site`; start (required),
  valid until (required on edit; 30 days when empty on a new quote), billing cycle, payment due days
  (0 to 365), deposit and cartage (0 or more), one row per item (rate a day required, damage and
  short rates optional), remove a line (the last stays), notes. Saves the full line list with
  `replaceRates: true` so a removed line is dropped. Saves with "Save quotation".

Quantities must be whole numbers of 1 or more. Save calls confirm with `approve: true` and
`overrides: { [toolCallId]: values }`: the original values with the edits applied, empty optional
text dropped, other keys (damaged items, charges, notes) passed through. The backend re-validates
them with the tool schema and runs the change-gate preflight; a refusal (400, e.g. a billed month
needs a reason) shows its message in the panel notice and the form stays with its edits. Cancel
declines like the confirm card. Once answered the form collapses to its title and outcome chip.

## Background jobs (`ProgressBlock`)

Long work the assistant starts (monthly bills from chat) runs on the backend queue and the tool
returns a `progress` block `{ jobId, kind, title, total }`. The block is stored with the turn and
never changes; `ProgressBlock` reads the live job with `assistantApi.getAssistantJob`
(`GET /assistant/jobs/:jobId`, tag `AssistantJob`):

- refetches on each `assistant:job` socket event for its `jobId` and polls every 5s
  (`JOB_POLL_MS`) until the job is `done`, in case an event is missed;
- running: an info `Notice` "Making bills: 3/12 done" with a `CoinProgress`;
- done: "12 bills made, 1 failed", a table of what was made (bill link, party · site, total) and a
  warning `Notice` listing failed items with their reasons;
- when it saw the job running and then done, it invalidates the kind's tags (`monthlyBills`:
  `Bill`, `BillNote`, `Dashboard`). A job already done when the card mounts (an old conversation)
  invalidates nothing.

**Challan photo scans** (`kind: 'challanScan'`): a message may carry up to 30 photos (`MAX_IMAGES`);
before sending, `utils/shrinkImage.ts` re-encodes any photo over 700 KB as a JPEG whose longer side is
at most 1600px (photos it cannot decode go as they are), three at a time. While they go up, the
status line shows "Preparing photos 12/30", then "Uploading photos 40%" with a kit `CoinProgress`
(`upload` in the chat context); a message with photos is sent by `api/postWithProgress.ts`
(XMLHttpRequest, since fetch can't report upload progress; same token, `{ data } | { error }`
shape and 401 logout as the base query). Once every byte is up the usual status line returns.
Photos are kept on the server for 24 hours, or until their row becomes a challan, so a
thumbnail can be empty on an older scan. The backend's `scan_challan_photos` scans
them 5 at a time. One card (`ScanFlow`, kit `Steps` on top) then takes them to challans:

| Step | Shows |
|---|---|
| Scan | Progress bar, "Scanning photos 12/30" |
| Review (`ScanReview`) | "Needs a check" rows with the reason, then "Ready" rows (first 5, "Show all N") |
| Create | The same bar, "Creating challans 17/29" |
| Finished (`ScanDone`) | "Created" with Open links, then "Not created" with the reason |

The step comes from the scan job, its `followUpJobId` (the latest create run) and that run's status,
so a reopened chat lands on the right one. Rules are in `scanRows.ts`.

**Review.** A row needs a check (`needsFix`) when it is not ready, or when the last create run failed
on it; `fixReasons` gives the reason. "Fix N challans" opens `ScanRowDialog` for just those, one after
another ("Fix 1 of 4: Photo 3"), Save and next / Skip; a row another save settled (two photos with one
number) is passed over. Every row has Edit and a cross, which takes it out of the scan
(`{ removed: true }`, kept on the server); "Put back" returns all removed ones. "Create N" makes every
ready row; the rest wait under "Not created". Photos that could not be scanned are listed with why.
Before anything is created the scan saves no records, so it invalidates no tags.

**The form** has the photo beside it (above it on phones; `ScanPhoto`, fetched with the user's token
and kept as an object URL string, never a Blob; tap opens it full size) and what to check on top. It
edits type, party (its only active site is picked with it), site, date, challan number (blank = next
number), items, damaged items on a return, transporter (`TransporterPicker` or typed), vehicle and
cartage (blank = the agreement's, 0 = none). Save sends `assistantApi.editAssistantScanRow`
(`PATCH /assistant/jobs/:jobId/items/:key`) and writes the returned job into the scan's cache. A save
that still has a problem (the number already exists) keeps the form open with the reason.

**Create and finish.** "Create N" sends `createChallansFromScan`
(`POST /assistant/jobs/:jobId/create { keys }`; a refusal shows its message). When the run finishes it
invalidates `Challan`, `Inventory`, `Bill`, `BillNote`, `Dashboard` and `AssistantJob`. "Fix and try
again", or Edit on a row not created, goes back to Review with the rows still left.

Per-kind copy and tags live in `KINDS` in `jobKinds.ts` (jobs are read by `useAssistantJob`); a new job kind adds an entry there
and its type to `AssistantJobKind`.

## Cache invalidation

`result.invalidate` is narrowed to tags the app knows (`TAG_TYPES` in `api/baseApi.ts`) and always
adds `AuditLog`, so history tabs refresh after an assistant write. Unknown tags are dropped.

## Assistant mode (code: AI mode)

A second layout, switched by the "Assistant mode" switch beside the brand (kit `Switch`, `tone="ai"`; `hooks/useAssistantMode.ts`,
saved in localStorage `bpm.assistantMode`, default classic). Phones (≤768px) always get classic and see no
switch. In assistant mode `Layout` renders `assistant/AiWorkspace` instead of sidebar + page + side panel, and hides the
"Assistant" button (the classic panel's opener, `Button variant="ai"`):

| Panel | Component | Width (px) |
|---|---|---|
| Left | `ChatHistory` (also the phone chat's drawer): "New chat", the user's conversations in this business grouped Today / Yesterday / Previous 7 days / Older (`conversationGroups.ts`, local days); a row reopens it (`loadConversation`), also while the open chat works; the open one has `aria-current` | 260 (200–360) |
| Center | `AssistantChat variant="stage"` with `onAppLink` → the frame | rest, min 420 |
| Right | `AppFrame`: the app in a same-origin iframe (`<path>?embed=1`) | 420 (360–640) |

- Kit `ResizeHandle`s sit between the panels ("Resize chat history", "Resize app"); widths live in
  `bpm.aiMode.widths` (`{ history, app }`) and apply as `--ai-history-w` / `--ai-app-w`. A narrow window
  shrinks the app first. Dragged past 768px, the frame shows the desktop layout.
- `AppFrame` sets its src once, queues messages until the frame posts `ready`, mirrors the frame's location
  into the parent URL (`navigate(path, { replace: true })`, so reload or switching back to classic keeps the
  page) and posts `business` when the business changes.
- The chat provider gets `pageContextOverride` = the frame's page context (the chip shows it) and
  `onInvalidate` → `bpm:invalidate` to the frame, so a write refreshes the app panel.
- `components/appNavigate.ts`: `useAppNavigate()` is the router outside AI mode and the frame inside it;
  global search uses it, so a result opens in the app panel.
- Reopening a chat: `GET /assistant/conversations/:id` returns `parts` (`AssistantViewPart`); the
  `load` action replaces the turn, a trailing `confirm` part restores the pending confirm, and the next
  message continues that conversation. Stored attachments show as "Photo" / "Voice note" labels (files
  aren't stored).

## Embedded app (`?embed=1`)

AI mode shows the app itself in a same-origin iframe. `lib/embed.ts` reads `embed` from the first URL
once (`isEmbedded()`), so links inside the frame needn't carry it. An embedded `Layout` has no "Assistant"
button, no `AssistantChatProvider` and no `AssistantPanel`; it mounts `EmbedBridge` instead. Its header
holds only the menu button (the parent header has brand, search, bell and account); a theme change in the
parent reaches it through the `storage` event (`useTheme`).

`assistant/frameBridge.ts` types and checks every message (zod; same origin only, and in the parent the
sender must be its frame; anything else is ignored; posts go to this origin, never `'*'`):

| Direction | Message |
|---|---|
| parent → frame | `bpm:navigate { to }` (in-app path only), `bpm:invalidate { tags }`, `bpm:business { businessId }` |
| frame → parent | `bpm:ready`, `bpm:location { path }` (on every route change), `bpm:pageContext { context \| null }` |

`EmbedBridge` posts `ready`, the location and the page context, and follows `navigate`, `invalidate`
(known tags only) and `business` (select it, go to `/`).

## Width

On desktop the panel's left edge is a kit `ResizeHandle` ("Resize assistant"): drag or use the arrow keys between 320 and 640px (default 400). The width is saved in localStorage `bpm.assistantPanel.width` and applied as the CSS variable `--assistant-panel-w`.

## Mobile

Phones use `PhoneAssistant` instead of the panel. After an in-app link is followed (`onNavigate`) it
closes, so the page behind is visible.

## Render a new block type

1. Backend: add the block to the display types and its mapper (backend `docs/features/assistant.md`).
2. Mirror it in the `AssistantDisplayBlock` union in `src/types/index.ts`.
3. Add `blocks/NewBlock.tsx` from kit components and `ValueText`; reuse `ActionButtons` for buttons.
4. Add a `case` in `DisplayBlocks.tsx` and export it from `blocks/index.ts`.
5. Test in `blocks/DisplayBlocks.test.tsx`. No inline `style`, tokens only.

## Debug traces (console)

- Turn on in the devtools console: `bpmAssistantDebug.on()` (localStorage `bpm:assistant-debug`,
  survives reloads; `off()` to stop). While on, `assistantApi` sends `X-Assistant-Debug: 1` on
  chat, confirm and action requests (`assistantDebugHeaders`).
- For an owner the backend returns `debug` on the run result (`AssistantDebugTrace`; event kinds in
  backend `docs/features/assistant.md` "Debug trace"); `logAssistantTrace` prints it as a collapsed
  `[assistant] <entry> · <status> · <ms>` group with one sub-group per event (system prompt, each
  model request/reply with its tool calls, tool results, confirm gate, errors). Other roles get no
  trace.
- `bpmAssistantDebug.dump()` prints the tab's last 50 traces as JSON; `copy(bpmAssistantDebug.traces)`
  copies them; `clear()` empties the list. Nothing is shown in the UI. Code:
  `utils/assistantDebug.ts`, installed in `main.tsx`.

## Limits

- No loader for past conversations yet: the backend stores `display` per message, but the panel starts
  empty on open.
- Draft forms cover challans, single bills, party edits, new sites and rate changes; other writes use the confirm card (the monthly
  bill run previews its bills and estimated total as confirm-card fields).

## Tests

`useAssistantTurn.test.ts` (reducer, de-dupe, `stepEnd`), `linkPolicy.test.ts`,
`AssistantMarkdown.test.tsx` (link policy),
`blocks/DisplayBlocks.test.tsx`, `blocks/DraftBlock.test.tsx`, `AssistantPanel.test.tsx`, `AssistantChat.test.tsx` (socket filtering,
buttons, confirm, draft save/refusal/cancel, failed outcome, business switch, fallback), `appRoutePatterns.test.ts` (route contract).

## WhatsApp

The same assistant answers on WhatsApp (backend `docs/features/whatsapp.md`). In the app:

- `components/whatsapp/WhatsAppCard.tsx` on `/profile`: connect (number → code link and QR → wait for the
  message, polled every 3 s), "Is this you?", disconnect. Hidden while the backend says it is not
  `available` and for the employee role.
- `AlertSettingsCard.tsx`: alerts of the current business. The rows come from the backend, so a new one
  needs no change here. Changes show at once and are taken back when the save fails.
- `MemberList.tsx`: the owner turns WhatsApp off or on for a member (lost phone, someone left).
- `OpenLinkedChat.tsx` (in the Layout): `/?business=<id>&chat=<id>` from a WhatsApp message opens that chat.
  The login page keeps the query of the page that asked for it.
- `ChatHistory` marks chats with `channel: 'whatsapp'`.

# Import UI

Bring in parties or items from Excel, CSV, a PDF or a photo. Backend rules (reading, matching, what is left out,
undo): `bill-pro-max-backend-v2/docs/features/import.md`.

- **Routes:** `/import/parties`, `/import/items` (`pages/import/ImportPage.tsx`). `?from=setup`: the
  last step goes on with the first setup.
- **Ways in:** Tools and the empty state on the two lists (owner, manager), setup steps 3 and 4, the
  checklist on Home.
- **Steps:** `ChooseFile` → `MatchColumns` (filled in with the server's guess) → `ReviewRows` →
  `DoneStep`. All state lives in `ImportPage`, keyed by business and list: switching either starts
  over, so rows of one business are never added to another.
- **The server parses.** The app sends cells as text by field and shows what `check` answers. Never
  parse an amount here: what is shown must be what is saved.
- **Review:** groups in order To fix, To look at, Fine, Left out; 100 rows shown per group. A wrong
  cell is corrected in place and all rows are checked again. Every row shows its values; Edit opens
  all its cells, with Leave out.
- **PDF or photo:** the server has AI copy the page (`readByAi`). `ChooseFile` says so before a file is
  chosen and shrinks photos; `ReviewRows` asks to compare each row with the page.
- **`requestId`** is new for every set of rows and the same for every tap on Add, so a double tap or a
  retry after a lost answer adds once.
- Field names and words: `importText.ts`. Limits there match the backend.
- A party's phone is optional everywhere since this feature.

Tests: `pages/import/import.test.tsx`.

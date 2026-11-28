# Forms

Detail: `CLAUDE.md` "Forms"; kit `Field`/`Input`/`Select`/`Textarea`/`Checkbox`/`Fieldset`.

- **FE-FRM-01** React Hook Form + Zod resolver; constraints match the backend Zod schema (required, min/max, regex, enums). A tighter or looser rule on one side is a finding.
- **FE-FRM-02** Controls are kit components inside `Field` (label, hint, error wired); `register()` or `Controller` for every input; numbers parsed (`valueAsNumber` / `z.coerce`) so the API never gets strings for numbers.
- **FE-FRM-03** Submit is disabled while pending and cannot double-fire; server errors show in a `Notice` (field errors mapped with `fieldValidationError` where the backend returns them).
- **FE-FRM-04** Edit forms send only what changed where the backend expects partial updates (e.g. note `lines` only when changed, business settings one field).
- **FE-FRM-05** Defaults reset when the edited record changes (`reset` on new data), not only on mount.
- **FE-FRM-06** Dates are entered and sent as IST calendar days; no `new Date(localString)` drift.
- **FE-FRM-07** Scan auto-fill (`ChallanForm.applyExtractedData`) handles every `ExtractedChallanData` field, nulls included, and never overwrites what the user already typed without intent.

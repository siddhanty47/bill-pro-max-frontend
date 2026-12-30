# Business settings (`/business`)

`pages/BusinessDetailPage.tsx` (detail-page model, `detail-pages-ui.md`): summary (GSTIN, state
code, billing cycle) and one **Edit** per section, each opening a short form in a `FormDialog`
(`pages/business/BusinessSectionForms.tsx`: `ContactForm`, `BillingSettingsForm`,
`DocumentTextForm`). A save sends only the changed fields: top-level fields as themselves,
settings as `{ settings: { <changed keys> } }` (the backend merges).

## Sections

- **Logo** (owner only): `PicturePicker` saves at once with `PUT`/`DELETE /businesses/:id/logo`, no form.
  The browser first makes any picture a PNG of at most 480 px (`utils/preparePicture.ts`). It replaces
  the Bill Pro Max mark on every PDF and the initials wherever the business is named (`BusinessAvatar`).
- **Contact and address:** name, address, phone, email, GST, **PAN**, state code. PAN is
  validated in the browser (`^[A-Z]{5}\d{4}[A-Z]$`, upper-cased, empty clears it; "PAN looks like
  ABCDE1234F"); when empty, documents read it from the GSTIN.
- **Billing settings:** billing cycle, currency, default SGST/CGST/IGST, payment due days,
  credit-note deadline (see `year-close-ui.md`), **SAC** (default `995457`) and **default HSN**
  (default `730840`). `utils/gstCodes.ts` holds the defaults and formats, the same as the backend's
  `billing/gstCodes.ts`. Neither can be blank. An item may have its own HSN (item form → More
  details; blank = the default). The bill page shows the `sacCode` the backend sends, which is the
  one its PDF prints; do not work it out here (backend `gst-tax-mode.md`).
- **Documents (PDF):** what invoices, notes and challans print (backend
  `docs/features/pdf-documents.md`):
  - Invoice terms (textarea, one per line; invoices and credit/debit notes)
  - Challan terms (textarea, one per line; delivery and return challans)
  - Signatory name, signatory title (empty title prints "Authorised Signatory")
  Values are saved trimmed.

## Tests

`BusinessDetailPage.test.tsx`.

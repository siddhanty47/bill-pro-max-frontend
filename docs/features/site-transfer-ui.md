# Site-to-site transfer UI

A transfer is a return and a delivery linked on the server. The UI treats them as one thing to
change and two challans to look at. Rules: backend `docs/features/site-transfer.md`.

## Where it appears

| Place | Behaviour |
|---|---|
| Challans page | "New transfer" (header, phone New button, + sheet via `?new=transfer`); "Transfer" tag on both halves; row Confirm confirms the transfer |
| Bulk bar (`useChallanBulkActions`) | `runOnce` sends one call per transfer, whether one or both halves are ticked; its result counts for every ticked half. The dialog adds "Both challans of a transfer change together." PDFs stay per challan |
| Challan page (`pages/challan/useChallanTransfer.tsx`) | Replaces the page's actions, lock and edit form when `challan.transfer` is set; a Site transfer card on top links to the other half and spells out "Transfer day rent" |

## Form (`components/forms/TransferForm.tsx`)

- New: From and To (party, then site), date, items, "Transfer day rent" (`receiving` by default,
  `sending`, `both`) with the dates written out by `rentDayText` (`utils/transferRent.ts`), then
  More details: charges, "Charge to" (shown once there is a charge), transporter, vehicle, notes.
- The From site is never offered under To.
- "N at this site" comes from `getItemsWithParty`. More than that is flagged, not blocked: a draft
  may ask for it and confirming asks first (change dialog). Editing a confirmed transfer adds back what it moved.
- Edit: pass `initial`. Sites are read-only and not sent; cleared text sends `''`, cleared charges `0`.

## Stopped midway

| `status` / error | Page shows |
|---|---|
| `incomplete`, one half confirmed | Warning + "Finish transfer" |
| `incomplete`, one half cancelled | Warning + "Finish cancelling" |
| 409 `TRANSFER_INCOMPLETE` (one half saved) | Warning + Delete draft only |

## API (`src/api/transferApi.ts`)

`useGetTransferQuery` and the create / update / confirm / cancel / delete mutations. Writes go
through `withGate` + `gatedTags` and `useChangeGate`, with the tags of `createChallan`. Never call a
single-challan mutation for a challan with `transfer`: the server answers 409 `TRANSFER_LINKED`.

Tests: `TransferForm.test.tsx`, `transferRent.test.ts`, `ChallansPage.transfer.test.tsx`,
`ChallanDetailPage.transfer.test.tsx`.

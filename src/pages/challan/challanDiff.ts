/**
 * The challan edit form's values and what a save sends (PUT /challans/:id).
 * Items always go whole; date, transport, notes and loss lines only when they changed.
 */
import type { Challan, DamagedItem, UpdateChallanInput } from '../../types';

/** Loss kinds the edit form offers (`written_off` is set only by a site closure, whose challan is locked) */
export type LossType = Exclude<NonNullable<DamagedItem['lossType']>, 'written_off'>;

export type ChallanEditValues = {
  date: string;
  items: Array<{ itemId: string; itemName: string; quantity: number }>;
  damagedItems: Array<{
    itemId: string;
    itemName: string;
    lossType: LossType;
    quantity: number;
    damageRate: number;
    note: string;
  }>;
  transporterName: string;
  vehicleNumber: string;
  cartageCharge: number | '';
  loadingCharge: number | '';
  unloadingCharge: number | '';
  otherCharge: number | '';
  otherChargeNote: string;
  notes: string;
};

export const MONEY_KEYS = ['cartageCharge', 'loadingCharge', 'unloadingCharge'] as const;
const TEXT_KEYS = ['transporterName', 'vehicleNumber', 'notes'] as const;

export const day = (d?: string | null): string =>
  d ? new Date(d).toISOString().split('T')[0] : '';

/** The form's starting values for a challan */
export function challanDefaults(c: Challan): ChallanEditValues {
  return {
    date: day(c.date),
    items: c.items.map(i => ({ itemId: i.itemId, itemName: i.itemName, quantity: i.quantity })),
    damagedItems: (c.damagedItems ?? []).map(d => ({
      itemId: d.itemId,
      itemName: d.itemName,
      lossType: d.lossType && d.lossType !== 'written_off' ? d.lossType : 'damage',
      quantity: d.quantity,
      damageRate: d.damageRate,
      note: d.note ?? '',
    })),
    transporterName: c.transporterName ?? '',
    vehicleNumber: c.vehicleNumber ?? '',
    cartageCharge: c.cartageCharge ?? '',
    loadingCharge: c.loadingCharge ?? '',
    unloadingCharge: c.unloadingCharge ?? '',
    otherCharge: c.otherCharge ?? '',
    otherChargeNote: c.otherChargeNote ?? '',
    notes: c.notes ?? '',
  };
}

const sameLoss = (a: ChallanEditValues['damagedItems'], b: ChallanEditValues['damagedItems']) =>
  a.length === b.length &&
  a.every(
    (x, i) =>
      x.itemId === b[i].itemId &&
      x.lossType === b[i].lossType &&
      x.quantity === b[i].quantity &&
      x.damageRate === b[i].damageRate &&
      x.note.trim() === b[i].note.trim()
  );

/**
 * The PUT body for a save. A cleared text field sends '' and a cleared charge sends 0, so the
 * old value goes away (the backend keeps anything left out).
 */
export function buildChallanUpdate(c: Challan, v: ChallanEditValues): UpdateChallanInput {
  const before = challanDefaults(c);
  const out: UpdateChallanInput = {
    items: v.items.map(i => ({ itemId: i.itemId, quantity: i.quantity })),
  };
  if (v.date !== before.date) out.date = v.date;
  for (const key of TEXT_KEYS) {
    const next = v[key].trim();
    if (next !== before[key].trim()) out[key] = next;
  }
  for (const key of MONEY_KEYS) {
    if (v[key] === before[key]) continue;
    if (v[key] === '' && before[key] === '') continue;
    out[key] = v[key] === '' ? 0 : v[key];
  }
  // Amount and note travel together: the backend needs the note whenever the amount is > 0
  const note = v.otherChargeNote.trim();
  if (v.otherCharge !== before.otherCharge || note !== before.otherChargeNote.trim()) {
    const amount = v.otherCharge === '' ? 0 : v.otherCharge;
    if (amount !== 0 || before.otherCharge !== '') {
      out.otherCharge = amount;
      out.otherChargeNote = amount > 0 ? note : '';
    }
  }
  if (c.type === 'return' && !sameLoss(v.damagedItems, before.damagedItems)) {
    out.damagedItems = v.damagedItems.map(d => ({
      itemId: d.itemId,
      itemName: d.itemName,
      quantity: d.quantity,
      damageRate: d.damageRate,
      lossType: d.lossType,
      ...(d.note.trim() ? { note: d.note.trim() } : {}),
    }));
  }
  return out;
}

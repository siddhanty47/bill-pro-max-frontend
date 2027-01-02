/**
 * @file The challans as read + what the owner answered → what is known and what is still open
 * @description No React here. A challan with an open question is never saved.
 */
import type {
  SetupChallan,
  SetupChallanItem,
  SetupChallans,
  SetupName,
  SetupStockChallan,
  SetupStockLine,
} from '../../types';
import type { ChallanEdit, TalkState } from './talkState';

export type NamePick = { id: string; name: string };

export type Question =
  | { kind: 'party'; written: string; ask: NamePick[] }
  | { kind: 'item'; written: string; ask: NamePick[] }
  | { kind: 'count'; place: string; name: string; read: number; couldBe?: number }
  | { kind: 'date' };

export interface ChallanLine {
  place: string;
  written: string;
  name: string;
  itemId?: string;
  quantity: number;
}

export interface ChallanRow {
  key: string;
  raw: SetupChallan;
  edit: ChallanEdit;
  type: 'delivery' | 'return';
  number: string;
  date: string;
  partyId?: string;
  partyName: string;
  site: string;
  lines: ChallanLine[];
  broken: ChallanLine[];
  questions: Question[];
}

const nameless = 'No name on it';

export function challanRows(
  found: SetupChallans,
  state: { challans: TalkState['challans']; picks: TalkState['picks'] }
): ChallanRow[] {
  const names = {
    items: new Map(found.items.map(n => [n.written, n])),
    parties: new Map(found.parties.map(n => [n.written, n])),
  };
  const records = {
    items: new Map(found.records.items.map(r => [r.id, r.name])),
    parties: new Map(found.records.parties.map(r => [r.id, r.name])),
  };
  const idOf = (kind: 'items' | 'parties', name?: SetupName): string | undefined => {
    const picked = name && state.picks[kind][name.written];
    return picked && records[kind].has(picked) ? picked : name?.id;
  };

  return found.challans
    .filter(c => !state.challans[c.key]?.out)
    .map(raw => {
      const edit: ChallanEdit = state.challans[raw.key] ?? {};
      const questions: Question[] = [];
      const party = raw.partyName ? names.parties.get(raw.partyName) : undefined;
      const partyId =
        edit.partyId && records.parties.has(edit.partyId) ? edit.partyId : idOf('parties', party);
      if (!partyId) {
        questions.push({ kind: 'party', written: raw.partyName ?? '', ask: party?.ask ?? [] });
      }
      const date = edit.date ?? raw.date ?? '';
      if (!date) questions.push({ kind: 'date' });

      const lines = (list: SetupChallanItem[], prefix: string): ChallanLine[] =>
        list.map((item, i) => {
          const place = `${prefix}${i}`;
          const name = names.items.get(item.name);
          const itemId = idOf('items', name);
          const asked = questions.some(q => q.kind === 'item' && q.written === item.name);
          if (!itemId && !asked) {
            questions.push({ kind: 'item', written: item.name, ask: name?.ask ?? [] });
          }
          const typed = edit.counts?.[place];
          if (typed === undefined && (item.unsure || item.quantity < 1)) {
            questions.push({
              kind: 'count',
              place,
              name: item.name,
              read: item.quantity,
              couldBe: item.couldBe,
            });
          }
          return {
            place,
            written: item.name,
            name: (itemId && records.items.get(itemId)) || item.name,
            itemId,
            quantity: typed ?? item.quantity,
          };
        });
      return {
        key: raw.key,
        raw,
        edit,
        type: raw.type,
        number: edit.number ?? raw.number ?? '',
        date,
        partyId,
        partyName: (partyId && records.parties.get(partyId)) || raw.partyName || nameless,
        site: edit.site ?? raw.siteAddress ?? '',
        lines: lines(raw.items, 'i'),
        broken: lines(raw.damaged, 'd'),
        questions,
      };
    });
}

export const piecesOf = (c: ChallanRow): number => c.lines.reduce((n, l) => n + l.quantity, 0);

/** Two rows of one item are one line */
const stockLines = (lines: ChallanLine[]): SetupStockLine[] => {
  const sum = new Map<string, number>();
  for (const { itemId, quantity } of lines) {
    if (itemId && quantity > 0) sum.set(itemId, (sum.get(itemId) ?? 0) + quantity);
  }
  return [...sum].map(([itemId, quantity]) => ({ itemId, quantity }));
};

/** The challans without an open question, as the server takes them */
export const toSave = (rows: ChallanRow[]): SetupStockChallan[] =>
  rows.flatMap(c => {
    const broken = stockLines(c.broken);
    // A return that says only what is broken brought those pieces back
    const items = stockLines(c.lines).length ? stockLines(c.lines) : broken;
    if (c.questions.length || !c.partyId || !items.length) return [];
    const { vehicleNumber, transporterName, cartage } = c.raw;
    return [
      {
        key: c.key,
        type: c.type,
        date: c.date,
        partyId: c.partyId,
        items,
        damaged: broken,
        ...(c.number && { number: c.number }),
        ...(c.site && { siteAddress: c.site }),
        ...(vehicleNumber && { vehicleNumber: vehicleNumber.slice(0, 20) }),
        ...(transporterName && { transporterName }),
        ...(cartage !== null && { cartage }),
      },
    ];
  });

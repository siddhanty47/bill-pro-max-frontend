/**
 * @file Where the setup talk is, and what the owner changed in it
 * @description Kept in this browser per business until setup is finished, so a reload goes on at the
 * same place. What the files say is kept by the server; records are only made step by step.
 */
import type { ImportKind, ImportRow, SetupAsk } from '../../types';

export const TALK_STEPS = [
  'hello',
  'business',
  'files',
  'reading',
  'items',
  'parties',
  'challans',
  'agreements',
  'done',
] as const;
export type TalkStep = (typeof TALK_STEPS)[number];

/** A row of the items or parties as it stands on the screen */
export interface ListRow {
  id: string;
  row: ImportRow;
  asks: SetupAsk[];
  /** The ready list it came from */
  list?: string;
  /** Why it cannot be saved as it is */
  error?: string;
  /** Changed by something the person said: lights up once */
  lit?: boolean;
}

/** What the owner changed on a challan */
export interface ChallanEdit {
  partyId?: string;
  date?: string;
  number?: string;
  site?: string;
  /** Pieces by place in the list: "i0" for an item, "d0" for a broken one */
  counts?: Record<string, number>;
  /** Not to be saved */
  out?: boolean;
}

export interface TalkState {
  step: TalkStep;
  lists: Partial<Record<ImportKind, ListRow[]>>;
  /** Parties or items that were in several files, and lists whose total does not fit */
  notes: Partial<Record<ImportKind, { joined: number; warnings: string[] }>>;
  /** What is saved already, to take back when the list is changed */
  saved: Partial<Record<ImportKind, { importId?: string; sign: string; count: number }>>;
  /** Records chosen for the names written on challans */
  picks: Record<ImportKind, Record<string, string>>;
  challans: Record<string, ChallanEdit>;
  /** Rent a day by item, set while looking at the agreements */
  rents: Record<string, string>;
  /** Of one agreement: its start day, and a rent by item */
  agreements: Record<string, { start?: string; rents?: Record<string, string> }>;
  /** Start day of all agreements; one can have its own */
  start?: string;
  counts: { files: number; challans: number; agreements: number };
}

export const startState = (step: TalkStep = 'hello'): TalkState => ({
  step,
  lists: {},
  notes: {},
  saved: {},
  picks: { items: {}, parties: {} },
  challans: {},
  rents: {},
  agreements: {},
  counts: { files: 0, challans: 0, agreements: 0 },
});

const keyOf = (businessId: string) => `bpm-setup-${businessId}`;

export function readTalk(businessId: string): TalkState {
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(businessId)) ?? '') as TalkState;
    if (TALK_STEPS.includes(kept.step)) return { ...startState(), ...kept };
  } catch {
    // Nothing kept, or not ours
  }
  return startState('files');
}

export function keepTalk(businessId: string, state: TalkState): void {
  try {
    localStorage.setItem(keyOf(businessId), JSON.stringify(state));
  } catch {
    // Full or blocked: a reload starts at the files again
  }
}

export const forgetTalk = (businessId: string): void => localStorage.removeItem(keyOf(businessId));
